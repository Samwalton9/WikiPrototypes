/**
 * Discussions for one user on one Wikipedia: threads on the talk pages of
 * their interests, of articles they edited, and of articles like their
 * interests or their most edited ones, on community discussion pages, on the wiki's help pages,
 * and threads the user commented in that have newer comments, from DiscussionTools. Threads rank by their latest comment plus the head start
 * of their source.
 */

import {
  normalizeLang,
  normalizeWikiUsername,
  wikiHostFromLang,
  wikimediaApiFetchHeaders,
} from '@/config'

const FETCH_PURPOSE = 'active-discussions-explorer'

/** The user's latest article contributions to read. One request returns 500 at most. */
const CONTRIB_LIMIT = 500
/** The Action API takes at most 50 page IDs in one query. */
const PAGE_IDS_PER_QUERY = 50
/**
 * Discussion pages read from DiscussionTools for one search, at most. This stops a
 * user whose talk pages have few threads from causing hundreds of requests.
 */
const MAX_PAGES_READ = 150
/** Threads kept from each page, newest first, so no busy page fills the list. */
export const MAX_THREADS_PER_PAGE = 2
/** Help page threads need this many participants, so unanswered questions are left out. */
export const MIN_HELP_THREAD_PARTICIPANTS = 2
/** Community page threads need this many participants, so only real discussions are kept. */
export const MIN_COMMUNITY_THREAD_PARTICIPANTS = 3
/** Interests a user can give, at most. */
export const MAX_INTERESTS = 10
/** Community discussion pages a user can give, at most. */
export const MAX_COMMUNITY_PAGES = 10
/** The user's most edited articles that similar articles are found for. */
export const MOST_EDITED_COUNT = 5
/** Similar articles found for each interest or most edited article (CirrusSearch `morelike:`). */
export const SIMILAR_PER_ARTICLE = 10

/**
 * Pages read with all replies, to find the user's comments, at most. These
 * responses are much larger than heading-only ones (about 250 KB gzipped for a
 * busy Village pump), so they get their own, smaller limit.
 */
const MAX_PARTICIPATED_PAGES_READ = 30
/**
 * Namespaces of discussions the user can have commented in: talk namespaces and
 * the project namespace (Village pumps, noticeboards, deletion discussions).
 * User talk notices that the user didn't reply to give no threads, because a
 * thread needs a comment by the user.
 */
const DISCUSSION_NAMESPACES = [1, 3, 4, 5, 7, 11, 13, 15]
/**
 * Only pages the user edited in this many days count for the participated
 * source. Older comments are mostly archived, so their pages cost a large read
 * and give no threads.
 */
export const PARTICIPATION_WINDOW_DAYS = 90

/** Retries for HTTP 429 and 5xx, and for API `ratelimited` and `maxlag` errors. */
const MAX_RETRIES = 4
const BACKOFF_START_MS = 500
const BACKOFF_MAX_MS = 30_000
/** Responses are kept this long, so a repeated search makes no new requests. */
const RESPONSE_CACHE_MAX_AGE_MS = 10 * 60_000
const ARTICLE_NAMESPACE = 0
const DAY_MS = 24 * 60 * 60_000

const WIKIDATA_HOST = 'www.wikidata.org'
/** Wikidata items for the help pages each wiki links: Help desk, and Teahouse. */
const HELP_PAGE_ITEMS = ['Q4026300', 'Q11059110']

export interface Discussion {
  key: string
  title: string
  /** The page that holds the thread, e.g. `Talk:Cat`. */
  page: string
  /** Why the thread is in the list. */
  sourceKind: SourceKind
  /**
   * The interest or edited article (e.g. `Cat`), or the community, help or
   * participated page (e.g. `Wikipedia:Teahouse`).
   */
  source: string
  href: string
  comments: number
  participants: number
  /** ISO 8601. */
  latestReply: string
  /** The head start of the thread's source, in days. */
  headStartDays: number
  /** The latest comment plus the head start, in milliseconds since the epoch. */
  rankTime: number
  /**
   * Days taken off `rankTime` because the list already has threads from the
   * same source. Threads rank by `rankTime` minus this penalty.
   */
  varietyPenaltyDays: number
}

