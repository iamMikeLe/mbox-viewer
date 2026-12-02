import { useMemo, useState } from 'react'
import { ScrollArea, Stack, Text, Group, Divider, Button, Box, Title, Badge } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPaperclip, IconDownload } from '@tabler/icons-react'
import type { FullMessage } from '../types/electron'
import { labelMeta } from '../labels'

interface Props {
  message: FullMessage | null
  loading: boolean
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString()
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function MessageView({ message, loading }: Props) {
  const [savingIndex, setSavingIndex] = useState<number | null>(null)

  const saveAttachment = async (index: number, filename: string) => {
    if (!message) return
    setSavingIndex(index)
    try {
      const savedPath = await window.electronAPI.mbox.saveAttachment(message.id, index)
      if (savedPath) {
        notifications.show({ message: `Saved ${filename}`, color: 'green' })
      }
    } catch (err) {
      notifications.show({
        title: 'Failed to save attachment',
        message: err instanceof Error ? err.message : String(err),
        color: 'red',
      })
    } finally {
      setSavingIndex(null)
    }
  }

  // Sandbox the email HTML: no allow-scripts, so nothing in the message runs.
  const srcDoc = useMemo(() => {
    if (!message?.html) return null
    return `<!doctype html><html><head><meta charset="utf-8">
      <base target="_blank">
      <style>body{font-family:sans-serif;color:#111;background:#fff;margin:12px;}
      img{max-width:100%;height:auto;}</style></head>
      <body>${message.html}</body></html>`
  }, [message?.html])

  if (loading) {
    return (
      <Box p="xl">
        <Text c="dimmed">Loading message…</Text>
      </Box>
    )
  }

  if (!message) {
    return (
      <Box p="xl">
        <Text c="dimmed">Select a message to read it.</Text>
      </Box>
    )
  }

  return (
    <Stack gap={0} style={{ height: '100%' }}>
      <Box p="md">
        <Title order={4} mb="xs">
          {message.subject}
        </Title>
        <Text size="sm">
          <b>From:</b> {message.from}
        </Text>
        <Text size="sm">
          <b>To:</b> {message.to}
        </Text>
        {message.cc && (
          <Text size="sm">
            <b>Cc:</b> {message.cc}
          </Text>
        )}
        <Text size="sm" c="dimmed">
          {formatDateTime(message.date)}
        </Text>
        {message.labels.length > 0 && (
          <Group gap={6} mt="xs">
            {message.labels.map((label) => {
              const meta = labelMeta(label)
              return (
                <Badge key={label} color={meta.color} variant="light" size="sm" radius="sm">
                  {meta.display}
                </Badge>
              )
            })}
          </Group>
        )}
        {message.attachments.length > 0 && (
          <Group gap="xs" mt="xs">
            {message.attachments.map((a, i) => (
              <Button
                key={i}
                variant="light"
                size="compact-sm"
                loading={savingIndex === i}
                leftSection={<IconPaperclip size={12} />}
                rightSection={<IconDownload size={12} />}
                onClick={() => saveAttachment(i, a.filename)}
              >
                {a.filename} · {formatBytes(a.size)}
              </Button>
            ))}
          </Group>
        )}
      </Box>
      <Divider />
      {srcDoc ? (
        <iframe
          title="message"
          sandbox="allow-same-origin"
          srcDoc={srcDoc}
          style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
        />
      ) : (
        <ScrollArea style={{ flex: 1 }} p="md">
          <Text size="sm" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {message.text || '(no text content)'}
          </Text>
        </ScrollArea>
      )}
    </Stack>
  )
}
