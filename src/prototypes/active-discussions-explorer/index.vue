<script setup lang="ts">
definePage({
  meta: {
    platform: 'web',
  },
})

import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  CdxButton,
  CdxCheckbox,
  CdxField,
  CdxMessage,
  CdxProgressBar,
  CdxSelect,
  CdxTable,
  CdxTextInput,
  CdxToggleButtonGroup,
  CdxToggleSwitch,
} from '@wikimedia/codex'

import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import { normalizeLang, wikiHostFromLang } from '@/config'
import { formatAgo } from '../home-administrator/relativeTime'
import HomeSectionFrame from '../template-home/HomeSectionFrame.vue'

import DiscussionCards, { type DiscussionCardData } from './DiscussionCards.vue'
import TitlesLookup from './TitlesLookup.vue'
import {
  findDiscussions,
  MAX_COMMUNITY_PAGES,
  MAX_INTERESTS,
  MAX_THREADS_PER_PAGE,
  MIN_COMMUNITY_THREAD_PARTICIPANTS,
  MIN_HELP_THREAD_PARTICIPANTS,
  NoContribsError,
  PARTICIPATION_WINDOW_DAYS,
  type DiscussionSearch,
  type SourceKind,
} from './findDiscussions'

const RESULT_LIMITS = [20, 50, 100]
const DEFAULT_RESULT_LIMIT = RESULT_LIMITS[0]
/** Days taken off a thread's rank for each thread from its source already in the list. */
const DEFAULT_VARIETY_PENALTY_DAYS = 3
const DEFAULT_USERNAME = 'Samwalton9'
const DEFAULT_LANG = 'en'
const DEFAULT_INTERESTS = ['Wet wipe', 'Little penguin', 'Confidence interval']
/** English Wikipedia's Village pump pages. */
const DEFAULT_COMMUNITY_PAGES = [
  'Wikipedia:Village pump (policy)',
  'Wikipedia:Village pump (technical)',
  'Wikipedia:Village pump (proposals)',
  'Wikipedia:Village pump (idea lab)',
  'Wikipedia:Village pump (WMF)',
  'Wikipedia:Village pump (miscellaneous)',
]
/** Separates titles in the `interests` and `community` URL parameters. Titles can't contain it. */
const TITLE_SEPARATOR = '|'
const ARTICLE_NAMESPACE = 0
const PROJECT_NAMESPACE = 4

/**
 * Each source's checkbox label, its value in the `sources` and `headstart` URL
 * parameters, and its default head start in days.
 */
const SOURCE_OPTIONS: {
  kind: SourceKind
  label: string
  queryValue: string
  defaultHeadStartDays: number
}[] = [
  { kind: 'interest', label: 'Interests', queryValue: 'interests', defaultHeadStartDays: 4 },
  {
    kind: 'interest-similar-article',
    label: 'Similar to interests',
    queryValue: 'interests-similar',
    defaultHeadStartDays: 1,
  },
  {
    kind: 'edited-article',
    label: 'Edited articles',
    queryValue: 'articles',
    defaultHeadStartDays: 7,
  },
  {
    kind: 'similar-article',
    label: 'Similar to edited articles',
    queryValue: 'similar',
    defaultHeadStartDays: 2,
  },
  {
    kind: 'community-page',
    label: 'Community discussions',
    queryValue: 'community',
    defaultHeadStartDays: 0,
  },
  { kind: 'help-page', label: 'Help pages', queryValue: 'help', defaultHeadStartDays: 0 },
  {
    kind: 'participated',
    label: 'Participated, with new replies',
    queryValue: 'participated',
    defaultHeadStartDays: 7,
  },
]

const route = useRoute()
const router = useRouter()

type ResultsView = 'table' | 'cards'
const VIEW_BUTTONS: { value: ResultsView; label: string }[] = [
  { value: 'cards', label: 'Cards' },
  { value: 'table', label: 'Table' },
]
const resultsView = ref<ResultsView>(route.query.view === 'table' ? 'table' : 'cards')

/** Show the results as a table or as cards. The search doesn't run again. */
function setResultsView(view: ResultsView): void {
  resultsView.value = view
  void router.replace({ query: { ...route.query, view } })
}

function queryString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

