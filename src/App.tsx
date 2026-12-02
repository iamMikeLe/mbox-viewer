import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppShell, Box, Button, Group, Text, Progress, Divider, Flex, Loader } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconMailOpened, IconFolderOpen } from '@tabler/icons-react'
import { FilterBar, type FilterState } from './components/FilterBar'
import { FolderList } from './components/FolderList'
import { MessageList } from './components/MessageList'
import { MessageView } from './components/MessageView'
import type { FullMessage, LabelCount, ParseResult, QueryResult } from './types/electron'

const EMPTY_FILTERS: FilterState = {
  text: '',
  from: '',
  dateRange: [null, null],
  hasAttachment: false,
}

export default function App() {
  const [fileInfo, setFileInfo] = useState<ParseResult | null>(null)
  const [parsing, setParsing] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [progress, setProgress] = useState(0)

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [debouncedText] = useDebouncedValue(filters.text, 250)
  const [senders, setSenders] = useState<string[]>([])
  const [labels, setLabels] = useState<LabelCount[]>([])
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)
  const [result, setResult] = useState<QueryResult>({ messages: [], total: 0, capped: false })

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [message, setMessage] = useState<FullMessage | null>(null)
  const [loadingMessage, setLoadingMessage] = useState(false)

  // Wire up parse-progress events once.
  useEffect(() => {
    window.electronAPI.onParseProgress((done) => setProgress(done))
  }, [])

  // Adopt a freshly parsed or restored archive as the active one.
  const applyLoaded = useCallback(async (info: ParseResult) => {
    setFileInfo(info)
    setFilters(EMPTY_FILTERS)
    setSelectedId(null)
    setMessage(null)
    setSelectedLabel(null)
    setSenders(await window.electronAPI.mbox.getSenders())
    setLabels(await window.electronAPI.mbox.getLabels())
  }, [])

  // Reopen the archive from the last session using the cached index.
  // The ref keeps StrictMode's double-invoked effect from restoring twice.
  const restoreStarted = useRef(false)
  useEffect(() => {
    if (restoreStarted.current) return
    restoreStarted.current = true
    ;(async () => {
      try {
        const info = await window.electronAPI.mbox.restore()
        if (!info) return

        if (!info.stale) {
          await applyLoaded({ filePath: info.filePath, fileName: info.fileName, count: info.count })
          return
        }

        // Archive changed on disk since we indexed it — rebuild the index.
        setParsing(true)
        setProgress(0)
        const fresh = await window.electronAPI.mbox.parse(info.filePath)
        await applyLoaded(fresh)
        notifications.show({
          message: `${fresh.fileName} changed on disk — re-indexed ${fresh.count.toLocaleString()} messages`,
          color: 'green',
        })
      } catch (err) {
        notifications.show({
          title: 'Could not reopen the last file',
          message: err instanceof Error ? err.message : String(err),
          color: 'red',
        })
      } finally {
        setParsing(false)
        setRestoring(false)
      }
    })()
  }, [applyLoaded])

  const runQuery = useCallback(async () => {
    if (!fileInfo) return
    const res = await window.electronAPI.mbox.query({
      text: debouncedText || undefined,
      from: filters.from || undefined,
      dateFrom: filters.dateRange[0],
      dateTo: filters.dateRange[1],
      hasAttachment: filters.hasAttachment || undefined,
      label: selectedLabel || undefined,
    })
    setResult(res)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileInfo, debouncedText, filters.from, filters.dateRange[0], filters.dateRange[1], filters.hasAttachment, selectedLabel])

  // Re-query whenever filters change (text is debounced).
  useEffect(() => {
    runQuery()
  }, [runQuery])

  // Load the selected message body.
  useEffect(() => {
    if (selectedId === null) {
      setMessage(null)
      return
    }
    let cancelled = false
    setLoadingMessage(true)
    window.electronAPI.mbox
      .getMessage(selectedId)
      .then((m) => {
        if (!cancelled) setMessage(m)
      })
      .finally(() => {
        if (!cancelled) setLoadingMessage(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  const handleOpen = async () => {
    const filePath = await window.electronAPI.mbox.openDialog()
    if (!filePath) return

    setParsing(true)
    setProgress(0)
    setSelectedId(null)
    setMessage(null)
    setSelectedLabel(null)
    try {
      const info = await window.electronAPI.mbox.parse(filePath)
      await applyLoaded(info)
      notifications.show({
        message: `Loaded ${info.count.toLocaleString()} messages from ${info.fileName}`,
        color: 'green',
      })
    } catch (err) {
      notifications.show({
        title: 'Failed to open file',
        message: err instanceof Error ? err.message : String(err),
        color: 'red',
      })
    } finally {
      setParsing(false)
    }
  }

  const resultLabel = useMemo(() => {
    if (!fileInfo) return ''
    const shown = result.messages.length
    if (result.capped) return `Showing ${shown.toLocaleString()} of ${result.total.toLocaleString()} matches`
    return `${result.total.toLocaleString()} message${result.total === 1 ? '' : 's'}`
  }, [fileInfo, result])

  return (
    <AppShell header={{ height: 56 }} padding={0}>
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group gap="xs">
            <IconMailOpened size={22} />
            <Text fw={700}>Mbox Viewer</Text>
            {fileInfo && (
              <Text size="sm" c="dimmed">
                — {fileInfo.fileName}
              </Text>
            )}
          </Group>
          <Group gap="md">
            {fileInfo && <Text size="sm" c="dimmed">{resultLabel}</Text>}
            <Button
              leftSection={<IconFolderOpen size={16} />}
              onClick={handleOpen}
              loading={parsing}
            >
              Open mbox
            </Button>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Main>
        {parsing && (
          <Box px="md" py="xs">
            <Text size="xs" c="dimmed" mb={4}>
              Parsing… {progress.toLocaleString()} messages
            </Text>
            <Progress value={100} animated striped />
          </Box>
        )}

        {restoring && !parsing ? (
          <Flex align="center" justify="center" style={{ height: 'calc(100vh - 56px)' }}>
            <Loader />
          </Flex>
        ) : !fileInfo && !parsing ? (
          <Flex align="center" justify="center" direction="column" gap="md" style={{ height: 'calc(100vh - 56px)' }}>
            <IconMailOpened size={64} opacity={0.4} />
            <Text c="dimmed">Open a .mbox email backup to browse it.</Text>
            <Button leftSection={<IconFolderOpen size={16} />} onClick={handleOpen} size="md">
              Open mbox file
            </Button>
          </Flex>
        ) : (
          <Flex style={{ height: 'calc(100vh - 56px)' }}>
            {/* Folder pane: Gmail labels */}
            <Flex
              direction="column"
              style={{ width: 210, borderRight: '1px solid var(--mantine-color-dark-4)' }}
            >
              <FolderList
                labels={labels}
                total={fileInfo?.count ?? 0}
                selected={selectedLabel}
                onSelect={(label) => {
                  setSelectedLabel(label)
                  setSelectedId(null)
                }}
              />
            </Flex>
            {/* Left pane: filters + list */}
            <Flex
              direction="column"
              style={{ width: 380, borderRight: '1px solid var(--mantine-color-dark-4)' }}
            >
              <FilterBar
                value={filters}
                senders={senders}
                onChange={setFilters}
                onReset={() => setFilters(EMPTY_FILTERS)}
              />
              <Divider />
              <MessageList
                messages={result.messages}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </Flex>
            {/* Right pane: message */}
            <Box style={{ flex: 1, height: '100%', overflow: 'hidden' }}>
              <MessageView message={message} loading={loadingMessage} />
            </Box>
          </Flex>
        )}
      </AppShell.Main>
    </AppShell>
  )
}
