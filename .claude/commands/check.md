---
description: Run the quality gate - every check the project has, in order - stopping at the first failure.
---

# /check

Run each check in this order. Stop at the first non-zero exit and report it.

1. `npm run typecheck` - on failure print `FAILED: type check` and the errors, then stop.
2. `npm run lint` - on failure print `FAILED: lint` and the violations, then stop.
3. `npx vite build` - on failure print `FAILED: build` and the errors, then stop.

There are no tests yet; print `tests: none yet` after the checks. When a test runner is added, its
command becomes step 4. Don't run `npm run build`: it also packages and signs the app.

If all pass, print `QUALITY GATE: CLEAN` followed by each check's name with a ✓.