const queryLimit = Number(queryString(route.query.limit))
const usernameInput = ref(queryString(route.query.user) || DEFAULT_USERNAME)
const langInput = ref(queryString(route.query.lang) || DEFAULT_LANG)
/** Titles from a URL parameter, or the defaults when the parameter is absent. */
function queryTitles(value: unknown, defaults: string[], maxTitles: number): string[] {
  if (value === undefined) return [...defaults]
  return queryString(value)
    .split(TITLE_SEPARATOR)
    .filter((title) => title.trim())
    .slice(0, maxTitles)
}

const interests = ref(queryTitles(route.query.interests, DEFAULT_INTERESTS, MAX_INTERESTS))
const communityPages = ref(
  queryTitles(route.query.community, DEFAULT_COMMUNITY_PAGES, MAX_COMMUNITY_PAGES),
)
const resultLimit = ref(RESULT_LIMITS.includes(queryLimit) ? queryLimit : DEFAULT_RESULT_LIMIT)
/** When this is off, the search ignores the head starts and the variety penalty. */
const rankAdjustmentsEnabled = ref(route.query.adjust !== '0')
const varietyPenaltyInput = ref(
  queryString(route.query.variety) || String(DEFAULT_VARIETY_PENALTY_DAYS),
)
const querySources = queryString(route.query.sources).split(',')
const selectedSourceKinds = ref<SourceKind[]>(
  route.query.sources === undefined
    ? SOURCE_OPTIONS.map((option) => option.kind)
    : SOURCE_OPTIONS.filter((option) => querySources.includes(option.queryValue)).map(
        (option) => option.kind,
      ),
)
/** Head starts from the `headstart` URL parameter, e.g. `articles:14,help:0`. */
const queryHeadStarts = new Map(
  queryString(route.query.headstart)
    .split(',')
    .map((entry) => entry.split(':'))
    .filter(([, days]) => days !== undefined && Number.isFinite(Number(days)))
    .map(([queryValue, days]) => [queryValue, Number(days)]),
)
/** Each source's head start in days, as typed in the form. */
const headStartInputs = ref<Record<SourceKind, string>>(
  Object.fromEntries(
    SOURCE_OPTIONS.map((option) => [
      option.kind,
      String(queryHeadStarts.get(option.queryValue) ?? option.defaultHeadStartDays),
    ]),
  ) as Record<SourceKind, string>,
)

/** The typed head starts as numbers. A field that isn't a number counts as 0. */
function headStartDaysFromInputs(): Record<SourceKind, number> {
  return Object.fromEntries(
    SOURCE_OPTIONS.map((option) => {
      const days = Number(headStartInputs.value[option.kind])
      return [option.kind, Number.isFinite(days) ? days : 0]
    }),
  ) as Record<SourceKind, number>
}

const usesInterests = computed(
  () =>
    selectedSourceKinds.value.includes('interest') ||
    selectedSourceKinds.value.includes('interest-similar-article'),
)
const usesEditedArticles = computed(() => selectedSourceKinds.value.includes('edited-article'))
const usesSimilarArticles = computed(() => selectedSourceKinds.value.includes('similar-article'))
const usesCommunityPages = computed(() => selectedSourceKinds.value.includes('community-page'))
const needsUsername = computed(
  () =>
    usesEditedArticles.value ||
    usesSimilarArticles.value ||
    selectedSourceKinds.value.includes('participated'),
)
const canSearch = computed(
  () =>
    !!langInput.value.trim() &&
    selectedSourceKinds.value.length > 0 &&
    (!needsUsername.value || !!usernameInput.value.trim()) &&
    (!usesInterests.value || interests.value.length > 0) &&
    (!usesCommunityPages.value || communityPages.value.length > 0),
)

const limitMenuItems = RESULT_LIMITS.map((limit) => ({ value: limit, label: `${limit} results` }))

const searchedLang = ref(DEFAULT_LANG)
const searchedSourceKinds = ref<SourceKind[]>([])
const searchedCommunityPageCount = ref(0)
const search = ref<DiscussionSearch | null>(null)
const loading = ref(false)
const errorMessage = ref('')
let abortController: AbortController | null = null

