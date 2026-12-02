import { useEffect, useRef, useState } from 'react'
import { Text, Group, Box, Badge } from '@mantine/core'
import { IconPaperclip } from '@tabler/icons-react'
import type { MessageSummary } from '../types/electron'
import { labelMeta } from '../labels'

interface Props {
  messages: MessageSummary[]
  selectedId: number | null
  onSelect: (id: number) => void
}

const ROW_HEIGHT = 100 // fixed so the virtual window is simple top/height math
const OVERSCAN = 6
const MAX_ROW_BADGES = 3 // labels shown per row before "+N"

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function MessageList({ messages, selectedId, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewport, setViewport] = useState(600)

  // Track the scroll container's height so the window covers what's visible.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setViewport(el.clientHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // New filter results → jump back to the top.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
    setScrollTop(0)
  }, [messages])

  if (messages.length === 0) {
    return (
      <Box p="xl" style={{ flex: 1 }}>
        <Text c="dimmed" ta="center" size="sm">
          No messages match the current filters.
        </Text>
      </Box>
    )
  }

  const total = messages.length
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
  const end = Math.min(total, Math.ceil((scrollTop + viewport) / ROW_HEIGHT) + OVERSCAN)
  const visible = messages.slice(start, end)

  return (
    <div
      ref={ref}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      style={{ flex: 1, overflowY: 'auto', position: 'relative' }}
    >
      <div style={{ height: total * ROW_HEIGHT, position: 'relative' }}>
        {visible.map((m, i) => {
          const index = start + i
          const selected = m.id === selectedId
          return (
            <div
              key={m.id}
              onClick={() => onSelect(m.id)}
              style={{
                position: 'absolute',
                top: index * ROW_HEIGHT,
                left: 0,
                right: 0,
                height: ROW_HEIGHT,
                padding: '10px 12px',
                boxSizing: 'border-box',
                overflow: 'hidden',
                cursor: 'pointer',
                borderBottom: '1px solid var(--mantine-color-dark-4)',
                background: selected ? 'var(--mantine-color-dark-5)' : undefined,
              }}
            >
              <Group justify="space-between" gap="xs" wrap="nowrap">
                <Text size="sm" fw={600} truncate>
                  {m.fromName || m.fromAddress || '(unknown sender)'}
                </Text>
                <Group gap={4} wrap="nowrap">
                  {m.hasAttachments && <IconPaperclip size={14} />}
                  <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {formatDate(m.date)}
                  </Text>
                </Group>
              </Group>
              <Text size="sm" truncate>
                {m.subject}
              </Text>
              <Text size="xs" c="dimmed" truncate>
                {m.snippet}
              </Text>
              {m.labels.length > 0 && (
                <Group gap={4} mt={4} wrap="nowrap" style={{ overflow: 'hidden' }}>
                  {m.labels.slice(0, MAX_ROW_BADGES).map((label) => {
                    const meta = labelMeta(label)
                    return (
                      <Badge
                        key={label}
                        color={meta.color}
                        variant="light"
                        size="xs"
                        radius="sm"
                        style={{ flexShrink: 0 }}
                      >
                        {meta.display}
                      </Badge>
                    )
                  })}
                  {m.labels.length > MAX_ROW_BADGES && (
                    <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                      +{m.labels.length - MAX_ROW_BADGES}
                    </Text>
                  )}
                </Group>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
