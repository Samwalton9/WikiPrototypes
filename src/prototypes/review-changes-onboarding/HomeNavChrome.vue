<script setup lang="ts">
/**
 * `ChromeWrapper` with Home navigation. Minerva: Design A of T444076 — the
 * bottom tab bar, and no search button in the header (search is a tab).
 * Vector: a Home button in the header's tools. Other attributes go to
 * `ChromeWrapper`.
 */
import ChromeWrapper from '@/components/chrome/ChromeWrapper.vue'
import { useSkin } from '@/composables/useSkin'

import HomeHeaderButton from './HomeHeaderButton.vue'
import HomeTabBar from './HomeTabBar.vue'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    /** The selected tab, if the page is one of them. */
    selected?: 'home' | 'saved'
    /** Minerva: show the tab bar. Production hides it in edit mode. */
    tabBar?: boolean
  }>(),
  { selected: undefined, tabBar: true },
)

const skin = useSkin()
</script>

<template>
  <ChromeWrapper v-bind="$attrs" :minerva-search="false">
    <template #nav-start>
      <HomeHeaderButton />
    </template>
    <slot />
  </ChromeWrapper>
  <HomeTabBar v-if="skin === 'mobile' && tabBar" :selected="selected" />
</template>
