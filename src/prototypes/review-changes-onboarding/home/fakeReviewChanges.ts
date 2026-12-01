/**
 * Fake Review changes for this prototype: a newcomer has few pages of their own,
 * so the live lookup finds nothing. These are edits to pages near the one the
 * reader just edited (Bruno Munari), with the chips the live module shows. Each
 * has fixed before and after HTML, which the diff preview compares as it does
 * live revisions.
 */

import { cdxIconAlert, cdxIconInfo, cdxIconReference, cdxIconUserAdd } from '@wikimedia/codex-icons'

import type { Revision } from './fetchRevisions'
import { REVERTED_CHIP, type ChangeCard, type ChangeChip } from './loadReviewChanges'

const NEEDS_REFERENCE: ChangeChip = {
  label: 'Needs a reference check',
  status: 'notice',
  icon: cdxIconReference,
}
const TONE_ISSUE: ChangeChip = { label: 'Tone issue', status: 'warning', icon: cdxIconAlert }
const REVERT_RISK: ChangeChip = { label: 'High revert risk', status: 'warning', icon: cdxIconAlert }
const FIRST_EDIT: ChangeChip = {
  label: "User's first edit",
  status: 'success',
  icon: cdxIconUserAdd,
}
const MAJOR_CHANGE: ChangeChip = { label: 'Major change', status: 'notice', icon: cdxIconInfo }

interface FakeEdit {
  title: string
  titleDescription: string
  summary: string
  user: string
  /** Signed in with an account (not an IP address). */
  registered: boolean
  minutesAgo: number
  ago: string
  chips: ChangeChip[]
  reverted?: boolean
  /** The changed part of the article, before and after the edit. */
  before: string
  after: string
}

