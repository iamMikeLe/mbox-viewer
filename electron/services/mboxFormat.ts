import fs from 'node:fs'

// Low-level mbox framing. Kept free of electron/mailparser imports so it can be
// exercised on its own.

export interface MessageRange {
  start: number // byte offset of the message in the mbox file
  end: number // exclusive
}

const FROM_MARKER = Buffer.from('From ')
const LF = 0x0a
const CR = 0x0d
const GT = 0x3e

/**
 * Scan an mbox file and return the byte range of each RFC822 message.
 * A message starts on a "From " line that follows a blank line (or BOF); the
 * envelope line itself is excluded from the range.
 */
export async function scanMbox(filePath: string): Promise<MessageRange[]> {
  const stream = fs.createReadStream(filePath)
  const ranges: MessageRange[] = []

  let msgStart = 0
  let lineStart = 0
  let lineLen = 0
  const prefix = Buffer.alloc(FROM_MARKER.length)
  let prefixLen = 0
  let prevBlank = true // start-of-file counts as a boundary
  let pos = 0 // absolute offset of the current chunk

  const push = (start: number, end: number) => {
    if (end > start) ranges.push({ start, end })
  }
  const isFromLine = () => prefixLen === FROM_MARKER.length && prefix.equals(FROM_MARKER)

  for await (const chunk of stream as AsyncIterable<Buffer>) {
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i]
      if (byte === LF) {
        if (prevBlank && isFromLine()) {
          push(msgStart, lineStart)
          msgStart = pos + i + 1
        }
        // A lone CR counts as blank so CRLF archives split the same way.
        prevBlank = lineLen === 0 || (lineLen === 1 && prefix[0] === CR)
        lineStart = pos + i + 1
        lineLen = 0
        prefixLen = 0
      } else {
        if (prefixLen < prefix.length) prefix[prefixLen++] = byte
        lineLen++
      }
    }
    pos += chunk.length
  }

  // Final line may lack a trailing newline.
  if (lineLen > 0 && prevBlank && isFromLine()) {
    push(msgStart, lineStart)
    msgStart = pos
  }
  push(msgStart, pos)

  return ranges
}

/**
 * Undo mboxrd/mboxo quoting: lines matching />+From / lose one '>'.
 * Done on bytes because '>' and ASCII "From " can never appear inside a
 * multi-byte UTF-8 sequence.
 */
export function unescapeFrom(buf: Buffer): Buffer {
  const parts: Buffer[] = []
  let changed = false
  let start = 0

  for (let i = 0; i <= buf.length; i++) {
    if (i !== buf.length && buf[i] !== LF) continue
    const lineEnd = Math.min(i + 1, buf.length) // keep the newline with the line
    let j = start
    while (j < i && buf[j] === GT) j++
    const quotedFrom =
      j > start &&
      i - j >= FROM_MARKER.length &&
      buf.subarray(j, j + FROM_MARKER.length).equals(FROM_MARKER)
    if (quotedFrom) {
      parts.push(buf.subarray(start + 1, lineEnd))
      changed = true
    } else {
      parts.push(buf.subarray(start, lineEnd))
    }
    start = i + 1
  }

  return changed ? Buffer.concat(parts) : buf
}
