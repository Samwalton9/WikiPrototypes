<script setup lang="ts">
/**
 * Onboarding option: the page scrolls to the Review changes module and
 * highlights it in light blue. The highlight stays until the reader interacts
 * with the module (a click, a tap or keyboard focus inside it).
 */
import { onBeforeUnmount, onMounted } from 'vue'

const HIGHLIGHT_CLASS = 'onboarding-highlight'

let module: HTMLElement | null = null

function removeHighlight(): void {
  module?.classList.remove(HIGHLIGHT_CLASS)
  module?.removeEventListener('pointerdown', removeHighlight)
  module?.removeEventListener('focusin', removeHighlight)
}

// Wait a frame, so Home's modules have laid out before the page scrolls.
onMounted(() =>
  requestAnimationFrame(() => {
    module = document.querySelector<HTMLElement>('[data-module-id="review-changes"]')
    if (!module) return
    module.classList.add(HIGHLIGHT_CLASS)
    module.addEventListener('pointerdown', removeHighlight)
    module.addEventListener('focusin', removeHighlight)
    module.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }),
)

onBeforeUnmount(removeHighlight)
</script>

<template>
  <span hidden />
</template>

<style>
/*
 * Not scoped: the class goes on the module, outside this component. The
 * spread shadow widens the light blue past the module's edges, so the layout
 * doesn't move.
 */
[data-module-id] {
  border-radius: var(--border-radius-base);
  transition:
    background-color var(--transition-duration-medium) var(--transition-timing-function-system),
    box-shadow var(--transition-duration-medium) var(--transition-timing-function-system);
}

[data-module-id].onboarding-highlight {
  background-color: var(--background-color-progressive-subtle);
  box-shadow: 0 0 0 var(--spacing-75) var(--background-color-progressive-subtle);
}
</style>
