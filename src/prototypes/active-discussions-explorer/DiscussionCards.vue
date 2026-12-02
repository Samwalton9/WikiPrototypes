<script setup lang="ts">
/**
 * Discussion cards in the style of Home's Active discussions module (see
 * `template-home/HomeDiscussionCards.vue`): the thread, its page, then icons
 * with its comments and participants, and when. Each card opens the thread on
 * Wikipedia in a new tab. While loading it shows empty card outlines.
 */
import { CdxCard, CdxIcon } from '@wikimedia/codex'
import { cdxIconSpeechBubbles, cdxIconUserGroup } from '@wikimedia/codex-icons'

export interface DiscussionCardData {
  key: string
  title: string
  /** The page that holds the thread, without `Wikipedia:`. */
  page: string
  href: string
  comments: number
  participants: number
  /** When the latest comment came, e.g. "3h ago". */
  ago: string
}

defineProps<{
  cards: readonly DiscussionCardData[]
  loading?: boolean
  /** Outlines shown while loading. */
  skeletons: number
}>()
</script>

<template>
  <div class="discussion-cards" :aria-busy="loading">
    <template v-if="loading">
      <div
        v-for="index in skeletons"
        :key="index"
        class="discussion-cards__skeleton"
        aria-hidden="true"
      />
    </template>

    <CdxCard
      v-for="card in cards"
      v-else
      :key="card.key"
      class="discussion-cards__card"
      :url="card.href"
      target="_blank"
    >
      <template #title>{{ card.title }}</template>
      <template #description>{{ card.page }}</template>
      <template #supporting-text>
        <span class="discussion-cards__supporting">
          <span class="discussion-cards__stat">
            <CdxIcon :icon="cdxIconSpeechBubbles" size="small" icon-label="Comments" />
            {{ card.comments }}
          </span>
          <span class="discussion-cards__stat">
            <CdxIcon :icon="cdxIconUserGroup" size="small" icon-label="Participants" />
            {{ card.participants }}
          </span>
          <span class="discussion-cards__time">{{ card.ago }}</span>
        </span>
      </template>
    </CdxCard>
  </div>
</template>

<style scoped>
.discussion-cards {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-50);
}

/*
 * CODEX+ CdxCard: no slot for a timestamp. The supporting line runs the full
 * width with the time at its far end, so it lands in the bottom corner.
 */
.discussion-cards__card :deep(.cdx-card__text) {
  flex-grow: 1;
}

.discussion-cards__supporting {
  display: flex;
  align-items: center;
  gap: var(--spacing-75);
}

.discussion-cards__stat {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-25);
}

.discussion-cards__time {
  margin-inline-start: auto;
  white-space: nowrap;
}

/*
 * CODEX+ No skeleton / loading-placeholder component in Codex.
 * The card's own outline, empty, at the height of a typical discussion card.
 */
.discussion-cards__skeleton {
  box-sizing: border-box;
  height: 107px;
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-base);
}
</style>
