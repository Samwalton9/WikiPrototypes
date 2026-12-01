<script setup lang="ts">
/**
 * Home settings: a toggle for each module. A change applies at once.
 */
import { computed } from 'vue'
import { CdxDialog, CdxInfoChip, CdxToggleSwitch } from '@wikimedia/codex'

import { HOME_MODULE_SETTINGS, useHomeModules } from './homeModules'

const props = defineProps<{
  /** Active discussions is only for experienced editors (see `index.vue`). */
  showEditorModules: boolean
}>()

const { isModuleShown, setModuleShown, settingsOpen, newModuleIds } = useHomeModules()

const moduleSettings = computed(() =>
  HOME_MODULE_SETTINGS.filter(
    (setting) => props.showEditorModules || setting.id !== 'active-discussions',
  ),
)
</script>

<template>
  <CdxDialog
    v-model:open="settingsOpen"
    title="Home settings"
    subtitle="Choose which modules show on your Home."
    use-close-button
    :primary-action="{ label: 'Done', actionType: 'progressive' }"
    @primary="settingsOpen = false"
  >
    <ul class="home-settings__list">
      <li v-for="setting in moduleSettings" :key="setting.id" class="home-settings__item">
        <CdxToggleSwitch
          :model-value="isModuleShown(setting.id)"
          align-switch
          @update:model-value="setModuleShown(setting.id, $event)"
        >
          {{ setting.label }}
          <!-- The chip is in the label, so prevent its click: only the label text toggles. -->
          <CdxInfoChip
            v-if="newModuleIds.includes(setting.id)"
            class="home-settings__new"
            @click.prevent
          >
            New
          </CdxInfoChip>
          <template #description>{{ setting.description }}</template>
        </CdxToggleSwitch>
      </li>
    </ul>
  </CdxDialog>
</template>

<style scoped>
.home-settings__list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100);
  margin: 0;
  padding: 0;
  list-style: none;
}

.home-settings__item {
  margin: 0;
}

.home-settings__new {
  margin-inline-start: var(--spacing-50);
  vertical-align: middle;
  cursor: default;
}
</style>
