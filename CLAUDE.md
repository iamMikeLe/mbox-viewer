# Mbox Viewer

An Electron desktop app for browsing `.mbox` email archives, such as a Gmail Takeout export, with
folders from Gmail labels, search and filters. Electron, React 19, TypeScript, Vite, Mantine,
mailparser, electron-builder.

## Commands

- `npm install` - install dependencies
- `npm run dev` - run the app locally
- `npm run typecheck` - type check (renderer, main process and Vite config)
- `npm run lint` - ESLint
- `npx vite build` - build the renderer and main process without packaging
- `npm run typecheck && npm run lint && npx vite build` - all of the above in order; must pass before
  a PR (the `/check` command runs it)

There are no tests yet. Once a test runner is added, its command joins the list above.
`npm run build` also packages and signs the app with `electron-builder`; don't use it as a check.

## Structure

```text
electron/            main process
  main.ts            window setup
  preload.ts         the contextBridge API exposed to the renderer as window.electronAPI
  ipc/handlers.ts    IPC handlers: the API between main process and UI
  services/          mbox scanning (mboxFormat), parsing and querying (MboxService), on-disk index cache (MboxCache)
  types/ipc.ts       the IPC contract, single source of truth
src/                 React + Mantine renderer
  components/        folder list, filter bar, message list, message view
  types/electron.d.ts  renderer-side mirror of electron/types/ipc.ts
samples/demo.mbox    a small made-up mailbox for trying the app
build/, scripts/     app icon and the script that renders it
docs/                README screenshots
```

## Conventions

- Spell names out (`navigation`, not `nav`); common terms like `id`, `url` and short-lived locals are fine.
- No `utils` / `helpers` dumping grounds. A helper with one caller lives in the file that uses it.
- Use the type system the language offers; don't silence the type checker or linter without a
  one-line reason.
- Parsing and file access stay in the main process; the UI only receives the data it shows.
  `src/` reaches the main process only through `window.electronAPI`.
- HTML emails render in a sandboxed iframe with scripts disabled. Keep `nodeIntegration: false` and
  `contextIsolation: true`.
- `electron/types/ipc.ts` is the IPC contract. Mirror any change in `src/types/electron.d.ts`. A new
  channel touches the handler, `preload.ts` and both type files; build it in that order, before the UI
  that uses it.
- Message bodies are read from the file only when opened; the index holds summaries.
- Examples to match: a main-process service in `electron/services/mboxFormat.ts`, an IPC handler in
  `electron/ipc/handlers.ts`, a component in `src/components/FilterBar.tsx`.
- Named exports only (config files excepted).
- Strict TypeScript: no `any`, no `as` casts except `as const` (partial mocks in tests excepted), no
  `@ts-ignore` / `@ts-expect-error` without a one-line reason.
- Components stay presentational where the project separates them; data from the main process is
  loaded in `App.tsx` or a hook, not inside presentational components.
- `useMemo` / `useCallback` only for measurably expensive work or memoized children.
- Styling uses Mantine components and their props; there are no CSS files. The app uses Mantine's dark
  color scheme.

## Branches and commits

- Never commit or push to `master`. All work goes through PRs against `develop`.
- Branch, commit and PR title formats: `.claude/templates/git/`.
- Never force-push, never skip hooks, never amend a pushed commit.

## Workflow

- One task, one branch in its own worktree, one PR.
- Read the closest existing example of what you're adding before writing it, and match its shape.
- Ask about blocking questions instead of guessing. Only an explicit approval starts the work.
- Merging is always mine. Nothing is ever pushed to `master` or `develop` directly.
- Report real results. Never say a check passed unless you ran it and saw it pass.
- Running the app: open `samples/demo.mbox` or a copy in a temporary folder, never a real archive, and
  stop every process you started before you report. Never stop a process you didn't start.
- Single tasks run through `/work-on`: structural changes get a plan from the `architect` agent;
  the `implementer` builds; the `task-reviewer` reviews with `review-rules`, at most 3 rounds.
  Commit, push and PR only after my reply at each checkpoint.
- Sprints run through `/backlog`, `/plan-waves` and `/deliver`: one `wave-implementer` per issue,
  reviewed by the `wave-reviewer` with `review-rules`, at most 2 rounds. Wave-implementers commit, push
  their own task branch and open draft PRs without asking; comments on issues and PRs follow
  `/deliver`.

## Tests

- Tests sit next to the file they test, following the project's naming (`foo.ts` -> `foo.test.ts`).
- New logic gets a test for the main path and at least one edge or failure case.
- Test behaviour through the public interface, not implementation details.
- Layers:
  - unit: pure logic only (label handling, message boundary scanning);
  - integration: main-process services used through their exported functions, against temporary
    `.mbox` and cache files created by the test, never `samples/` in place or a real archive;
  - renderer: components through Testing Library by roles, labels and text, with
    `window.electronAPI` mocked at the boundary;
  - end-to-end: none yet; a small smoke suite would be its own task, not part of every PR.
- jsdom doesn't apply CSS, so purely visual states (hover, focus styling, layout) are checked by eye
  in the running app, not asserted in unit tests.
- Per feature: one test for the main success case and one for failure or an edge case. No snapshots,
  no tests of internal calls, no coverage targets.
- Never weaken, skip or delete a test to make it pass.

## Size

- The smallest change that fully solves the issue. No refactors outside it; list them as follow-ups.
- Aim for files around 100-150 lines.
- No code file (source, tests and styles alike) over 300 lines. Split it by responsibility. If
  there's a good reason to keep it whole (a list, a generated table), put a `large-file: <reason>`
  comment on its first line, in the file's comment syntax, and repeat the reason in the PR.
  A hook blocks commits and PRs that break this.

## Writing

- Docs, comments and PR text are short, plain and written for the team working on this product.
- Write about the product, not about how the work was organised.
