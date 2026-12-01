<script setup lang="ts">
/**
 * Onboarding option: Review changes is available but not on Home yet. The Home
 * settings button shows a pulsing dot. In Home settings, the module has a
 * "New" label, and the reader can turn it on.
 */
import { onBeforeUnmount } from 'vue'

import { useHomeModules } from './homeModules'

const { hasSettingsNews, newModuleIds } = useHomeModules()

hasSettingsNews.value = true
newModuleIds.value = ['review-changes']

// Another option starts: remove the dot and the label.
onBeforeUnmount(() => {
  hasSettingsNews.value = false
  newModuleIds.value = []
})
</script>

<template>
  <span hidden />
</template>
