import fsp from 'node:fs/promises'
import path from 'node:path'
import mailparser from 'mailparser'
import * as cache from './MboxCache.js'
import { scanMbox, unescapeFrom, type MessageRange } from './mboxFormat.js'
import type {
  MessageSummary,
  FullMessage,
  MboxFilters,
  QueryResult,
  LabelCount,
  RestoreResult,
} from '../types/ipc.js'

// mailparser is CJS; grab simpleParser off the default export so this works
// whether Node exposes it as a named export or not.
const { simpleParser } = mailparser

const MAX_RESULTS = 50000 // cap the list we hand to the renderer (list is virtualized)
const SNIPPET_LEN = 200
const SEARCH_BODY_CAP = 20000 // chars of body text kept per message for search

interface Loaded {
  filePath: string
  summaries: MessageSummary[]
  // Byte ranges into the mbox file. Message bodies are read on demand rather
  // than held in memory, so the index can be restored from cache without
  // touching the archive.
  ranges: MessageRange[]
  searchText: string[] // lowercased subject + from + to + body, per message
  dateMs: (number | null)[] // parsed date in ms for range filtering
  labelCounts: LabelCount[] // distinct Gmail labels + how many messages carry each
}

let loaded: Loaded | null = null

/**
 * Parse a Gmail Takeout `X-Gmail-Labels` header into a clean list of labels.
 * The header is a comma-separated list; Gmail escapes literal commas in a
 * label name as "\," so we split on unescaped commas only.
 */
function parseLabels(header: string | undefined): string[] {
  if (!header) return []
  const out: string[] = []
  let buf = ''
  for (let i = 0; i < header.length; i++) {
    const ch = header[i]
    if (ch === '\\' && i + 1 < header.length) {
      buf += header[++i] // keep the escaped char verbatim
    } else if (ch === ',') {
      out.push(buf)
      buf = ''
    } else {
      buf += ch
    }
  }
  out.push(buf)
  return out.map((l) => l.trim()).filter(Boolean)
}

/** Read one message's raw bytes out of the mbox file. */
async function readRange(handle: fsp.FileHandle, range: MessageRange): Promise<Buffer> {
  const length = range.end - range.start
  const buf = Buffer.allocUnsafe(length)
  const { bytesRead } = await handle.read(buf, 0, length, range.start)
  return unescapeFrom(bytesRead === length ? buf : buf.subarray(0, bytesRead))
}

async function readMessageBytes(id: number): Promise<Buffer | null> {
  if (!loaded || id < 0 || id >= loaded.ranges.length) return null
  const handle = await fsp.open(loaded.filePath, 'r')
  try {
    return await readRange(handle, loaded.ranges[id])
  } finally {
    await handle.close()
  }
}

function tallyLabels(summaries: MessageSummary[]): LabelCount[] {
  const counts = new Map<string, number>()
  for (const s of summaries) {
    for (const label of s.labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, count]) => ({ label, count }))
}

function cleanSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, SNIPPET_LEN)
}

/** Parse the mbox at filePath, hold the index in memory and cache it to disk. */
export async function parseMbox(
  filePath: string,
  onProgress: (done: number) => void,
): Promise<{ count: number }> {
  const stat = await fsp.stat(filePath)
  const ranges = await scanMbox(filePath)

  const summaries: MessageSummary[] = []
  const searchText: string[] = []
  const dateMs: (number | null)[] = []

  const handle = await fsp.open(filePath, 'r')
  try {
    for (let i = 0; i < ranges.length; i++) {
      const range = ranges[i]
      try {
        const raw = await readRange(handle, range)
        const mail = await simpleParser(raw)
        const fromValue = mail.from?.value?.[0]
        const text = mail.text ?? ''
        const attachments = (mail.attachments ?? []).filter((a) => a.filename || !a.related)
        const dateIso = mail.date ? mail.date.toISOString() : null
        const labels = parseLabels(mail.headers.get('x-gmail-labels') as string | undefined)

        summaries.push({
          id: i,
          subject: mail.subject ?? '(no subject)',
          fromName: fromValue?.name ?? '',
          fromAddress: fromValue?.address ?? '',
          to: addressText(mail.to),
          date: dateIso,
          hasAttachments: attachments.length > 0,
          snippet: cleanSnippet(text),
          size: range.end - range.start,
          labels,
        })
        searchText.push(
          [mail.subject, mail.from?.text, addressText(mail.to), text.slice(0, SEARCH_BODY_CAP)]
            .filter(Boolean)
            .join(' ')
            .toLowerCase(),
        )
        dateMs.push(mail.date ? mail.date.getTime() : null)
      } catch {
        // Keep a placeholder so ids stay aligned with the range list.
        summaries.push({
          id: i,
          subject: '(unparseable message)',
          fromName: '',
          fromAddress: '',
          to: '',
          date: null,
          hasAttachments: false,
          snippet: '',
          size: range.end - range.start,
          labels: [],
        })
        searchText.push('')
        dateMs.push(null)
      }

      if ((i + 1) % 100 === 0) onProgress(i + 1)
    }
  } finally {
    await handle.close()
  }

  onProgress(ranges.length)

  loaded = {
    filePath,
    summaries,
    ranges,
    searchText,
    dateMs,
    labelCounts: tallyLabels(summaries),
  }

  await cache.writeCache(filePath, stat, { summaries, searchText, dateMs, ranges })
  await cache.writeLastFile(filePath)

  return { count: ranges.length }
}