export interface DiscussionSearch {
  discussions: Discussion[]
  /** Article contributions read. */
  contribCount: number
  /** Distinct articles in those contributions. */
  editedPageCount: number
  /** Existing talk pages for those articles. */
  talkPageCount: number
  /** Interests that exist as articles, after redirects. */
  interests: string[]
  /** Existing talk pages for those interests. */
  interestTalkPageCount: number
  /** Distinct articles like the interests. */
  interestSimilarArticleCount: number
  /** Existing talk pages for those articles. */
  interestSimilarTalkPageCount: number
  /** The user's most edited articles, most edits first. */
  mostEditedArticles: string[]
  /** Distinct articles like those. */
  similarArticleCount: number
  /** Existing talk pages for those articles. */
  similarTalkPageCount: number
  /** Community discussion pages that exist, after redirects. */
  communityPages: string[]
  /** The wiki's help pages, e.g. `Wikipedia:Teahouse`. */
  helpPages: string[]
  /** Discussion edits read for the participated source. */
  discussionContribCount: number
  /** Distinct pages in those edits that someone else edited after the user. */
  participatedPageCount: number
  /** Discussion pages (talk pages, community pages and help pages) read from DiscussionTools so far. */
  pagesRead: number
  /** Of `pagesRead`, the pages read with all replies to find the user's comments. */
  participatedPagesRead: number
  /** False while talk pages are still being read. `discussions` then holds only rows that can't change. */
  complete: boolean
  /** True when the search stopped at `MAX_PAGES_READ`, so older discussions can be missing. */
  readLimitReached: boolean
  /** True when `MAX_PARTICIPATED_PAGES_READ` was reached, so participated threads can be missing. */
  participatedReadLimitReached: boolean
}

/** What to search: the wiki, the user, the number of results, and the sources to use. */
export interface DiscussionQuery {
  lang: string
  username: string
  /** Article titles the user said they're interested in. */
  interests: readonly string[]
  /** Titles of community discussion pages, e.g. `Wikipedia:Village pump (technical)`. */
  communityPages: readonly string[]
  limit: number
  sourceKinds: readonly SourceKind[]
  /**
   * Days added to the latest comment of each source's threads before they are
   * ranked. A source without a value has no head start.
   */
  headStartDays: Partial<Record<SourceKind, number>>
  /**
   * Days taken off a thread's rank for each thread from the same source that is
   * already in the list. 0 ranks by head start and latest comment only.
   */
  varietyPenaltyDays: number
}

/** The username is not valid, or the user has no edits for the chosen sources. */
export class NoContribsError extends Error {}

/** The wiki still refuses requests after all retries. */
export class RateLimitedError extends Error {}

/** An article, from a contribution or an interest. */
interface ArticleRef {
  pageid: number
  title: string
}

/** A contribution. `top` is true when the edit is the page's latest revision. */
interface ContribRef extends ArticleRef {
  top?: boolean
}

export type SourceKind =
  | 'interest'
  | 'edited-article'
  | 'interest-similar-article'
  | 'similar-article'
  | 'community-page'
  | 'help-page'
  | 'participated'

/**
 * A page that holds threads: the talk page of an interest, edited article or
 * similar article, a community page or help page, or a page the user commented on.
 */
interface DiscussionPage {
  pageId: number
  title: string
  sourceKind: SourceKind
  source: string
  /** The latest revision (ISO 8601). No thread on the page can be newer. */
  lastEdit: string
}

/** A source of a page's threads, with the source's head start. */
interface PageSource {
  sourceKind: SourceKind
  source: string
  headStartDays: number
}

/**
 * A discussion page to read. A page can have two sources: `participation` for
 * threads the user commented in, and `source` for its other threads.
 */
interface RankedDiscussionPage {
  pageId: number
  title: string
  /** The latest revision, in milliseconds since the epoch. No thread on the page can be newer. */
  lastEditTime: number
  source?: PageSource
  participation?: PageSource
}

interface ApiComment {
  type?: string
  author?: string
  timestamp?: string
  replies?: ApiComment[]
}

