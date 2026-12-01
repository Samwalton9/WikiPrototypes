/**
 * Which wiki pages don't exist, so links to them show red, as on the wiki.
 * Module-level: each title is looked up once per visit.
 */

import { reactive } from 'vue'

import { wikimediaApiFetchHeaders } from '@/config'

/* To-do links go to English Wikipedia, so the lookups do too. */
const HOST = 'en.wikipedia.org'

/** Action API allows 50 titles per query. */
const MAX_TITLES_PER_QUERY = 50

/** Titles as written, by whether the page is missing. Absent: not looked up yet. */
const missingByTitle = reactive(new Map<string, boolean>())

/** True only when a lookup found no page. Unknown and failed lookups aren't red. */
export function isMissingPage(title: string): boolean {
  return missingByTitle.get(title) === true
}

interface ApiQuery {
  normalized?: { from: string; to: string }[]
  pages?: { title: string; missing?: boolean; known?: boolean }[]
}

async function lookUp(titles: string[]): Promise<void> {
  const search = new URLSearchParams({
    action: 'query',
    titles: titles.join('|'),
    format: 'json',
    formatversion: '2',
    origin: '*',
  })
  const response = await fetch(`https://${HOST}/w/api.php?${search.toString()}`, {
    headers: wikimediaApiFetchHeaders('home-todo-links'),
  })
  if (!response.ok) throw new Error(`Failed to look up pages (HTTP ${response.status}).`)

  const data = (await response.json()) as { query?: ApiQuery }
  // The API answers with normalized titles ("foo_bar" → "Foo bar"); map them back.
  const normalizedTitles = new Map(data.query?.normalized?.map((n) => [n.from, n.to]))
  const missingPages = new Map(
    data.query?.pages?.map((page) => [page.title, !!page.missing && !page.known]),
  )
  for (const title of titles) {
    missingByTitle.set(title, missingPages.get(normalizedTitles.get(title) ?? title) ?? false)
  }
}

/** Look up the titles not yet known. Shows nothing on failure: the links stay blue. */
export function checkPagesExist(titles: string[]): void {
  const unknownTitles = [...new Set(titles)].filter((title) => !missingByTitle.has(title))
  for (let start = 0; start < unknownTitles.length; start += MAX_TITLES_PER_QUERY) {
    const batch = unknownTitles.slice(start, start + MAX_TITLES_PER_QUERY)
    // Mark the batch as looked up (not missing), so a re-render doesn't ask again.
    for (const title of batch) missingByTitle.set(title, false)
    lookUp(batch).catch((error) => {
      console.warn(`[ProtoWiki][To-do] Couldn't look up linked pages:`, error)
    })
  }
}
