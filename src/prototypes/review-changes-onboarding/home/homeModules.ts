/**
 * Which Home modules show, and the Home settings dialog that changes this. The
 * state is shared by all of Home and resets when the page reloads.
 */
import { ref } from 'vue'

export interface HomeModuleSetting {
  id: string
  label: string
  description: string
}

/** The modules in Home settings, in the order they show on Home. */
export const HOME_MODULE_SETTINGS: HomeModuleSetting[] = [
  {
    id: 'suggested-edits',
    label: 'Suggested edits',
    description: 'Articles that need your help, matched to the pages you edit.',
  },
  {
    id: 'daily-reads',
    label: 'Daily reads',
    description: 'Articles related to the pages you edit.',
  },
  {
    id: 'review-changes',
    label: 'Review changes',
    description: "Recent edits to pages you've edited or watch.",
  },
  {
    id: 'active-discussions',
    label: 'Active discussions',
    description: 'Busy discussions on noticeboards.',
  },
  {
    id: 'impact',
    label: 'Your impact',
    description: 'How many people read the pages you edit.',
  },
  {
    id: 'mentor',
    label: 'Mentor',
    description: 'An experienced editor who can answer your questions.',
  },
]

/** Modules that start off in this prototype. The reader can turn them on in Home settings. */
const DEFAULT_HIDDEN_MODULE_IDS = ['daily-reads']

const hiddenModuleIds = ref(new Set(DEFAULT_HIDDEN_MODULE_IDS))
const settingsOpen = ref(false)
/** Home settings has something new: its button shows a dot until the reader opens it. */
const hasSettingsNews = ref(false)
/** Modules that Home settings marks as new. */
const newModuleIds = ref<string[]>([])

export function useHomeModules() {
  function isModuleShown(id: string): boolean {
    return !hiddenModuleIds.value.has(id)
  }

  function setModuleShown(id: string, shown: boolean): void {
    const ids = new Set(hiddenModuleIds.value)
    if (shown) ids.delete(id)
    else ids.add(id)
    hiddenModuleIds.value = ids
  }

  /** Go back to the default modules, with the given ones also off. */
  function resetModules(hiddenIds: string[] = []): void {
    hiddenModuleIds.value = new Set([...DEFAULT_HIDDEN_MODULE_IDS, ...hiddenIds])
  }

  function openSettings(): void {
    settingsOpen.value = true
    hasSettingsNews.value = false
  }

  return {
    isModuleShown,
    setModuleShown,
    resetModules,
    settingsOpen,
    hasSettingsNews,
    newModuleIds,
    openSettings,
  }
}
