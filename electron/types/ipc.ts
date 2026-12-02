// Single source of truth for the IPC bridge shape.
// Mirror any change here in src/types/electron.d.ts.

export interface MessageSummary {
  id: number // index into the parsed message list
  subject: string
  fromName: string
  fromAddress: string
  to: string
  date: string | null // ISO string, or null if unparseable
  hasAttachments: boolean
  snippet: string
  size: number // raw byte size of the message
  labels: string[] // Gmail labels from the X-Gmail-Labels header (Inbox, Sent, Trash, …)
}

// A Gmail label paired with how many messages carry it. Powers the folder list.
export interface LabelCount {
  label: string
  count: number
}

export interface Attachment {
  filename: string
  contentType: string
  size: number
}

export interface FullMessage {
  id: number
  subject: string
  from: string
  to: string
  cc: string
  date: string | null
  html: string | null
  text: string | null
  attachments: Attachment[]
  labels: string[]
}

export interface MboxFilters {
  text?: string // matches subject / from / to / body
  from?: string // matches from name or address
  dateFrom?: string | null // ISO date (inclusive)
  dateTo?: string | null // ISO date (inclusive)
  hasAttachment?: boolean
  label?: string // restrict to messages carrying this Gmail label
}

export interface ParseResult {
  filePath: string
  fileName: string
  count: number
}

export interface QueryResult {
  messages: MessageSummary[]
  total: number // total matches before the display cap
  capped: boolean
}

// Outcome of reopening last session's archive from the on-disk index.
export interface RestoreResult {
  filePath: string
  fileName: string
  count: number // 0 when stale
  stale: boolean // archive changed on disk → caller should re-run parse
}

export interface ElectronAPI {
  mbox: {
    openDialog: () => Promise<string | null>
    parse: (filePath: string) => Promise<ParseResult>
    restore: () => Promise<RestoreResult | null>
    query: (filters: MboxFilters) => Promise<QueryResult>
    getMessage: (id: number) => Promise<FullMessage | null>
    getSenders: () => Promise<string[]>
    getLabels: () => Promise<LabelCount[]>
    saveAttachment: (id: number, index: number) => Promise<string | null>
    close: () => Promise<void>
  }
  onParseProgress: (callback: (done: number) => void) => void
}