interface ApiThread {
  id: string
  headingLevel?: number | null
  html?: string
  commentCount?: number
  authorCount?: number
  latestReplyTimestamp?: string | null
  /** Comments and subsections. Absent with the `noreplies` flag. */
  replies?: ApiComment[]
}

const responseCache = new Map<string, { storedAt: number; body: unknown }>()

/** Wait `ms`, or stop at once when the search is cancelled. */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true },
    )
  })
}

/** The delay before a retry: `Retry-After` when the wiki sends it, else exponential backoff with jitter. */
function retryDelayMs(retry: number, retryAfter: string | null): number {
  const retryAfterSeconds = Number(retryAfter)
  if (retryAfter && Number.isFinite(retryAfterSeconds)) return retryAfterSeconds * 1000
  const backoff = Math.min(BACKOFF_MAX_MS, BACKOFF_START_MS * 2 ** retry)
  return backoff / 2 + Math.random() * (backoff / 2)
}

/**
 * One Action API GET request. Requests are sent one at a time, as the API
 * etiquette asks. Successful responses are cached for the session.
 */
async function apiGet<T>(
  host: string,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  const search = new URLSearchParams({ ...params, format: 'json', formatversion: '2', origin: '*' })
  const url = `https://${host}/w/api.php?${search.toString()}`
  const cached = responseCache.get(url)
  if (cached && Date.now() - cached.storedAt < RESPONSE_CACHE_MAX_AGE_MS) return cached.body as T

  for (let retry = 0; ; retry++) {
    const response = await fetch(url, { signal, headers: wikimediaApiFetchHeaders(FETCH_PURPOSE) })
    const body = response.ok
      ? ((await response.json()) as { error?: { code?: string } })
      : undefined
    const errorCode = body?.error?.code
    const mustRetry =
      response.status === 429 ||
      response.status >= 500 ||
      errorCode === 'ratelimited' ||
      errorCode === 'maxlag'
    if (!mustRetry) {
      if (!response.ok) throw new Error(`The API request failed (HTTP ${response.status}).`)
      responseCache.set(url, { storedAt: Date.now(), body })
      return body as T
    }
    if (retry >= MAX_RETRIES) {
      throw new RateLimitedError(`${host} is busy or limiting requests. Try again in a minute.`)
    }
    await wait(retryDelayMs(retry, response.headers.get('Retry-After')), signal)
  }
}

function chunk<T>(list: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size))
  return chunks
}

/** The user's latest contributions in these namespaces, newest first, and not older than `since`. */
async function fetchContribs(
  host: string,
  username: string,
  namespaces: readonly number[],
  signal: AbortSignal,
  since?: Date,
): Promise<ContribRef[]> {
  const data = await apiGet<{
    query?: { usercontribs?: ContribRef[] }
    error?: { code: string; info: string }
  }>(
    host,
    {
      action: 'query',
      list: 'usercontribs',
      ucuser: username,
      ucnamespace: namespaces.join('|'),
      ucprop: 'ids|title|flags',
      uclimit: String(CONTRIB_LIMIT),
      // Contributions list newest first, so the end is the oldest timestamp.
      ...(since ? { ucend: since.toISOString() } : {}),
    },
    signal,
  )
  if (data.error) {
    if (data.error.code === 'baduser_ucuser') throw new NoContribsError(data.error.info)
    throw new Error(data.error.info)
  }
  return data.query?.usercontribs ?? []
}

/** The articles with these titles, after redirects. Titles that don't exist are dropped. */
async function fetchArticles(
  host: string,
  titles: readonly string[],
  signal: AbortSignal,
): Promise<ArticleRef[]> {
  const data = await apiGet<{
    query?: { pages?: { pageid?: number; ns: number; title: string; missing?: boolean }[] }
  }>(host, { action: 'query', titles: titles.join('|'), redirects: '1', prop: 'info' }, signal)
  return (data.query?.pages ?? []).flatMap((page) =>
    page.pageid && page.ns === ARTICLE_NAMESPACE
      ? [{ pageid: page.pageid, title: page.title }]
      : [],
  )
}

