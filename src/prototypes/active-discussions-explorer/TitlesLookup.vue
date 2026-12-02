<script setup lang="ts">
/**
 * Page titles as chips, with suggestions from the wiki's title search in
 * `namespace`. Takes `maxTitles` titles at most.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { CdxMultiselectLookup, type ChipInputItem, type MenuItemData } from '@wikimedia/codex'

import { wikiHostFromLang, wikimediaApiFetchHeaders } from '@/config'

const props = defineProps<{
  lang: string
  maxTitles: number
  /** The namespace to suggest titles from, e.g. 0 for articles. */
  namespace: number
  placeholder: string
  disabled?: boolean
}>()

const titles = defineModel<string[]>({ required: true })

/** Wait this long after the last keystroke before a title search, as the API etiquette asks. */
const SEARCH_DEBOUNCE_MS = 250
const SUGGESTION_LIMIT = 10

const inputValue = ref('')
const suggestions = ref<MenuItemData[]>([])
let debounceTimer: ReturnType<typeof setTimeout> | undefined
let abortController: AbortController | null = null

const isFull = computed(() => titles.value.length >= props.maxTitles)

const inputChips = computed<ChipInputItem[]>({
  get: () => titles.value.map((title) => ({ value: title })),
  set: (chips) => {
    titles.value = chips.map((chip) => String(chip.value)).slice(0, props.maxTitles)
  },
})

const selected = computed<string[]>({
  get: () => titles.value,
  set: (values) => {
    const isAddition = values.length > titles.value.length
    titles.value = values.map(String).slice(0, props.maxTitles)
    // Clear the search text after a title is chosen.
    if (isAddition) {
      clearTimeout(debounceTimer)
      abortController?.abort()
      inputValue.value = ''
      suggestions.value = []
    }
  },
})

async function searchTitles(query: string, signal: AbortSignal): Promise<MenuItemData[]> {
  const params = new URLSearchParams({
    action: 'opensearch',
    search: query,
    limit: String(SUGGESTION_LIMIT),
    namespace: String(props.namespace),
    format: 'json',
    origin: '*',
  })
  const response = await fetch(`https://${wikiHostFromLang(props.lang)}/w/api.php?${params}`, {
    signal,
    headers: wikimediaApiFetchHeaders('active-discussions-explorer'),
  })
  if (!response.ok) return []
  const [, foundTitles] = (await response.json()) as [string, string[]]
  return foundTitles.map((title) => ({ value: title, label: title }))
}

function onInput(value: string | number): void {
  const query = String(value).trim()
  clearTimeout(debounceTimer)
  abortController?.abort()
  if (!query || isFull.value) {
    suggestions.value = []
    return
  }
  debounceTimer = setTimeout(() => {
    abortController = new AbortController()
    const { signal } = abortController
    searchTitles(query, signal)
      .then((items) => {
        if (!signal.aborted) suggestions.value = items
      })
      .catch(() => {
        if (!signal.aborted) suggestions.value = []
      })
  }, SEARCH_DEBOUNCE_MS)
}

onBeforeUnmount(() => {
  clearTimeout(debounceTimer)
  abortController?.abort()
})
</script>

<template>
  <CdxMultiselectLookup
    v-model:input-chips="inputChips"
    v-model:selected="selected"
    v-model:input-value="inputValue"
    :menu-items="isFull ? [] : suggestions"
    :disabled="disabled"
    :placeholder="isFull ? '' : placeholder"
    @input="onInput"
  />
</template>
