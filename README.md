# Mbox Viewer

A desktop app for browsing `.mbox` email archives, such as a Gmail export from Google Takeout, without importing
them into a mail client. Open the file, and the messages show in a Gmail-like layout with folders, search and filters.

![Mbox Viewer with the demo mailbox](docs/screenshot-main.png)

## Features

- **Folders from Gmail labels:** Inbox, Sent, Starred, Drafts and your own labels, with message counts, read from
  Takeout's `X-Gmail-Labels` header.
- **Search and filters:** full-text search over subject, sender, recipients and body; sender autocomplete; date
  range; "has attachment".
- **Large archives:** the message list is virtualized, and message bodies are read from the file only when opened,
  so archives with tens of thousands of messages stay responsive.
- **Instant reopen:** the parsed index is cached on disk (gzipped NDJSON), so the last archive reopens on start
  without parsing it again.
- **Safe HTML:** HTML emails render in a sandboxed iframe with scripts disabled.
- **Attachments:** save any attachment to disk.

![An HTML email rendered in the sandboxed view](docs/screenshot-html.png)

## Download

Signed and notarized macOS builds are on the [Releases page](https://github.com/iamMikeLe/mbox-viewer/releases/latest):
`Mbox-Viewer-0.1.0-arm64.dmg` for Apple Silicon, `Mbox-Viewer-0.1.0-x64.dmg` for Intel.

## Try it

You need Node.js and npm.

```bash
npm install
npm run dev
```

Then open `samples/demo.mbox`, a small mailbox with made-up messages, labels and attachments.

## Build

```bash
npm run build:mac   # macOS .dmg (arm64 and x64)
npm run build:win   # Windows installer (x64)
```

The installers are written to `release/`. macOS builds are signed with the Developer ID in `package.json` and notarized; set
`APPLE_KEYCHAIN_PROFILE` to a `notarytool` keychain profile first.

## How it works

| Part | What it does |
|---|---|
| `electron/services/mboxFormat.ts` | Scans the file for message boundaries (`From ` lines) and records each message's byte range. |
| `electron/services/MboxService.ts` | Parses each message with `mailparser`, builds the index (summaries, search text, dates, labels) and answers queries. |
| `electron/services/MboxCache.ts` | Streams the index to and from a gzipped cache, keyed by file path, size and modification time. |
| `electron/ipc/handlers.ts` | The IPC API between the Electron main process and the React UI. |
| `src/` | React and Mantine UI: folder list, filter bar, virtualized message list, message view. |

Parsing and file access stay in the main process; the UI only receives the data it shows.

## Tech stack

Electron, React 19, TypeScript, Vite, Mantine, mailparser, electron-builder.

## License

MIT, see [LICENSE](LICENSE).