/** The talk page of each article. Articles without a talk page are dropped. */
async function resolveTalkPages(
  host: string,
  articles: ArticleRef[],
  sourceKind: SourceKind,
  signal: AbortSignal,
): Promise<DiscussionPage[]> {
  const articleIds = [...new Set(articles.map((article) => article.pageid))]

  // Talk page ID → the article it belongs to.
  const articleByTalkId = new Map<number, string>()
  for (const ids of chunk(articleIds, PAGE_IDS_PER_QUERY)) {
    const data = await apiGet<{
      query?: { pages?: { pageid: number; title: string; talkid?: number }[] }
    }>(
      host,
      {
        action: 'query',
        prop: 'info',
        inprop: 'talkid',
        pageids: ids.join('|'),
      },
      signal,
    )
    for (const page of data.query?.pages ?? []) {
      if (page.talkid) articleByTalkId.set(page.talkid, page.title)
    }
  }

  return fetchPagesByIds(host, [...articleByTalkId.keys()], signal, (page) => ({
    sourceKind,
    source: articleByTalkId.get(page.pageId) ?? page.title,
  }))
}

/** The pages with these IDs and their latest revision. Pages without a revision are dropped. */
async function fetchPagesByIds(
  host: string,
  pageIds: readonly number[],
  signal: AbortSignal,
  sourceOf: (page: {
    pageId: number
    title: string
  }) => Pick<DiscussionPage, 'sourceKind' | 'source'>,
): Promise<DiscussionPage[]> {
  const discussionPages: DiscussionPage[] = []
  for (const ids of chunk(pageIds, PAGE_IDS_PER_QUERY)) {
    const data = await apiGet<{
      query?: {
        pages?: { pageid: number; title: string; revisions?: { timestamp: string }[] }[]
      }
    }>(
      host,
      {
        action: 'query',
        prop: 'revisions',
        rvprop: 'timestamp',
        pageids: ids.join('|'),
      },
      signal,
    )
    for (const page of data.query?.pages ?? []) {
      const lastEdit = page.revisions?.[0]?.timestamp
      if (!lastEdit) continue
      const pageRef = { pageId: page.pageid, title: page.title }
      discussionPages.push({ ...pageRef, ...sourceOf(pageRef), lastEdit })
    }
  }
  return discussionPages
}

/**
 * The discussion pages in `contribs` that someone else edited after the user.
 * On the other pages, the user made the latest edit, so no thread there can
 * have a comment newer than theirs.
 */
async function resolveParticipatedPages(
  host: string,
  contribs: ContribRef[],
  signal: AbortSignal,
): Promise<DiscussionPage[]> {
  const pageIdsWithUserLastEdit = new Set(
    contribs.filter((contrib) => contrib.top).map((contrib) => contrib.pageid),
  )
  const pageIds = [...new Set(contribs.map((contrib) => contrib.pageid))].filter(
    (pageId) => !pageIdsWithUserLastEdit.has(pageId),
  )
  return fetchPagesByIds(host, pageIds, signal, (page) => ({
    sourceKind: 'participated',
    source: page.title,
  }))
}

/** The articles with the most edits in `contribs`, most edits first. */
function mostEditedArticles(contribs: ArticleRef[], count: number): ArticleRef[] {
  const editCounts = new Map<number, { article: ArticleRef; edits: number }>()
  for (const contrib of contribs) {
    const entry = editCounts.get(contrib.pageid) ?? { article: contrib, edits: 0 }
    entry.edits++
    editCounts.set(contrib.pageid, entry)
  }
  return [...editCounts.values()]
    .sort((a, b) => b.edits - a.edits)
    .slice(0, count)
    .map((entry) => entry.article)
}

/**
 * Articles like each of `articles`, from CirrusSearch `morelike:`, one search
 * per article. Duplicates and the given articles are dropped.
 */
async function fetchSimilarArticles(
  host: string,
  articles: ArticleRef[],
  signal: AbortSignal,
): Promise<ArticleRef[]> {
  const similarArticles = new Map<number, ArticleRef>()
  const givenIds = new Set(articles.map((article) => article.pageid))
  for (const article of articles) {
    const data = await apiGet<{ query?: { search?: { pageid: number; title: string }[] } }>(
      host,
      {
        action: 'query',
        list: 'search',
        srsearch: `morelike:${article.title}`,
        srnamespace: String(ARTICLE_NAMESPACE),
        srlimit: String(SIMILAR_PER_ARTICLE),
        srprop: '',
      },
      signal,
    )
    for (const result of data.query?.search ?? []) {
      if (!givenIds.has(result.pageid)) {
        similarArticles.set(result.pageid, { pageid: result.pageid, title: result.title })
      }
    }
  }
  return [...similarArticles.values()]
}