async function runSearch(): Promise<void> {
  const username = usernameInput.value.trim()
  const lang = normalizeLang(langInput.value)
  const sourceKinds = [...selectedSourceKinds.value]
  const interestTitles = [...interests.value]
  const communityTitles = [...communityPages.value]
  const adjustsRanks = rankAdjustmentsEnabled.value
  const typedHeadStartDays = headStartDaysFromInputs()
  const headStartDays = adjustsRanks
    ? typedHeadStartDays
    : (Object.fromEntries(SOURCE_OPTIONS.map((option) => [option.kind, 0])) as Record<
        SourceKind,
        number
      >)
  // A penalty below 0 would favour one source, so it counts as no penalty.
  const typedVarietyPenaltyDays = Math.max(0, Number(varietyPenaltyInput.value) || 0)
  const varietyPenaltyDays = adjustsRanks ? typedVarietyPenaltyDays : 0
  if (!canSearch.value) return

  abortController?.abort()
  abortController = new AbortController()
  const { signal } = abortController

  void router.replace({
    query: {
      ...route.query,
      lang,
      user: username,
      interests: interestTitles.join(TITLE_SEPARATOR),
      community: communityTitles.join(TITLE_SEPARATOR),
      limit: String(resultLimit.value),
      sources: SOURCE_OPTIONS.filter((option) => sourceKinds.includes(option.kind))
        .map((option) => option.queryValue)
        .join(','),
      headstart: SOURCE_OPTIONS.map(
        (option) => `${option.queryValue}:${typedHeadStartDays[option.kind]}`,
      ).join(','),
      variety: String(typedVarietyPenaltyDays),
      adjust: adjustsRanks ? undefined : '0',
    },
  })
  searchedLang.value = lang
  searchedSourceKinds.value = sourceKinds
  searchedCommunityPageCount.value = communityTitles.length
  loading.value = true
  errorMessage.value = ''
  try {
    search.value = null
    search.value = await findDiscussions(
      {
        lang,
        username,
        interests: interestTitles,
        communityPages: communityTitles,
        limit: resultLimit.value,
        sourceKinds,
        headStartDays,
        varietyPenaltyDays,
      },
      signal,
      (progress) => {
        if (!signal.aborted) search.value = progress
      },
    )
  } catch (error) {
    if (signal.aborted) return
    search.value = null
    errorMessage.value =
      error instanceof NoContribsError
        ? `No edits found for "${username}" on ${wikiHostFromLang(lang)}.`
        : error instanceof TypeError
          ? `Couldn't reach ${wikiHostFromLang(lang)}.`
          : error instanceof Error
            ? error.message
            : 'Discussions could not be loaded.'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

onMounted(() => {
  if (
    queryString(route.query.user) ||
    route.query.sources !== undefined ||
    route.query.interests !== undefined ||
    route.query.community !== undefined ||
    route.query.headstart !== undefined ||
    route.query.variety !== undefined ||
    route.query.adjust !== undefined
  ) {
    void runSearch()
  }
})

const SOURCE_LABELS = Object.fromEntries(
  SOURCE_OPTIONS.map((option) => [option.kind, option.label]),
) as Record<SourceKind, string>

const tableColumns = [
  { id: 'title', label: 'Discussion' },
  { id: 'page', label: 'Page title' },
  { id: 'sourceKind', label: 'Source' },
  { id: 'comments', label: 'Comments', textAlign: 'number' as const },
  { id: 'participants', label: 'Participants', textAlign: 'number' as const },
  { id: 'latestReply', label: 'Latest comment' },
  { id: 'rankAdjustment', label: 'Rank adjustment', textAlign: 'number' as const },
]

/** The head start and variety penalty of a thread, e.g. `+14d −4d`. */
function formatRankAdjustment(headStartDays: number, varietyPenaltyDays: number): string {
  const parts = [
    headStartDays ? `${headStartDays > 0 ? '+' : '−'}${Math.abs(headStartDays)}d` : '',
    varietyPenaltyDays ? `−${varietyPenaltyDays}d` : '',
  ].filter(Boolean)
  return parts.join(' ') || '—'
}

/** The results as Active discussions cards: what a reader sees on Home. */
const discussionCards = computed<DiscussionCardData[]>(() =>
  (search.value?.discussions ?? []).map((discussion) => ({
    key: discussion.key,
    title: discussion.title,
    page: discussion.page.replace(/^Wikipedia:/, ''),
    href: discussion.href,
    comments: discussion.comments,
    participants: discussion.participants,
    ago: formatAgo(Date.parse(discussion.latestReply)),
  })),
)

/** Facts about the search that the form doesn't show, one per line. */
const summaryLines = computed<string[]>(() => {
  if (!search.value) return []
  const {
    contribCount,
    editedPageCount,
    talkPageCount,
    interests: foundInterests,
    interestTalkPageCount,
    interestSimilarArticleCount,
    interestSimilarTalkPageCount,
    mostEditedArticles,
    similarArticleCount,
    similarTalkPageCount,
    communityPages: foundCommunityPages,
    helpPages,
    discussionContribCount,
    participatedPageCount,
    pagesRead,
    participatedPagesRead,
    complete,
    readLimitReached,
    participatedReadLimitReached,
  } = search.value
  const usedInterests = searchedSourceKinds.value.includes('interest')
  const usedInterestSimilarArticles = searchedSourceKinds.value.includes('interest-similar-article')
  const usedEditedArticles = searchedSourceKinds.value.includes('edited-article')
  const usedSimilarArticles = searchedSourceKinds.value.includes('similar-article')
  const usedCommunityPages = searchedSourceKinds.value.includes('community-page')
  const usedHelpPages = searchedSourceKinds.value.includes('help-page')
  const usedParticipated = searchedSourceKinds.value.includes('participated')
  const lines: string[] = []
  if (usedInterests) {
    lines.push(`Interests: ${interestTalkPageCount} of ${foundInterests.length} have a talk page.`)
  }
  if (usedInterestSimilarArticles) {
    lines.push(
      `Similar to interests: ${interestSimilarArticleCount} articles, ` +
        `${interestSimilarTalkPageCount} with a talk page.`,
    )
  }
  if (usedEditedArticles) {
    lines.push(
      `Edited articles: ${editedPageCount} in the last ${contribCount} article edits, ` +
        `${talkPageCount} with a talk page.`,
    )
  }
  if (usedSimilarArticles) {
    lines.push(
      `Similar to edited articles: ${similarArticleCount} like ${mostEditedArticles.join(', ') || 'no articles'}, ` +
        `${similarTalkPageCount} with a talk page.`,
    )
  }
  if (usedCommunityPages) {
    // The form lists the community pages, so only pages that don't exist are named here.
    const missingCount = searchedCommunityPageCount.value - foundCommunityPages.length
    lines.push(
      `Community discussions: threads with ${MIN_COMMUNITY_THREAD_PARTICIPANTS}+ participants` +
        (missingCount > 0
          ? `, ${missingCount} of ${searchedCommunityPageCount.value} pages don't exist on this wiki.`
          : '.'),
    )
  }
  if (usedHelpPages) {
    lines.push(
      helpPages.length
        ? `Help pages: ${helpPages.join(', ')}, threads with ${MIN_HELP_THREAD_PARTICIPANTS}+ participants.`
        : 'Help pages: none found.',
    )
  }
  if (usedParticipated) {
    lines.push(
      `Participated: ${participatedPageCount} pages with newer edits by others, in ` +
        `${discussionContribCount} discussion edits from the last ${PARTICIPATION_WINDOW_DAYS} days. ` +
        `${participatedPagesRead} read with all replies` +
        (participatedReadLimitReached ? ' before the limit (some threads can be missing).' : '.'),
    )
  }
  lines.push(`At most ${MAX_THREADS_PER_PAGE} threads per page.`)
  lines.push(
    !complete
      ? `${pagesRead} discussion pages read so far…`
      : readLimitReached
        ? `${pagesRead} discussion pages read before the search stopped (older discussions can be missing).`
        : `${pagesRead} discussion pages read to fill the list.`,
  )
  return lines
})
</script>

<template>
  <ChromeWrapper :last-edited-notice="false">
    <SpecialPageWrapper title="Active discussions explorer">
      <form class="discussions-explorer__controls" @submit.prevent="runSearch">
        <CdxField class="discussions-explorer__lang">
          <template #label> Wikipedia language </template>
          <CdxTextInput v-model="langInput" placeholder="en" />
        </CdxField>
        <CdxField class="discussions-explorer__username" :disabled="!needsUsername">
          <template #label> Username </template>
          <CdxTextInput v-model="usernameInput" placeholder="Wikipedia username" />
        </CdxField>
        <CdxField>
          <template #label> Show </template>
          <CdxSelect v-model:selected="resultLimit" :menu-items="limitMenuItems" />
        </CdxField>
        <CdxField class="discussions-explorer__interests" :disabled="!usesInterests">
          <template #label> Interests </template>
          <template #description> Up to {{ MAX_INTERESTS }} articles </template>
          <TitlesLookup
            v-model="interests"
            :lang="langInput"
            :max-titles="MAX_INTERESTS"
            :namespace="ARTICLE_NAMESPACE"
            placeholder="Add an article"
            :disabled="!usesInterests"
          />
        </CdxField>
        <CdxField class="discussions-explorer__community" :disabled="!usesCommunityPages">
          <template #label> Community discussions </template>
          <template #description> Up to {{ MAX_COMMUNITY_PAGES }} pages </template>
          <TitlesLookup
            v-model="communityPages"
            :lang="langInput"
            :max-titles="MAX_COMMUNITY_PAGES"
            :namespace="PROJECT_NAMESPACE"
            placeholder="Add a page"
            :disabled="!usesCommunityPages"
          />
        </CdxField>
        <div class="discussions-explorer__adjustments">
          <CdxToggleSwitch v-model="rankAdjustmentsEnabled">
            Rank adjustments
            <template #description>
              Without adjustments, threads rank by their latest comment only. Turn this on to add
              the head starts and the variety penalty.
            </template>
          </CdxToggleSwitch>
        </div>
        <CdxField is-fieldset class="discussions-explorer__sources">
          <template #label> Sources </template>
          <template #description>
            Threads rank by their latest comment plus their source's head start in days.
          </template>
          <div
            v-for="option in SOURCE_OPTIONS"
            :key="option.kind"
            class="discussions-explorer__source"
          >
            <CdxCheckbox v-model="selectedSourceKinds" :input-value="option.kind">
              {{ option.label }}
            </CdxCheckbox>
            <CdxTextInput
              v-model="headStartInputs[option.kind]"
              class="discussions-explorer__head-start"
              input-type="number"
              step="any"
              :disabled="!rankAdjustmentsEnabled || !selectedSourceKinds.includes(option.kind)"
              :aria-label="`${option.label} head start in days`"
            />
            <span class="discussions-explorer__head-start-unit">days</span>
          </div>
        </CdxField>
        <CdxField class="discussions-explorer__variety" :disabled="!rankAdjustmentsEnabled">
          <template #label> Variety penalty </template>
          <template #description>
            Days taken off a thread's rank for each thread from its source already in the list
          </template>
          <div class="discussions-explorer__source">
            <CdxTextInput
              v-model="varietyPenaltyInput"
              class="discussions-explorer__head-start"
              input-type="number"
              step="any"
              min="0"
              :disabled="!rankAdjustmentsEnabled"
            />
            <span class="discussions-explorer__head-start-unit">days</span>
          </div>
        </CdxField>
        <div class="discussions-explorer__actions">
          <CdxButton
            type="submit"
            action="progressive"
            weight="primary"
            :disabled="!canSearch || loading"
          >
            Find discussions
          </CdxButton>
        </div>
      </form>

      <CdxMessage v-if="errorMessage" type="error">
        {{ errorMessage }}
      </CdxMessage>

      <CdxProgressBar v-else-if="loading && !search" inline aria-label="Loading discussions" />

      <template v-else-if="search">
        <div class="discussions-explorer__summary">
          <p v-for="line in summaryLines" :key="line">
            {{ line }}
          </p>
        </div>
        <CdxToggleButtonGroup
          class="discussions-explorer__view"
          :model-value="resultsView"
          :buttons="VIEW_BUTTONS"
          @update:model-value="setResultsView"
        />
        <CdxProgressBar
          v-if="!search.complete"
          class="discussions-explorer__progress"
          inline
          aria-label="Reading talk pages"
        />
        <HomeSectionFrame
          v-if="resultsView === 'cards'"
          id="active-discussions"
          class="discussions-explorer__cards"
          title="Active discussions"
        >
          <DiscussionCards
            v-if="discussionCards.length || !search.complete"
            :cards="discussionCards"
            :loading="!discussionCards.length"
            :skeletons="3"
            :lang="searchedLang"
          />
          <p v-else class="discussions-explorer__summary">Nothing here right now.</p>
        </HomeSectionFrame>
        <CdxTable
          v-else
          class="discussions-explorer__table"
          caption="Active Discussions"
          :columns="tableColumns"
          :data="search.discussions"
          :show-vertical-borders="false"
        >
          <template #item-title="{ row }">
            <a :href="row.href" :lang="searchedLang" target="_blank" rel="noopener noreferrer">{{
              row.title
            }}</a>
          </template>
          <template #item-sourceKind="{ row }">
            <!-- The row takes its source's highlight from this attribute (see the styles). -->
            <span :data-source-kind="row.sourceKind">{{ SOURCE_LABELS[row.sourceKind] }}</span>
          </template>
          <template #item-rankAdjustment="{ row }">
            {{ formatRankAdjustment(row.headStartDays, row.varietyPenaltyDays) }}
          </template>
          <template #item-latestReply="{ row }">
            <time :datetime="row.latestReply" :title="row.latestReply">
              {{ formatAgo(Date.parse(row.latestReply)) }}
            </time>
          </template>
          <template #empty-state>
            {{
              search.complete
                ? 'No discussions found in the chosen sources.'
                : 'Looking for discussions…'
            }}
          </template>
        </CdxTable>
      </template>
    </SpecialPageWrapper>
  </ChromeWrapper>
</template>

<style scoped>
.discussions-explorer__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--spacing-100);
  margin-bottom: var(--spacing-150);
}

