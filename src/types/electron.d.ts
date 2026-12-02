// Renderer-side mirror of electron/types/ipc.ts. Keep both in sync.

export interface MessageSummary {
  id: number
  subject: string
  fromName: string
  fromAddress: string
  to: string
  date: string | null
  hasAttachments: boolean
  snippet: string
  size: number
  labels: string[]
}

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
  text?: string
  from?: string
  dateFrom?: string | null
  dateTo?: string | null
  hasAttachment?: boolean
  label?: string
}

export interface ParseResult {
  filePath: string
  fileName: string
  count: number
}

export interface QueryResult {
  messages: MessageSummary[]
  total: number
  capped: boolean
}

export interface RestoreResult {
  filePath: string
  fileName: string
  count: number
  stale: boolean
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

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
