import { ScrollArea, Stack, UnstyledButton, Group, Text, Box } from '@mantine/core'
import { IconMail } from '@tabler/icons-react'
import type { LabelCount } from '../types/electron'
import { organizeFolders, type FolderEntry } from '../labels'

interface Props {
  labels: LabelCount[]
  total: number // total message count, for the "All mail" entry
  selected: string | null // currently active label, or null for "All mail"
  onSelect: (label: string | null) => void
}

export function FolderList({ labels, total, selected, onSelect }: Props) {
  const { system, custom } = organizeFolders(labels)

  return (
    <ScrollArea style={{ flex: 1 }}>
      <Stack gap={2} p="xs">
        <FolderRow
          icon={<IconMail size={16} />}
          label="All mail"
          count={total}
          active={selected === null}
          color="blue"
          onClick={() => onSelect(null)}
        />

        {system.map((f) => (
          <FolderRowFromEntry
            key={f.label}
            entry={f}
            active={selected === f.label}
            onSelect={onSelect}
          />
        ))}

        {custom.length > 0 && (
          <Text size="xs" c="dimmed" fw={600} px="xs" pt="sm" pb={2}>
            LABELS
          </Text>
        )}
        {custom.map((f) => (
          <FolderRowFromEntry
            key={f.label}
            entry={f}
            active={selected === f.label}
            onSelect={onSelect}
          />
        ))}

        {labels.length === 0 && (
          <Text size="xs" c="dimmed" px="xs" pt="xs">
            No Gmail labels found in this file.
          </Text>
        )}
      </Stack>
    </ScrollArea>
  )
}

function FolderRowFromEntry({
  entry,
  active,
  onSelect,
}: {
  entry: FolderEntry
  active: boolean
  onSelect: (label: string) => void
}) {
  const Icon = entry.meta.icon
  return (
    <FolderRow
      icon={<Icon size={16} />}
      label={entry.meta.display}
      count={entry.count}
      color={entry.meta.color}
      active={active}
      onClick={() => onSelect(entry.label)}
    />
  )
}

function FolderRow({
  icon,
  label,
  count,
  color,
  active,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  count: number
  color: string
  active: boolean
  onClick: () => void
}) {
  return (
    <UnstyledButton
      onClick={onClick}
      style={{
        borderRadius: 6,
        padding: '6px 8px',
        background: active ? `var(--mantine-color-${color}-light)` : undefined,
      }}
    >
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <Box c={active ? color : 'dimmed'} style={{ display: 'flex' }}>
            {icon}
          </Box>
          <Text size="sm" fw={active ? 600 : 400} truncate>
            {label}
          </Text>
        </Group>
        <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
          {count.toLocaleString()}
        </Text>
      </Group>
    </UnstyledButton>
  )
}