.discussions-explorer__controls :deep(.cdx-field) {
  margin-top: 0;
}

.discussions-explorer__lang {
  flex: 0 0 9rem;
}

.discussions-explorer__username {
  flex: 1 1 16rem;
}

.discussions-explorer__interests,
.discussions-explorer__community,
.discussions-explorer__adjustments,
.discussions-explorer__sources,
.discussions-explorer__variety,
.discussions-explorer__actions {
  flex: 1 0 100%;
}

.discussions-explorer__source {
  display: flex;
  align-items: center;
  gap: var(--spacing-75);
}

.discussions-explorer__source :deep(.cdx-checkbox) {
  flex: 0 0 15rem;
  margin-bottom: 0;
}

.discussions-explorer__head-start {
  flex: 0 0 5rem;
  min-width: 0;
}

.discussions-explorer__head-start-unit {
  color: var(--color-subtle);
}

.discussions-explorer__view {
  margin-bottom: var(--spacing-100);
}

/* About the width of a module in Home's main column. */
.discussions-explorer__cards {
  max-width: 40rem;
}

.discussions-explorer__progress {
  margin-bottom: var(--spacing-100);
}

.discussions-explorer__summary {
  margin-bottom: var(--spacing-100);
  color: var(--color-subtle);
}

.discussions-explorer__summary p {
  margin: 0;
}

