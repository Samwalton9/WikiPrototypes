<script setup lang="ts">
/**
 * A pulsing blue dot at the top end corner of its positioned parent: something
 * new is behind this button. Decorative; the button's label says it in words.
 */
</script>

<template>
  <span class="news-dot" aria-hidden="true" />
</template>

<style scoped>
.news-dot {
  position: absolute;
  top: var(--spacing-25);
  inset-inline-end: var(--spacing-25);
  width: var(--spacing-50);
  height: var(--spacing-50);
  border-radius: var(--border-radius-circle);
  background-color: var(--background-color-progressive);
  pointer-events: none;
}

/* The pulse: a ring that grows out of the dot and fades. */
.news-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-color: inherit;
  animation: news-dot-pulse 1.6s cubic-bezier(0.23, 1, 0.32, 1) infinite;
}

@keyframes news-dot-pulse {
  from {
    transform: scale(1);
    opacity: 0.6;
  }

  to {
    transform: scale(3);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .news-dot::after {
    animation: none;
  }
}
</style>
