<script setup lang="ts">
/**
 * Onboarding option: a dialog on arrival that tells the reader they have
 * unlocked the Review changes module, and what it is for.
 */
import { ref } from 'vue'
import { CdxDialog } from '@wikimedia/codex'

const open = ref(true)
</script>

<template>
  <CdxDialog
    v-model:open="open"
    title="You unlocked Review changes"
    use-close-button
    :primary-action="{ label: 'Got it', actionType: 'progressive' }"
    @primary="open = false"
  >
    <p>
      You've made 10 edits, so a new module is now on your Home. Review changes shows the latest
      edits to pages you've edited or watch. Check them, and fix or undo the ones that make a page
      worse.
    </p>
  </CdxDialog>
</template>