/**
 * Reopen the archive from the last session using the on-disk index.
 * Returns null when there is nothing to restore; `stale: true` means the
 * archive is still there but its index is unusable, so the caller should
 * re-run parseMbox.
 */
export async function restoreLast(): Promise<RestoreResult | null> {
  const filePath = await cache.readLastFile()
  if (!filePath) return null

  let stat
  try {
    stat = await fsp.stat(filePath)
  } catch {
    // Archive was moved or deleted — stop pointing at it.
    await cache.writeLastFile(null)
    await cache.deleteCache(filePath)
    return null
  }

  const payload = await cache.readCache(filePath, stat)
  const fileName = path.basename(filePath)
  if (!payload) return { filePath, fileName, count: 0, stale: true }

  loaded = {
    filePath,
    summaries: payload.summaries,
    ranges: payload.ranges,
    searchText: payload.searchText,
    dateMs: payload.dateMs,
    labelCounts: tallyLabels(payload.summaries),
  }
  return { filePath, fileName, count: payload.summaries.length, stale: false }
}

// mailparser's address fields can be a single object or an array.
function addressText(field: unknown): string {
  if (!field) return ''
  const arr = Array.isArray(field) ? field : [field]
  return arr
    .map((a) => (a as { text?: string })?.text ?? '')
    .filter(Boolean)
    .join(', ')
}

/** Filter the loaded messages and return a capped page of summaries. */
export function query(filters: MboxFilters): QueryResult {
  if (!loaded) return { messages: [], total: 0, capped: false }

  const text = filters.text?.trim().toLowerCase()
  const from = filters.from?.trim().toLowerCase()
  const fromMs = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null
  // dateTo is inclusive → extend to end of that day.
  const toMs = filters.dateTo ? new Date(filters.dateTo).getTime() + 86_400_000 - 1 : null

  const matched: MessageSummary[] = []
  let total = 0

  for (let i = 0; i < loaded.summaries.length; i++) {
    const s = loaded.summaries[i]

    if (text && !loaded.searchText[i].includes(text)) continue
    if (from) {
      const hay = `${s.fromName} ${s.fromAddress} ${s.to}`.toLowerCase()
      if (!hay.includes(from)) continue
    }
    if (filters.hasAttachment && !s.hasAttachments) continue
    if (filters.label && !s.labels.includes(filters.label)) continue
    if (fromMs !== null || toMs !== null) {
      const d = loaded.dateMs[i]
      if (d === null) continue
      if (fromMs !== null && d < fromMs) continue
      if (toMs !== null && d > toMs) continue
    }

    total++
    if (matched.length < MAX_RESULTS) matched.push(s)
  }

  return { messages: matched, total, capped: total > MAX_RESULTS }
}

/** Distinct Gmail labels with message counts, for the folder list. */
export function getLabels(): LabelCount[] {
  return loaded ? loaded.labelCounts : []
}

/** Distinct sender labels, for the sender filter dropdown. */
export function getSenders(): string[] {
  if (!loaded) return []
  const set = new Set<string>()
  for (const s of loaded.summaries) {
    const label = s.fromName || s.fromAddress
    if (label) set.add(label)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

/** Fully parse one message on demand. */
export async function getMessage(id: number): Promise<FullMessage | null> {
  const raw = await readMessageBytes(id)
  if (!raw) return null
  const mail = await simpleParser(raw)
  return {
    id,
    subject: mail.subject ?? '(no subject)',
    from: mail.from?.text ?? '',
    to: addressText(mail.to),
    cc: addressText(mail.cc),
    date: mail.date ? mail.date.toISOString() : null,
    html: typeof mail.html === 'string' ? mail.html : null,
    text: mail.text ?? null,
    attachments: (mail.attachments ?? [])
      .filter((a) => a.filename || !a.related)
      .map((a) => ({
        filename: a.filename ?? '(unnamed)',
        contentType: a.contentType ?? 'application/octet-stream',
        size: a.size ?? 0,
      })),
    // Reuse the labels parsed during the summary pass (kept aligned by id).
    labels: loaded?.summaries[id]?.labels ?? [],
  }
}

/** Retrieve one attachment's raw bytes, using the same filter/order as getMessage. */
export async function getAttachmentContent(
  id: number,
  index: number,
): Promise<{ filename: string; content: Buffer } | null> {
  const raw = await readMessageBytes(id)
  if (!raw) return null
  const mail = await simpleParser(raw)
  const attachments = (mail.attachments ?? []).filter((a) => a.filename || !a.related)
  const att = attachments[index]
  if (!att) return null
  return {
    filename: att.filename ?? 'attachment',
    content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content),
  }
}

export async function close(): Promise<void> {
  loaded = null
  await cache.writeLastFile(null)
}
