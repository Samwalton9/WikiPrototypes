import { ref } from 'vue'

/*
 * Module-level: the article page sets it and every page's Home tab reads it.
 * Not kept in storage, so a reload starts the prototype again.
 */
const hasHomeNews = ref(false)

/**
 * Whether Home has something new for the reader (here: the Review changes
 * module, unlocked by the 10th edit). The Home tab shows a pulsing dot until
 * the reader opens Home.
 */
export function useHomeNews() {
  function markHomeNews(): void {
    hasHomeNews.value = true
  }

  function clearHomeNews(): void {
    hasHomeNews.value = false
  }

  return { hasHomeNews, markHomeNews, clearHomeNews }
}
