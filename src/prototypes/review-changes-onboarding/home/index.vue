<script setup lang="ts">
import { computed, ref } from 'vue'
import { CdxButton, CdxIcon, CdxMenuButton } from '@wikimedia/codex'
import { cdxIconEllipsis, cdxIconSettings } from '@wikimedia/codex-icons'

import SpecialPageWrapper from '@/components/SpecialPageWrapper.vue'
import { useConfig } from '@/composables/useConfig'
import { globalSkin } from '@/theme'
import HomeActiveDiscussions from './HomeActiveDiscussions.vue'
import HomeDailyReads from './HomeDailyReads.vue'
import HomeImpact from './HomeImpact.vue'
import HomeMentor from './HomeMentor.vue'
import HomeModuleMenu from './HomeModuleMenu.vue'
import HomePageHeader from './HomePageHeader.vue'
import HomeReviewChanges from './HomeReviewChanges.vue'
import HomeSectionFrame from './HomeSectionFrame.vue'
import HomeSettingsDialog from './HomeSettingsDialog.vue'
import HomeSuggestedEdits from './HomeSuggestedEdits.vue'
import { useHomeModules } from './homeModules'
import { DAILY_READS_MENU, REVIEW_CHANGES_MENU, SUGGESTED_EDITS_MENU } from './homeModuleMenus'
import { MENTOR_CONTENT } from './mentorContent'
import { ONBOARDING_OPTIONS, type OnboardingOption } from './onboardingOptions'
import { useHomeMentor } from './useHomeMentor'
import { useHomeNews } from '../homeNews'
import HomeNavChrome from '../HomeNavChrome.vue'
import NewsDot from '../NewsDot.vue'

definePage({
  meta: {
    title: 'Home',
    platform: 'web',
  },
})

/*
 * Onboarding: the first option runs when the reader arrives from their 10th
 * edit (the Home tab has its dot). The overflow menu starts any option afresh.
 */
const { isModuleShown, resetModules, hasSettingsNews, openSettings } = useHomeModules()

const onboardingMenuItems = ONBOARDING_OPTIONS.map(({ value, label }) => ({ value, label }))
const activeOnboarding = ref<OnboardingOption | null>(null)
/** Each start gets a new key, so the option mounts fresh. */
const onboardingRunKey = ref(0)

function startOnboarding(value: string | number | null): void {
  const option = ONBOARDING_OPTIONS.find((item) => item.value === value)
  if (!option) return
  activeOnboarding.value = option
  onboardingRunKey.value++
  resetModules(option.reviewChangesOff ? ['review-changes'] : [])
}

/*
 * The main column's modules, in order, without the ones Home settings hides.
 * An option can put Review changes first.
 */
const MAIN_MODULE_IDS = ['suggested-edits', 'daily-reads', 'review-changes', 'active-discussions']
const mainModuleIds = computed(() =>
  (activeOnboarding.value?.reviewChangesFirst
    ? ['review-changes', ...MAIN_MODULE_IDS.filter((id) => id !== 'review-changes')]
    : MAIN_MODULE_IDS
  ).filter(isModuleShown),
)

const { hasHomeNews, clearHomeNews } = useHomeNews()
if (hasHomeNews.value) startOnboarding(ONBOARDING_OPTIONS[0].value)
// The reader has opened Home, so the Home tab's dot goes.
clearHomeNews()

const { pageTitle, user } = useConfig()

/* Desktop: 60/40, main column then side column. Mobile: one column. */
const isSplit = computed(() => globalSkin.value === 'desktop')

/*
 * Active discussions is for experienced editors: Experienced editor and Real user.
 * Review changes shows for everyone: the 10th edit unlocked it.
 */
const showEditorModules = computed(() => user.value === 'experienced' || user.value === 'real')

const {
  isAssigned: isMentorAssigned,
  assign: assignMentor,
  optOut: optOutOfMentor,
} = useHomeMentor()
const mentorTitle = computed(() =>
  isMentorAssigned.value ? MENTOR_CONTENT.assigned.title : MENTOR_CONTENT.unassigned.title,
)
/* With a mentor: opt out. Without one: get one, as the module's own button does. */
const mentorMenu = computed(() => ({
  items: isMentorAssigned.value
    ? [{ value: 'opt-out', label: 'Opt out of mentorship' }]
    : [{ value: 'get-mentor', label: MENTOR_CONTENT.unassigned.action }],
  footer: { value: 'about', label: 'About mentors' },
}))

function onMentorMenuSelect(value: string | number): void {
  if (value === 'opt-out') optOutOfMentor()
  if (value === 'get-mentor') assignMentor()
}
</script>

