<script setup lang="ts">
/**
 * A newcomer publishes their 10th edit, which unlocks Home's Review changes
 * module. The prototype starts on that edit's save dialog. "Publish" closes it,
 * shows the article with the "published" toast, and puts a pulsing dot on the
 * Home tab (Minerva) or the Home button (Vector). The dot leads to Home.
 *
 * The edit is fake: the article is the live one, and the dialog's diff is fixed.
 */
import { ref } from 'vue'
import { CdxToast } from '@wikimedia/codex'

import ArticleLive from '@/components/article/ArticleLive.vue'
import PublishDialog, { type DiffBlock } from '@/components/visual-editor/PublishDialog.vue'
import { STR } from '@/components/visual-editor/engine/strings'
import { useConfig } from '@/composables/useConfig'
import { useSkin } from '@/composables/useSkin'

import { useHomeNews } from './homeNews'
import HomeNavChrome from './HomeNavChrome.vue'

definePage({
  meta: {
    title: 'Review Changes onboarding',
    description: 'New module onboarding prototypes',
    platform: 'web',
  },
})

const ARTICLE = 'Bruno Munari'

/** The 10th edit: a copyedit in the lead. */
const EDIT_DIFF: DiffBlock[] = [
  {
    before:
      'He was an Italian artist, designer, and inventor who contributed fundamentals to many fields of visual arts.',
    after:
      'He was an Italian artist, designer, and inventor who made fundamental contributions to many fields of visual arts.',
  },
]

// The reader is a newcomer: the Home they reach is a newcomer's.
const { user } = useConfig()
user.value = 'new'

const skin = useSkin()
const { markHomeNews } = useHomeNews()

const saveOpen = ref(true)
const published = ref(false)

function onPublish(): void {
  saveOpen.value = false
  published.value = true
  window.scrollTo({ top: 0 })
  markHomeNews()
}
</script>

<template>
  <HomeNavChrome :tab-bar="!saveOpen">
    <ArticleLive :article="ARTICLE" />
  </HomeNavChrome>

  <!-- "Resume editing" does nothing: there is no editor behind the dialog. -->
  <PublishDialog :open="saveOpen" :skin="skin" logged-in :diff="EDIT_DIFF" @publish="onPublish" />

  <CdxToast v-if="published" type="success" auto-dismiss>
    {{ STR.editPublished }}
  </CdxToast>
</template>