/** The wiki's Help desk and Teahouse, from their Wikidata sitelinks. Wikis without them have none. */
async function resolveHelpPages(
  host: string,
  lang: string,
  signal: AbortSignal,
): Promise<DiscussionPage[]> {
  const site = `${lang.replace(/-/g, '_')}wiki`
  const items = await apiGet<{
    entities?: Record<string, { sitelinks?: Record<string, { title: string }> }>
  }>(
    WIKIDATA_HOST,
    {
      action: 'wbgetentities',
      ids: HELP_PAGE_ITEMS.join('|'),
      props: 'sitelinks',
      sitefilter: site,
    },
    signal,
  )
  const titles = HELP_PAGE_ITEMS.flatMap((id) => {
    const title = items.entities?.[id]?.sitelinks?.[site]?.title
    return title ? [title] : []
  })
  return titles.length ? fetchDiscussionPages(host, titles, 'help-page', signal) : []
}

/** The pages with these titles, after redirects. Titles that don't exist are dropped. */
async function fetchDiscussionPages(
  host: string,
  titles: readonly string[],
  sourceKind: SourceKind,
  signal: AbortSignal,
): Promise<DiscussionPage[]> {
  const data = await apiGet<{
    query?: {
      pages?: { pageid?: number; title: string; revisions?: { timestamp: string }[] }[]
    }
  }>(
    host,
    {
      action: 'query',
      prop: 'revisions',
      rvprop: 'timestamp',
      titles: titles.join('|'),
      redirects: '1',
    },
    signal,
  )
  return (data.query?.pages ?? []).flatMap((page) => {
    const lastEdit = page.revisions?.[0]?.timestamp
    if (!page.pageid || !lastEdit) return []
    return [{ pageId: page.pageid, title: page.title, sourceKind, source: page.title, lastEdit }]
  })
}

function pageUrl(host: string, page: string): string {
  return `https://${host}/wiki/${encodeURI(page.replace(/ /g, '_'))}`
}

/** Participants that a thread needs, for each source. */
const MIN_THREAD_PARTICIPANTS: Partial<Record<SourceKind, number>> = {
  'community-page': MIN_COMMUNITY_THREAD_PARTICIPANTS,
  'help-page': MIN_HELP_THREAD_PARTICIPANTS,
}

/** The latest comment by `author` in a thread, its subsections and nested replies (ISO 8601). */
function latestCommentBy(item: ApiComment, author: string): string | undefined {
  let latest: string | undefined
  for (const reply of item.replies ?? []) {
    const ownTimestamp =
      reply.type === 'comment' && reply.author === author ? reply.timestamp : undefined
    for (const timestamp of [ownTimestamp, latestCommentBy(reply, author)]) {
      // ISO 8601 timestamps in UTC sort as strings.
      if (timestamp && (!latest || timestamp > latest)) latest = timestamp
    }
  }
  return latest
}

/**
 * A page's threads: top-level sections with at least one comment. When the page
 * has a `participation` source, a thread where `participant` commented and
 * someone commented after them is a participated thread. Other threads belong
 * to the page's `source`, and community and help page threads also need
 * `MIN_THREAD_PARTICIPANTS` participants.
 */
