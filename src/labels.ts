// Display metadata for Gmail's system labels and helpers to organize the
// raw X-Gmail-Labels values (from the backend) into a Gmail-like folder list.
import {
  IconInbox,
  IconStar,
  IconAlertCircle,
  IconSend,
  IconFile,
  IconAlertTriangle,
  IconTrash,
  IconMail,
  IconUsers,
  IconTag,
  IconMessage,
  IconRefresh,
  IconMessages,
  type IconProps,
} from '@tabler/icons-react'
import type { ComponentType } from 'react'
import type { LabelCount } from './types/electron'

export interface LabelMeta {
  display: string // friendly name shown in the UI
  color: string // Mantine color for the badge / active row
  icon: ComponentType<IconProps>
}

// Known system labels, in the order Gmail shows them. Keys are matched
// case-insensitively against the raw label strings from the mbox.
const SYSTEM: Record<string, LabelMeta> = {
  inbox: { display: 'Inbox', color: 'blue', icon: IconInbox },
  starred: { display: 'Starred', color: 'yellow', icon: IconStar },
  important: { display: 'Important', color: 'orange', icon: IconAlertCircle },
  sent: { display: 'Sent', color: 'teal', icon: IconSend },
  draft: { display: 'Drafts', color: 'gray', icon: IconFile },
  spam: { display: 'Spam', color: 'red', icon: IconAlertTriangle },
  trash: { display: 'Trash', color: 'red', icon: IconTrash },
  unread: { display: 'Unread', color: 'indigo', icon: IconMail },
  'category personal': { display: 'Personal', color: 'cyan', icon: IconUsers },
  'category social': { display: 'Social', color: 'cyan', icon: IconMessages },
  'category promotions': { display: 'Promotions', color: 'cyan', icon: IconTag },
  'category updates': { display: 'Updates', color: 'cyan', icon: IconRefresh },
  'category forums': { display: 'Forums', color: 'cyan', icon: IconMessage },
}

// The order the folder list renders known labels in.
const ORDER = [
  'inbox',
  'starred',
  'important',
  'sent',
  'draft',
  'spam',
  'trash',
  'category personal',
  'category social',
  'category promotions',
  'category updates',
  'category forums',
  'unread',
]

const DEFAULT_META: LabelMeta = { display: '', color: 'grape', icon: IconTag }

/** Look up display metadata for a raw label string (falls back for custom labels). */
export function labelMeta(label: string): LabelMeta {
  const meta = SYSTEM[label.toLowerCase()]
  if (meta) return meta
  return { ...DEFAULT_META, display: label }
}

export interface FolderEntry extends LabelCount {
  meta: LabelMeta
  system: boolean
}

/**
 * Split the label counts into two ordered groups: recognized system folders
 * (in Gmail's order) and custom user labels (alphabetical). Empty labels drop out.
 */
export function organizeFolders(counts: LabelCount[]): {
  system: FolderEntry[]
  custom: FolderEntry[]
} {
  const byKey = new Map(counts.map((c) => [c.label.toLowerCase(), c]))

  const system: FolderEntry[] = []
  for (const key of ORDER) {
    const c = byKey.get(key)
    if (c) system.push({ ...c, meta: SYSTEM[key], system: true })
  }

  const custom: FolderEntry[] = counts
    .filter((c) => !(c.label.toLowerCase() in SYSTEM))
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((c) => ({ ...c, meta: labelMeta(c.label), system: false }))

  return { system, custom }
}
