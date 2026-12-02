import { app } from 'electron'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import readline from 'node:readline'
import zlib from 'node:zlib'
import { pipeline } from 'node:stream/promises'
import type { MessageSummary } from '../types/ipc.js'
import type { MessageRange } from './mboxFormat.js'

// On-disk index cache so reopening an already-parsed mbox is instant instead of
// re-running mailparser over every message.
//
// Layout: gzipped NDJSON. First line is a header describing the source file,
// then one line per message. Streaming both ways keeps memory flat and avoids
// building a multi-hundred-MB JSON string for large archives.

const CACHE_VERSION = 3
const KEEP_CACHES = 3 // most recently used archives to keep indexed on disk

export interface CachePayload {
  summaries: MessageSummary[]
  searchText: string[]
  dateMs: (number | null)[]
  ranges: MessageRange[]
}

interface CacheHeader {
  v: number
  filePath: string
  size: number
  mtimeMs: number
  count: number
}

interface CacheRecord {
  s: MessageSummary
  t: string
  d: number | null
  o: [number, number]
}

// JSON.stringify emits U+2028/U+2029 raw, but readline treats both as line
// breaks — a message body containing one would split its record in half on
// read and invalidate the whole cache. Escape them; JSON.parse turns the
// escapes back into the original characters, so content round-trips exactly.
// Built from char codes so the separators never appear literally in this file
// (they are line terminators in JS source too).
const LINE_SEPARATOR = String.fromCharCode(0x2028)
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029)
const LINE_SEPARATORS = new RegExp(`[${LINE_SEPARATOR}${PARAGRAPH_SEPARATOR}]`, 'g')
const SEPARATOR_ESCAPES: Record<string, string> = {
  [LINE_SEPARATOR]: '\\u2028',
  [PARAGRAPH_SEPARATOR]: '\\u2029',
}

function encodeLine(value: unknown): string {
  return `${JSON.stringify(value).replace(LINE_SEPARATORS, (c) => SEPARATOR_ESCAPES[c])}\n`
}

function cacheDir(): string {
  return path.join(app.getPath('userData'), 'mbox-index')
}

function statePath(): string {
  return path.join(app.getPath('userData'), 'mbox-state.json')
}

/** Windows paths are case-insensitive, so normalise before hashing/comparing. */
function normalizePath(filePath: string): string {
  const resolved = path.resolve(filePath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function cachePathFor(filePath: string): string {
  const key = crypto.createHash('sha1').update(normalizePath(filePath)).digest('hex')
  return path.join(cacheDir(), `${key}.ndjson.gz`)
}

/** Remember which archive to reopen on next launch. Pass null to forget. */
export async function writeLastFile(filePath: string | null): Promise<void> {
  try {
    if (filePath === null) {
      await fsp.rm(statePath(), { force: true })
      return
    }
    await fsp.mkdir(path.dirname(statePath()), { recursive: true })
    await fsp.writeFile(statePath(), JSON.stringify({ lastFilePath: filePath }, null, 2), 'utf-8')
  } catch {
    // A missing state file only costs the user one manual reopen; never fatal.
  }
}

export async function readLastFile(): Promise<string | null> {
  try {
    const raw = await fsp.readFile(statePath(), 'utf-8')
    const parsed = JSON.parse(raw) as { lastFilePath?: unknown }
    return typeof parsed.lastFilePath === 'string' ? parsed.lastFilePath : null
  } catch {
    return null
  }
}

/** Write the parsed index for filePath. Best-effort: failures are swallowed. */
export async function writeCache(
  filePath: string,
  stat: { size: number; mtimeMs: number },
  data: CachePayload,
): Promise<void> {
  const target = cachePathFor(filePath)
  const tmp = `${target}.tmp`
  try {
    await fsp.mkdir(cacheDir(), { recursive: true })

    const header: CacheHeader = {
      v: CACHE_VERSION,
      filePath: normalizePath(filePath),
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      count: data.summaries.length,
    }

    await pipeline(
      (function* () {
        yield encodeLine(header)
        for (let i = 0; i < data.summaries.length; i++) {
          const record: CacheRecord = {
            s: data.summaries[i],
            t: data.searchText[i],
            d: data.dateMs[i],
            o: [data.ranges[i].start, data.ranges[i].end],
          }
          yield encodeLine(record)
        }
      })(),
      // level 1: the index is written on every open, so favour speed over size.
      zlib.createGzip({ level: 1 }),
      fs.createWriteStream(tmp),
    )

    await fsp.rm(target, { force: true })
    await fsp.rename(tmp, target)
    await pruneCaches(target)
  } catch {
    await fsp.rm(tmp, { force: true }).catch(() => {})
  }
}

/**
 * Load the cached index for filePath, or null if there is none, it is from an
 * older format, or the archive changed on disk since it was written.
 */
export async function readCache(
  filePath: string,
  stat: { size: number; mtimeMs: number },
): Promise<CachePayload | null> {
  const source = cachePathFor(filePath)
  if (!fs.existsSync(source)) return null

  let failed = false
  const input = fs.createReadStream(source)
  const gunzip = zlib.createGunzip()
  // A truncated or corrupt cache must degrade to a re-parse, not crash the app.
  input.on('error', () => {
    failed = true
  })
  gunzip.on('error', () => {
    failed = true
    input.destroy()
  })

  const summaries: MessageSummary[] = []
  const searchText: string[] = []
  const dateMs: (number | null)[] = []
  const ranges: MessageRange[] = []
  let header: CacheHeader | null = null

  try {
    const rl = readline.createInterface({ input: input.pipe(gunzip), crlfDelay: Infinity })
    for await (const line of rl) {
      if (!line) continue
      if (!header) {
        header = JSON.parse(line) as CacheHeader
        if (
          header.v !== CACHE_VERSION ||
          header.filePath !== normalizePath(filePath) ||
          header.size !== stat.size ||
          header.mtimeMs !== stat.mtimeMs
        ) {
          rl.close()
          input.destroy()
          await fsp.rm(source, { force: true }).catch(() => {})
          return null
        }
        continue
      }
      const record = JSON.parse(line) as CacheRecord
      summaries.push(record.s)
      searchText.push(record.t)
      dateMs.push(record.d)
      ranges.push({ start: record.o[0], end: record.o[1] })
    }
  } catch {
    return null
  }

  // Short read means the cache was truncated (e.g. the app was killed mid-write).
  if (failed || !header || summaries.length !== header.count) return null

  return { summaries, searchText, dateMs, ranges }
}

export async function deleteCache(filePath: string): Promise<void> {
  await fsp.rm(cachePathFor(filePath), { force: true }).catch(() => {})
}

/** Keep only the most recently written caches so userData doesn't grow forever. */
async function pruneCaches(keepPath: string): Promise<void> {
  try {
    const entries = await fsp.readdir(cacheDir())
    const files = await Promise.all(
      entries
        .filter((name) => name.endsWith('.ndjson.gz'))
        .map(async (name) => {
          const full = path.join(cacheDir(), name)
          const stat = await fsp.stat(full)
          return { full, mtimeMs: stat.mtimeMs }
        }),
    )
    files.sort((a, b) => b.mtimeMs - a.mtimeMs)
    for (const file of files.slice(KEEP_CACHES)) {
      if (file.full === keepPath) continue
      await fsp.rm(file.full, { force: true }).catch(() => {})
    }
  } catch {
    // Pruning is housekeeping only.
  }
}