async function fetchThreads(
  host: string,
  discussionPage: RankedDiscussionPage,
  participant: string,
  signal: AbortSignal,
): Promise<Discussion[]> {
  const { participation } = discussionPage
  const data = await apiGet<{ discussiontoolspageinfo?: { threaditemshtml?: ApiThread[] } }>(
    host,
    {
      action: 'discussiontoolspageinfo',
      page: discussionPage.title,
      prop: 'threaditemshtml',
      // Comment authors are only in the replies, which make the response much larger.
      threaditemsflags: participation
        ? 'excludesignatures|activity'
        : 'noreplies|excludesignatures|activity',
    },
    signal,
  )
  return (data.discussiontoolspageinfo?.threaditemshtml ?? []).flatMap((item) => {
    // Subsections (h3…) repeat their parent's activity, so only whole threads count.
    if (item.headingLevel !== 2 || !item.latestReplyTimestamp) return []
    const latestReply = item.latestReplyTimestamp
    const participantComment = participation ? latestCommentBy(item, participant) : undefined
    const hasNewerComment = !!participantComment && latestReply > participantComment
    const pageSource = hasNewerComment ? participation : discussionPage.source
    if (!pageSource) return []
    const minParticipants = MIN_THREAD_PARTICIPANTS[pageSource.sourceKind] ?? 0
    if ((item.authorCount ?? 0) < minParticipants) return []
    const title = new DOMParser()
      .parseFromString(item.html ?? '', 'text/html')
      .body.textContent?.trim()
    if (!title) return []
    return [
      {
        key: `${discussionPage.pageId}:${item.id}`,
        title,
        page: discussionPage.title,
        sourceKind: pageSource.sourceKind,
        source: pageSource.source,
        href: `${pageUrl(host, discussionPage.title)}#${encodeURIComponent(item.id)}`,
        comments: item.commentCount ?? 0,
        participants: item.authorCount ?? 0,
        latestReply,
        headStartDays: pageSource.headStartDays,
        rankTime: Date.parse(latestReply) + pageSource.headStartDays * DAY_MS,
        varietyPenaltyDays: 0,
      },
    ]
  })
}

const byRankTime = (a: Discussion, b: Discussion) => b.rankTime - a.rankTime

/**
 * The `limit` highest ranked threads from the chosen sources: the talk pages of
 * the user's interests, of articles they edited, and of articles like their
 * interests or their most edited ones, the community and help pages, and the
 * threads the user commented in that have newer comments. A thread's rank is
 * its latest comment plus the head start of its source, minus
 * `varietyPenaltyDays` for each thread from that source already in the list.
 * Each page gives `MAX_THREADS_PER_PAGE` threads at most. No thread can rank
 * above its page's latest revision plus its largest head start, so a page is
 * read only when it can beat the best thread read so far. `onProgress` receives the list after each page. Rows
 * in it are final, so the list can show before the search is complete.
 */