const FAKE_EDITS: FakeEdit[] = [
  {
    title: 'Olivetti',
    titleDescription: 'Italian manufacturer of computers, printers and other business products',
    summary: 'Added a section on the Lettera 22 design',
    user: 'DesignFan1958',
    registered: true,
    minutesAgo: 12,
    ago: '12m ago',
    chips: [MAJOR_CHANGE, NEEDS_REFERENCE],
    before: `<h2>Products</h2>
<p>Olivetti made typewriters, calculators and, later, computers and printers.</p>`,
    after: `<h2>Products</h2>
<p>Olivetti made typewriters, calculators and, later, computers and printers.</p>
<h3>Lettera 22</h3>
<p>The Lettera 22 is a portable typewriter designed by Marcello Nizzoli and first sold in 1950. It was light enough to carry in one hand, and it quickly became popular with journalists, writers and students across Europe and the Americas.</p>
<p>The design was praised for its clean, simple lines and for the way the keys, carriage and case fit together as one compact form. It is often named as one of the most important industrial designs of the twentieth century, and examples are kept in the collections of several design museums.</p>`,
  },
  {
    title: 'Futurism',
    titleDescription: 'Italian artistic and social movement',
    summary: 'best art movement ever!!',
    user: '2a02:c7c:5e1a:9b00::4',
    registered: false,
    minutesAgo: 35,
    ago: '35m ago',
    chips: [REVERT_RISK],
    before: `<p>Futurism was an artistic and social movement that originated in Italy in the early 20th century. It emphasized dynamism, speed, technology, youth and violence, and objects such as the car, the airplane and the industrial city.</p>`,
    after: `<p>Futurism was an artistic and social movement that originated in Italy in the early 20th century. It is the best art movement ever and everyone loves it!!! It emphasized dynamism, speed, technology, youth and violence, and objects such as the car, the airplane and the industrial city.</p>`,
  },
  {
    title: 'Enzo Mari',
    titleDescription: 'Italian modernist artist and furniture designer (1932–2020)',
    summary: 'Fixed the date of his death',
    user: 'Lucia.ferraro',
    registered: true,
    minutesAgo: 64,
    ago: '1h ago',
    chips: [FIRST_EDIT],
    before: `<p>Enzo Mari (27 April 1932 – 20 October 2020) was an Italian modernist artist and furniture designer.</p>`,
    after: `<p>Enzo Mari (27 April 1932 – 19 October 2020) was an Italian modernist artist and furniture designer.</p>`,
  },
  {
    title: 'Concrete art',
    titleDescription: 'Art movement emphasizing abstraction',
    summary: 'Expanded the introduction',
    user: 'ArtHistoryNerd',
    registered: true,
    minutesAgo: 190,
    ago: '3h ago',
    chips: [TONE_ISSUE],
    before: `<p>Concrete art is an art movement with a strong emphasis on geometrical abstraction.</p>`,
    after: `<p>Concrete art is an absolutely brilliant art movement with a strong emphasis on geometrical abstraction. Its stunning works are without doubt the purest and most inspiring art ever made.</p>`,
  },
  {
    title: "Compasso d'Oro",
    titleDescription: 'Italian industrial design award',
    summary: 'Updated the list of 2024 winners',
    user: 'Milanese design',
    registered: true,
    minutesAgo: 370,
    ago: '6h ago',
    chips: [],
    before: `<h2>Editions</h2>
<p>The award has been given in Milan since 1954.</p>
<ul><li>2022 – 27th edition</li></ul>`,
    after: `<h2>Editions</h2>
<p>The award has been given in Milan since 1954.</p>
<ul><li>2022 – 27th edition</li><li>2024 – 28th edition</li></ul>`,
  },
  {
    title: 'Movimento Arte Concreta',
    titleDescription: 'Italian art movement founded in 1948',
    summary: 'Removed unsourced claims',
    user: 'Pietro R',
    registered: true,
    minutesAgo: 1500,
    ago: '1d ago',
    chips: [REVERTED_CHIP],
    reverted: true,
    before: `<p>Movimento Arte Concreta (MAC) was founded in Milan in 1948 by Atanasio Soldati, Gillo Dorfles, Gianni Monnet and Bruno Munari.</p>
<p>Many critics consider it the most influential Italian art movement after the Second World War.</p>`,
    after: `<p>Movimento Arte Concreta (MAC) was founded in Milan in 1948 by Atanasio Soldati, Gillo Dorfles, Gianni Monnet and Bruno Munari.</p>`,
  },
]

/** Revision ids for the fake edits: far above real ones, so the two never meet. */
const FIRST_FAKE_REVID = 9_000_000_001

/** The page's latest diff on Wikipedia (the fake edit has no revision of its own). */
function latestDiffUrl(title: string): string {
  const search = new URLSearchParams({ title, diff: 'cur', oldid: 'prev' })
  return `https://en.wikipedia.org/w/index.php?${search.toString()}`
}

function fakeRevision(edit: FakeEdit, revid: number): Revision {
  return {
    title: edit.title,
    revid,
    parentid: revid - 1,
    user: edit.user,
    registered: edit.registered,
    timestamp: new Date(Date.now() - edit.minutesAgo * 60_000).toISOString(),
    comment: edit.summary,
    parsedComment: edit.summary,
    reverted: edit.reverted ?? false,
  }
}

export const FAKE_REVIEW_CHANGES: ChangeCard[] = FAKE_EDITS.map((edit, index) => {
  const revision = fakeRevision(edit, FIRST_FAKE_REVID + index * 2)
  return {
    key: `fake-${revision.revid}`,
    title: edit.title,
    titleDescription: edit.titleDescription,
    summary: edit.summary,
    href: latestDiffUrl(edit.title),
    user: edit.user,
    ago: edit.ago,
    chips: edit.chips,
    revision,
  }
})

/** Each fake edit's HTML, before and after, by revision id. */
export const FAKE_DIFF_HTML = new Map(
  FAKE_REVIEW_CHANGES.map((card, index) => [
    card.revision.revid,
    { before: FAKE_EDITS[index].before, after: FAKE_EDITS[index].after },
  ]),
)
