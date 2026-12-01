<script setup lang="ts">
/**
 * Minerva's bottom tab bar — Home navigation Design A (T444076): Home, Saved
 * and Search as icon-only, quiet buttons of equal width. It hides while the
 * reader scrolls down and comes back when they scroll up by 16px or reach the
 * top. The page keeps the bar's height free at its end, so nothing is covered.
 *
 * Home shows a pulsing dot while Home has something new (`useHomeNews`).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import {
  cdxIconBookmarkList,
  cdxIconBookmarkOutline,
  cdxIconHome,
  cdxIconSearch,
} from '@wikimedia/codex-icons'

import { preservedQueryFromLocationQuery } from '@/appearance/url-query'
import MobileSearchOverlay from '@/components/search/MobileSearchOverlay.vue'
import { SAVED_PAGES_TEMPLATE_PATH } from '@/composables/webTemplatePaths'

import { HOME_PATH } from './home/homeRoutes'
import { useHomeNews } from './homeNews'
import NewsDot from './NewsDot.vue'

const props = defineProps<{
  /** The selected tab, if the page is one of them. */
  selected?: 'home' | 'saved'
}>()

const route = useRoute()
const router = useRouter()
const { hasHomeNews } = useHomeNews()

function go(path: string): void {
  void router.push({ path, query: preservedQueryFromLocationQuery(route.query) })
}

const searchOpen = ref(false)

const homeLabel = computed(() => (hasHomeNews.value ? 'Home (new)' : 'Home'))

/* Scroll: hide going down; show after 16px back up, or at the top. */
const SHOW_AFTER_SCROLL_UP = 16
const hidden = ref(false)
let lastScrollY = 0
/** The lowest point since the reader last scrolled down: scrolling up counts from here. */
let lowestScrollY = 0

function onScroll(): void {
  const scrollY = Math.max(window.scrollY, 0)
  if (scrollY === 0) {
    hidden.value = false
  } else if (scrollY > lastScrollY) {
    hidden.value = true
    lowestScrollY = scrollY
  } else if (lowestScrollY - scrollY >= SHOW_AFTER_SCROLL_UP) {
    hidden.value = false
  }
  lastScrollY = scrollY
}

onMounted(() => {
  lastScrollY = lowestScrollY = window.scrollY
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <div class="home-tab-bar__space" />

  <nav class="home-tab-bar" :class="{ 'home-tab-bar--hidden': hidden }" aria-label="Tabs">
    <CdxButton
      weight="quiet"
      class="home-tab-bar__tab"
      :class="{ 'home-tab-bar__tab--selected': props.selected === 'home' }"
      :aria-label="homeLabel"
      :aria-current="props.selected === 'home' ? 'page' : undefined"
      @click="go(HOME_PATH)"
    >
      <!-- Production: a filled house when selected (from Figma; Codex has none). -->
      <span class="home-tab-bar__icon">
        <CdxIcon :icon="cdxIconHome" />
        <NewsDot v-if="hasHomeNews" />
      </span>
    </CdxButton>
    <CdxButton
      weight="quiet"
      class="home-tab-bar__tab"
      :class="{ 'home-tab-bar__tab--selected': props.selected === 'saved' }"
      aria-label="Saved"
      :aria-current="props.selected === 'saved' ? 'page' : undefined"
      @click="go(SAVED_PAGES_TEMPLATE_PATH)"
    >
      <CdxIcon :icon="props.selected === 'saved' ? cdxIconBookmarkList : cdxIconBookmarkOutline" />
    </CdxButton>
    <CdxButton
      weight="quiet"
      class="home-tab-bar__tab"
      aria-label="Search"
      @click="searchOpen = true"
    >
      <CdxIcon :icon="cdxIconSearch" />
    </CdxButton>
  </nav>

  <MobileSearchOverlay v-if="searchOpen" @close="searchOpen = false" />
</template>

<style scoped>
/* The bar's height (Minerva's header's; no Codex token), kept free at the page's end. */
.home-tab-bar,
.home-tab-bar__space {
  height: 56px;
}

.home-tab-bar__space {
  flex-shrink: 0;
}

.home-tab-bar {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: var(--z-index-fixed);
  display: flex;
  align-items: center;
  box-sizing: border-box;
  border-top: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  padding-inline: var(--spacing-300);
  background-color: var(--background-color-base);
  transition:
    transform var(--transition-duration-medium) cubic-bezier(0.23, 1, 0.32, 1),
    visibility 0s;
}

/* Hidden: off the screen, and out of hit testing and the tab order once it has slid away. */
.home-tab-bar--hidden {
  visibility: hidden;
  transform: translateY(100%);
  transition:
    transform var(--transition-duration-medium) cubic-bezier(0.23, 1, 0.32, 1),
    visibility 0s linear var(--transition-duration-medium);
}

@media (prefers-reduced-motion: reduce) {
  .home-tab-bar,
  .home-tab-bar--hidden {
    transform: none;
    transition:
      opacity var(--transition-duration-medium) ease-out,
      visibility 0s;
  }

  .home-tab-bar--hidden {
    opacity: 0;
    transition:
      opacity var(--transition-duration-medium) ease-out,
      visibility 0s linear var(--transition-duration-medium);
  }
}

.home-tab-bar__tab {
  flex: 1 1 0;
  max-width: none;
}

/* Unselected: the notice icon colour. Selected: the base colour. */
.home-tab-bar__tab :deep(.cdx-icon) {
  color: var(--color-icon-notice);
}

.home-tab-bar__tab--selected :deep(.cdx-icon) {
  color: var(--color-base);
}

/* The dot's corner is the icon's, not the tab's. */
.home-tab-bar__icon {
  position: relative;
  display: inline-flex;
  padding: var(--spacing-25);
}
</style>

<style>
/* Toasts sit above the bar, not under it. */
html[data-skin='mobile'] .cdx-toast-container {
  bottom: calc(56px + var(--spacing-100));
}
</style>
