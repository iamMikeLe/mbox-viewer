import { TextInput, Autocomplete, Switch, Group, Stack, Button } from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { IconSearch, IconX } from '@tabler/icons-react'

export interface FilterState {
  text: string
  from: string
  // Mantine v8 dates use ISO date strings ('YYYY-MM-DD'), not Date objects.
  dateRange: [string | null, string | null]
  hasAttachment: boolean
}

interface Props {
  value: FilterState
  senders: string[]
  onChange: (next: FilterState) => void
  onReset: () => void
}

export function FilterBar({ value, senders, onChange, onReset }: Props) {
  const active =
    value.text || value.from || value.hasAttachment || value.dateRange[0] || value.dateRange[1]

  return (
    <Stack gap="xs" p="sm">
      <TextInput
        placeholder="Search subject, sender, body…"
        leftSection={<IconSearch size={16} />}
        value={value.text}
        onChange={(e) => onChange({ ...value, text: e.currentTarget.value })}
      />
      <Autocomplete
        placeholder="Sender"
        data={senders}
        value={value.from}
        onChange={(from) => onChange({ ...value, from })}
        limit={20}
        clearable
      />
      <DatePickerInput
        type="range"
        placeholder="Date range"
        value={value.dateRange}
        onChange={(dateRange) => onChange({ ...value, dateRange })}
        clearable
        popoverProps={{ withinPortal: true }}
      />
      <Group justify="space-between">
        <Switch
          label="Has attachment"
          checked={value.hasAttachment}
          onChange={(e) => onChange({ ...value, hasAttachment: e.currentTarget.checked })}
        />
        <Button
          variant="subtle"
          size="compact-sm"
          leftSection={<IconX size={14} />}
          disabled={!active}
          onClick={onReset}
        >
          Clear
        </Button>
      </Group>
    </Stack>
  )
}