/*
 * Each source has a pale highlight on its whole row. These colours are not
 * Codex tokens: they only tell the sources apart in this table.
 */
.discussions-explorer__table {
  --source-highlight-interest: #e7f0ff;
  --source-highlight-interest-similar: #f0ebff;
  --source-highlight-edited: #e5f5e9;
  --source-highlight-edited-similar: #e2f4f2;
  --source-highlight-community: #fff5d6;
  --source-highlight-help: #f8ecf6;
  --source-highlight-participated: #ffe9e5;
}

[data-theme='dark'] .discussions-explorer__table {
  --source-highlight-interest: #1d2a40;
  --source-highlight-interest-similar: #29233f;
  --source-highlight-edited: #1c3122;
  --source-highlight-edited-similar: #19302d;
  --source-highlight-community: #36301a;
  --source-highlight-help: #36233a;
  --source-highlight-participated: #3d2420;
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='interest'])) {
  --row-highlight: var(--source-highlight-interest);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='interest-similar-article'])) {
  --row-highlight: var(--source-highlight-interest-similar);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='edited-article'])) {
  --row-highlight: var(--source-highlight-edited);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='similar-article'])) {
  --row-highlight: var(--source-highlight-edited-similar);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='community-page'])) {
  --row-highlight: var(--source-highlight-community);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='help-page'])) {
  --row-highlight: var(--source-highlight-help);
}

.discussions-explorer__table :deep(tbody tr:has([data-source-kind='participated'])) {
  --row-highlight: var(--source-highlight-participated);
}

.discussions-explorer__table :deep(tbody tr td) {
  background-color: var(--row-highlight, transparent);
}
</style>