<template>
  <HomeNavChrome selected="home" :last-edited-notice="false">
    <!-- The Home draws its own header: the greeting over production's page tabs. -->
    <SpecialPageWrapper :title="null" class="home-page">
      <HomePageHeader :title="pageTitle">
        <template #actions>
          <CdxButton
            weight="quiet"
            class="home-settings-button"
            :aria-label="hasSettingsNews ? 'Home settings (new)' : 'Home settings'"
            @click="openSettings"
          >
            <CdxIcon :icon="cdxIconSettings" />
            <NewsDot v-if="hasSettingsNews" />
          </CdxButton>
          <CdxMenuButton
            :selected="null"
            :menu-items="onboardingMenuItems"
            aria-label="Onboarding options"
            @update:selected="startOnboarding"
          >
            <CdxIcon :icon="cdxIconEllipsis" />
          </CdxMenuButton>
        </template>
      </HomePageHeader>

      <component :is="activeOnboarding.component" v-if="activeOnboarding" :key="onboardingRunKey" />

      <div class="home-columns" :class="{ 'home-columns--split': isSplit }">
        <div class="home-modules home-modules--main">
          <template v-for="moduleId in mainModuleIds" :key="moduleId">
            <HomeSectionFrame
              v-if="moduleId === 'suggested-edits'"
              id="suggested-edits"
              title="Suggested edits"
            >
              <template #actions>
                <HomeModuleMenu :menu="SUGGESTED_EDITS_MENU" />
              </template>
              <HomeSuggestedEdits />
            </HomeSectionFrame>

            <HomeSectionFrame
              v-else-if="moduleId === 'daily-reads'"
              id="daily-reads"
              title="Daily reads"
            >
              <template #actions>
                <HomeModuleMenu :menu="DAILY_READS_MENU" />
              </template>
              <HomeDailyReads />
            </HomeSectionFrame>

            <HomeSectionFrame
              v-else-if="moduleId === 'review-changes'"
              id="review-changes"
              title="Review changes"
            >
              <template #actions>
                <HomeModuleMenu :menu="REVIEW_CHANGES_MENU" />
              </template>
              <HomeReviewChanges />
            </HomeSectionFrame>

            <HomeSectionFrame
              v-else-if="moduleId === 'active-discussions' && showEditorModules"
              id="active-discussions"
              title="Active discussions"
            >
              <HomeActiveDiscussions />
            </HomeSectionFrame>
          </template>
        </div>

        <div class="home-modules home-modules--side">
          <HomeSectionFrame v-if="isModuleShown('impact')" id="impact" title="Your impact">
            <HomeImpact />
          </HomeSectionFrame>

          <HomeSectionFrame v-if="isModuleShown('mentor')" id="mentor" :title="mentorTitle">
            <template #actions>
              <HomeModuleMenu :menu="mentorMenu" @select="onMentorMenuSelect" />
            </template>
            <HomeMentor />
          </HomeSectionFrame>
        </div>
      </div>
    </SpecialPageWrapper>

    <HomeSettingsDialog :show-editor-modules="showEditorModules" />
  </HomeNavChrome>
</template>

<style scoped>
.home-settings-button {
  position: relative;
}

.home-page {
  padding-bottom: var(--spacing-300);
}

/* PROTOWIKI+ SpecialPageWrapper: mobile gutter is the desktop one. */
.home-page[data-skin='mobile'] {
  padding-inline: var(--spacing-100);
}

/*
 * PROTOWIKI+ SpecialPageWrapper: no content-width option (it clamps at ~1596px).
 * Vector: the column `Special:CreateAccount` uses — 984px of content inside the
 * wrapper's own padding — rather than the special page's ~1596px clamp.
 */
.home-page[data-skin='desktop'] {
  max-width: calc(984px + 2 * var(--spacing-150));
}

.home-modules {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-200);
}

/* Each desktop module is a block of cards, so it needs a wider break between. */
.home-page[data-skin='desktop'] .home-modules {
  gap: var(--spacing-300);
  margin-top: var(--spacing-100);
}

/* Mobile: one column, the main column's modules first, with the modules' own gap between. */
.home-columns {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-200);
}

/* Desktop: 60/40, each column's modules from the top. */
.home-columns--split {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: start;
  column-gap: var(--spacing-200);
}

/*
 * Narrow desktop: one column. With the side column's own top margin, the row
 * gap makes the desktop modules' 48px break between the columns' modules.
 */
@media (max-width: 767px) {
  .home-columns--split {
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--spacing-200);
  }
}
</style>
