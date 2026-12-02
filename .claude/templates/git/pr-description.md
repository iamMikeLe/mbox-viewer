# PR descriptions

```markdown
## Summary
- What changed and why (2-5 bullets)
- Modules touched
- Migration or breaking-change notes, if any
- Closes #<issue>

## How to test
Copy-paste commands, run from the repo root, so a reviewer can follow them without looking
anything up: check out the PR, install, start what the change needs (against temporary data, on a
free port), then what to open or click.
1. `gh pr checkout <number> && npm install` - expected: installs cleanly
2. `npm run dev`, then open `samples/demo.mbox` (or a copy in a temporary folder) - expected: the
   folders, message list and message view show
3. <what to do> - expected: <result>
Edge cases: <...>
Keyboard and accessibility (UI changes): <...>

## Large files
None. <Or: each code file over 300 lines and why it stays whole.>

## Checklist
### Errors
- [ ] A failure shows the user a clear message
- [ ] A failure leaves data consistent (no partial writes)

### UI (if the change has one)
- [ ] Works at narrow widths; no overflowing text
- [ ] Works with the keyboard, with visible focus

### Mbox Viewer
- [ ] `samples/demo.mbox` opens with its folders, message list and message view
- [ ] After a restart, the last archive reopens from the cache without parsing again
- [ ] Attachments still save to disk

## Follow-ups
- <anything deliberately left out>
```

Tick every item: the ones you checked, and the ones that don't apply as
`[x] <item> - N/A: <reason>`, keeping the item's text. An
unticked item means "not done", and a reviewer treats it as missing.