export async function findDiscussions(
  {
    lang,
    username: rawUsername,
    interests,
    communityPages,
    limit,
    sourceKinds,
    headStartDays,
    varietyPenaltyDays,
  }: DiscussionQuery,
  signal: AbortSignal,
  onProgress?: (search: DiscussionSearch) => void,
): Promise<DiscussionSearch> {
  const host = wikiHostFromLang(lang)
  const useInterests = sourceKinds.includes('interest')
  const useInterestSimilarArticles = sourceKinds.includes('interest-similar-article')
  const useEditedArticles = sourceKinds.includes('edited-article')
  const useSimilarArticles = sourceKinds.includes('similar-article')
  const useCommunityPages = sourceKinds.includes('community-page')
  const useHelpPages = sourceKinds.includes('help-page')
  const useParticipated = sourceKinds.includes('participated')
  const username = normalizeWikiUsername(rawUsername)
  // DiscussionTools gives comment authors with spaces, not underscores.
  const participant = username.replace(/_/g, ' ')
  // With other sources on, the list can still show something.
  const onlyUserSources = sourceKinds.every(
    (kind) => kind === 'edited-article' || kind === 'similar-article' || kind === 'participated',
  )

  const interestTitles = interests.slice(0, MAX_INTERESTS).filter((title) => title.trim())
  const interestArticles =
    (useInterests || useInterestSimilarArticles) && interestTitles.length
      ? await fetchArticles(host, interestTitles, signal)
      : []
  const interestTalkPages =
    useInterests && interestArticles.length
      ? await resolveTalkPages(host, interestArticles, 'interest', signal)
      : []
  const interestSimilarArticles =
    useInterestSimilarArticles && interestArticles.length
      ? await fetchSimilarArticles(host, interestArticles, signal)
      : []
  const interestSimilarTalkPages = interestSimilarArticles.length
    ? await resolveTalkPages(host, interestSimilarArticles, 'interest-similar-article', signal)
    : []

  if (useEditedArticles || useSimilarArticles || useParticipated) {
    // `ucuser` takes a list of users separated by `|`.
    if (!username || username.includes('|')) throw new NoContribsError()
  }
  let contribs: ArticleRef[] = []
  let talkPages: DiscussionPage[] = []
  let topArticles: ArticleRef[] = []
  let similarArticles: ArticleRef[] = []
  let similarTalkPages: DiscussionPage[] = []
  if (useEditedArticles || useSimilarArticles) {
    contribs = await fetchContribs(host, username, [ARTICLE_NAMESPACE], signal)
  }
  if (useEditedArticles && contribs.length) {
    talkPages = await resolveTalkPages(host, contribs, 'edited-article', signal)
  }
  if (useSimilarArticles && contribs.length) {
    topArticles = mostEditedArticles(contribs, MOST_EDITED_COUNT)
    similarArticles = await fetchSimilarArticles(host, topArticles, signal)
    similarTalkPages = similarArticles.length
      ? await resolveTalkPages(host, similarArticles, 'similar-article', signal)
      : []
  }
  const discussionContribs = useParticipated
    ? await fetchContribs(
        host,
        username,
        DISCUSSION_NAMESPACES,
        signal,
        new Date(Date.now() - PARTICIPATION_WINDOW_DAYS * DAY_MS),
      )
    : []
  if (!contribs.length && !discussionContribs.length && onlyUserSources) {
    throw new NoContribsError()
  }
  const participatedPages = discussionContribs.length
    ? await resolveParticipatedPages(host, discussionContribs, signal)
    : []
  const communityTitles = communityPages
    .slice(0, MAX_COMMUNITY_PAGES)
    .filter((title) => title.trim())
  const communityDiscussionPages =
    useCommunityPages && communityTitles.length
      ? await fetchDiscussionPages(host, communityTitles, 'community-page', signal)
      : []
  const helpPages = useHelpPages
    ? await resolveHelpPages(host, normalizeLang(lang), signal).catch((error: unknown) => {
        // Without help pages, the list still has the talk pages.
        if (signal.aborted || error instanceof RateLimitedError) throw error
        return []
      })
    : []
  // A page in two sources is read once, for the source with the larger head start. On a
  // tie, the first of: interest, edited, like interests, like edited, community, help.
  // The participated source is kept beside that source, because it only takes the
  // threads that the user commented in.
  const pagesById = new Map<number, RankedDiscussionPage>()
  const pageSourceOf = (page: DiscussionPage): PageSource => ({
    sourceKind: page.sourceKind,
    source: page.source,
    headStartDays: headStartDays[page.sourceKind] ?? 0,
  })
  for (const page of [
    ...interestTalkPages,
    ...talkPages,
    ...interestSimilarTalkPages,
    ...similarTalkPages,
    ...communityDiscussionPages,
    ...helpPages,
  ]) {
    const pageSource = pageSourceOf(page)
    const knownPage = pagesById.get(page.pageId)
    if (knownPage?.source && knownPage.source.headStartDays >= pageSource.headStartDays) continue
    pagesById.set(page.pageId, {
      pageId: page.pageId,
      title: page.title,
      lastEditTime: Date.parse(page.lastEdit),
      source: pageSource,
    })
  }
  for (const page of participatedPages) {
    const knownPage = pagesById.get(page.pageId)
    const participation = pageSourceOf(page)
    if (knownPage) knownPage.participation = participation
    else {
      pagesById.set(page.pageId, {
        pageId: page.pageId,
        title: page.title,
        lastEditTime: Date.parse(page.lastEdit),
        participation,
      })
    }
  }
  const unreadPages = [...pagesById.values()]

  const contribCount = contribs.length
  const editedPageCount = new Set(contribs.map((contrib) => contrib.pageid)).size
  const penaltyDaysPerPick = Math.max(0, varietyPenaltyDays)
  /** Threads read but not yet in the list. */
  const candidates: Discussion[] = []
  /** The list, in rank order. Each thread is final when it is added. */
  const discussions: Discussion[] = []
  const pickCounts = new Map<SourceKind, number>()
  let pagesRead = 0
  let participatedPagesRead = 0
  let readLimitReached = false
  let participatedReadLimitReached = false

  /** The variety penalty that the next thread from this source gets, in days. */
  const nextPenaltyDays = (sourceKind: SourceKind) =>
    (pickCounts.get(sourceKind) ?? 0) * penaltyDaysPerPick

  /**
   * The highest score a thread on an unread page can have: the latest revision
   * plus the best head start, after the variety penalty, of the page's sources.
   */
  const unreadPageScore = (page: RankedDiscussionPage) =>
    Math.max(
      ...[page.source, page.participation].map((pageSource) =>
        pageSource
          ? page.lastEditTime +
            (pageSource.headStartDays - nextPenaltyDays(pageSource.sourceKind)) * DAY_MS
          : -Infinity,
      ),
    )

  function progress(complete: boolean): DiscussionSearch {
    return {
      discussions: [...discussions],
      contribCount,
      editedPageCount,
      talkPageCount: talkPages.length,
      interests: interestArticles.map((article) => article.title),
      interestTalkPageCount: interestTalkPages.length,
      interestSimilarArticleCount: interestSimilarArticles.length,
      interestSimilarTalkPageCount: interestSimilarTalkPages.length,
      mostEditedArticles: topArticles.map((article) => article.title),
      similarArticleCount: similarArticles.length,
      similarTalkPageCount: similarTalkPages.length,
      communityPages: communityDiscussionPages.map((page) => page.title),
      helpPages: helpPages.map((page) => page.title),
      discussionContribCount: discussionContribs.length,
      participatedPageCount: participatedPages.length,
      pagesRead,
      participatedPagesRead,
      complete,
      readLimitReached,
      participatedReadLimitReached,
    }
  }

  onProgress?.(progress(false))
  // Fill the list one thread at a time. The penalty only grows, so an unread page
  // can't give a thread above its `unreadPageScore`.
  // When no unread page can beat the best candidate, that candidate is final.
  while (discussions.length < limit) {
    let bestCandidateIndex = -1
    let bestCandidateScore = -Infinity
    candidates.forEach((candidate, index) => {
      const score = candidate.rankTime - nextPenaltyDays(candidate.sourceKind) * DAY_MS
      if (score > bestCandidateScore) {
        bestCandidateIndex = index
        bestCandidateScore = score
      }
    })
    let bestPageIndex = -1
    let bestPageScore = -Infinity
    unreadPages.forEach((page, index) => {
      const score = unreadPageScore(page)
      if (score > bestPageScore) {
        bestPageIndex = index
        bestPageScore = score
      }
    })

    if (bestPageIndex >= 0 && bestPageScore > bestCandidateScore) {
      if (pagesRead >= MAX_PAGES_READ) {
        // Unread pages could still have better threads.
        readLimitReached = true
        unreadPages.length = 0
        continue
      }
      const bestPage = unreadPages[bestPageIndex]
      if (bestPage.participation && participatedPagesRead >= MAX_PARTICIPATED_PAGES_READ) {
        // Read the page for its other source only, or not at all.
        participatedReadLimitReached = true
        bestPage.participation = undefined
        if (!bestPage.source) unreadPages.splice(bestPageIndex, 1)
        continue
      }
      const [discussionPage] = unreadPages.splice(bestPageIndex, 1)
      const threads = await fetchThreads(host, discussionPage, participant, signal).catch(
        (error: unknown) => {
          // One page that can't be read only shortens the list. Rate limits stop the search.
          if (signal.aborted || error instanceof RateLimitedError) throw error
          return []
        },
      )
      pagesRead++
      if (discussionPage.participation) participatedPagesRead++
      candidates.push(...threads.sort(byRankTime).slice(0, MAX_THREADS_PER_PAGE))
      onProgress?.(progress(false))
      continue
    }

    if (bestCandidateIndex < 0) break
    const [pickedThread] = candidates.splice(bestCandidateIndex, 1)
    discussions.push({
      ...pickedThread,
      varietyPenaltyDays: nextPenaltyDays(pickedThread.sourceKind),
    })
    pickCounts.set(pickedThread.sourceKind, (pickCounts.get(pickedThread.sourceKind) ?? 0) + 1)
  }

  return progress(true)
}
