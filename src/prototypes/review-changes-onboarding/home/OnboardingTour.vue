<script setup lang="ts">
/**
 * Onboarding option: a short guided tour of the Review changes module, one
 * Codex Popover per step, each anchored to the part it explains. Small arrow
 * buttons move between steps; the close button (or Escape) ends the tour.
 */
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { CdxButton, CdxIcon, CdxPopover } from '@wikimedia/codex'
import { cdxIconCheck, cdxIconNext, cdxIconPrevious } from '@wikimedia/codex-icons'

interface TourStep {
  /** The element the step points at, inside the Review changes module. */
  selector: string
  /** Which match to point at, from 0. The default is the first. */
  matchIndex?: number
  title: string
  text: string
}

const MODULE_SELECTOR = '[data-module-id="review-changes"]'

const STEPS: TourStep[] = [
  {
    selector: `${MODULE_SELECTOR} .home-section-frame__heading`,
    title: 'New: Review changes',
    text: "Your 10 edits unlocked this module. It shows recent edits to pages you've edited or watch.",
  },
  {
    selector: `${MODULE_SELECTOR} .home-change-cards__chips`,
    title: 'Labels',
    text: 'Labels point out edits that may need a closer look, such as text with no reference.',
  },
  {
    // The second card: the tour moves down the list, not only across it.
    selector: `${MODULE_SELECTOR} .home-change-cards__card`,
    matchIndex: 1,
    title: 'Check an edit',
    text: 'Open an edit to see what changed. Then thank the editor, or undo the edit if it makes the page worse.',
  },
  {
    selector: `${MODULE_SELECTOR} .home-section-frame__actions`,
    title: 'Make it yours',
    text: 'Use this menu to choose which edits show here.',
  },
]

const stepIndex = ref(0)
const step = computed(() => STEPS[stepIndex.value])
const isLastStep = computed(() => stepIndex.value === STEPS.length - 1)

const anchor = shallowRef<HTMLElement | null>(null)
const open = ref(false)

/** Point at the step's element, brought into view. A missing element skips the step. */
async function showStep(index: number): Promise<void> {
  open.value = false
  stepIndex.value = index
  await nextTick()
  const element = document.querySelectorAll<HTMLElement>(step.value.selector)[
    step.value.matchIndex ?? 0
  ]
  if (!element) {
    if (index < STEPS.length - 1) await showStep(index + 1)
    return
  }
  element.scrollIntoView({ block: 'center', behavior: 'smooth' })
  anchor.value = element
  open.value = true
}

function onNext(): void {
  if (isLastStep.value) open.value = false
  else void showStep(stepIndex.value + 1)
}

function onBack(): void {
  void showStep(stepIndex.value - 1)
}

// Wait a frame, so Home's modules have laid out before the first step points at one.
onMounted(() => requestAnimationFrame(() => void showStep(0)))
</script>

<template>
  <CdxPopover
    v-if="anchor"
    :key="stepIndex"
    v-model:open="open"
    :anchor="anchor"
    placement="top"
    :title="step.title"
    use-close-button
  >
    <p class="onboarding-tour__text">{{ step.text }}</p>

    <template #footer>
      <div class="onboarding-tour__footer">
        <span class="onboarding-tour__count">{{ stepIndex + 1 }} of {{ STEPS.length }}</span>
        <CdxButton size="small" aria-label="Back" :disabled="stepIndex === 0" @click="onBack">
          <CdxIcon :icon="cdxIconPrevious" />
        </CdxButton>
        <CdxButton
          size="small"
          weight="primary"
          action="progressive"
          :aria-label="isLastStep ? 'Done' : 'Next'"
          @click="onNext"
        >
          <CdxIcon :icon="isLastStep ? cdxIconCheck : cdxIconNext" />
        </CdxButton>
      </div>
    </template>
  </CdxPopover>
</template>

<style scoped>
.onboarding-tour__text {
  margin: 0;
}

.onboarding-tour__footer {
  display: flex;
  align-items: center;
  gap: var(--spacing-50);
}

/* The count at the start, the arrows at the end. */
.onboarding-tour__count {
  flex-grow: 1;
  color: var(--color-subtle);
  font-size: var(--font-size-small);
}
</style>
