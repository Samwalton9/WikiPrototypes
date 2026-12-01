<script setup lang="ts">
/**
 * The Review changes module's body: the latest edit to each of the reader's
 * pages, newest first, flagged for review. In this prototype the edits are fake
 * (`fakeReviewChanges.ts`): a newcomer has too few pages for the live lookup.
 * On the Home it shows three cards and a "Show more"; as a `feed` (its own
 * page) every change, as divider rows. A card opens its edit in the diff
 * preview, with the whole list as the queue; opened cards show as read.
 */
import { computed, ref, watch } from 'vue'

import HomeChangeCards from './HomeChangeCards.vue'
import HomeDiffPreview from './HomeDiffPreview.vue'
import HomeShowMore from './HomeShowMore.vue'
import { FAKE_REVIEW_CHANGES } from './fakeReviewChanges'
import type { ChangeCard } from './loadReviewChanges'

const props = defineProps<{
  /** The module's own page: every change, as a feed. */
  feed?: boolean
}>()

/** Cards shown at first, and revealed by each "Show more". */
const PAGE_SIZE = 3

const changes = ref(FAKE_REVIEW_CHANGES)

/** The open edit's place in the list, or null with the preview shut. */
const previewIndex = ref<number | null>(null)
/** Cards opened in this visit, by key: the preview marks each one it shows. */
const openedKeys = ref(new Set<string>())

function openPreview(card: ChangeCard): void {
  previewIndex.value = changes.value.findIndex((other) => other.key === card.key)
}

watch(previewIndex, (index) => {
  const card = index === null ? undefined : changes.value[index]
  if (card && !openedKeys.value.has(card.key)) {
    openedKeys.value = new Set(openedKeys.value).add(card.key)
  }
})

const shown = ref(PAGE_SIZE)

const visible = computed(() => (props.feed ? changes.value : changes.value.slice(0, shown.value)))
const hasMore = computed(() => shown.value < changes.value.length)
const expanded = computed(() => shown.value > PAGE_SIZE)

const root = ref<HTMLElement | null>(null)

/** Fold back, and bring the module into view if the reader had scrolled past it. */
function collapse(): void {
  shown.value = PAGE_SIZE
  const el = root.value
  if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <div ref="root" class="home-review-changes">
    <p v-if="!changes.length" class="home-review-changes__empty">Nothing here right now.</p>

    <template v-else>
      <HomeChangeCards
        :cards="visible"
        :loading="false"
        :skeletons="PAGE_SIZE"
        :feed="feed"
        :opened-keys="openedKeys"
        @open="openPreview"
      />

      <HomeShowMore
        v-if="!feed"
        module="review-changes"
        :has-more="hasMore"
        :expanded="expanded"
        @more="shown += PAGE_SIZE"
        @collapse="collapse"
      />
    </template>

    <HomeDiffPreview v-model:index="previewIndex" :queue="changes" />
  </div>
</template>

<style scoped>
.home-review-changes__empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
  margin: 0;
  color: var(--color-subtle);
}
</style>
