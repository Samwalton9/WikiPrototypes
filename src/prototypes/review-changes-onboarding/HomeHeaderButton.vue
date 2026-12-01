<script setup lang="ts">
/**
 * Vector: a Home button at the start of the header's tools, with a pulsing
 * dot while Home has something new (`useHomeNews`).
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconHome } from '@wikimedia/codex-icons'

import { preservedQueryFromLocationQuery } from '@/appearance/url-query'

import { HOME_PATH } from './home/homeRoutes'
import { useHomeNews } from './homeNews'
import NewsDot from './NewsDot.vue'

const route = useRoute()
const router = useRouter()
const { hasHomeNews } = useHomeNews()

const label = computed(() => (hasHomeNews.value ? 'Home (new)' : 'Home'))

function goHome(): void {
  void router.push({ path: HOME_PATH, query: preservedQueryFromLocationQuery(route.query) })
}
</script>

<template>
  <CdxButton weight="quiet" class="home-header-button" :aria-label="label" @click="goHome">
    <CdxIcon :icon="cdxIconHome" />
    <NewsDot v-if="hasHomeNews" />
  </CdxButton>
</template>

<style scoped>
/* The dot's corner. */
.home-header-button {
  position: relative;
}
</style>
