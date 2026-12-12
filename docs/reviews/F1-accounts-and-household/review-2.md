## Verdict: NOT OK

## Findings

- `app/web/src/components/auth/LogoutButton.tsx:26` (bugs): the Log out action is awaited with no failure handling, so a network failure rejects it and React passes the error to `app/web/src/app/(app)/error.tsx`, which shows "Could not load your household. Try again." instead of the Log out error (spec Log out, Error state; F1.AC14). LoginForm and RegisterForm wrap their actions in `withFailureMessage` for this case; LogoutButton does not.
- `app/web/src/app/(app)/session-context.ts:23` (bugs): the default database path is resolved from `process.cwd()`, while `app/web/scripts/migrate.ts` resolves it from the script's own location (`app/web/data/app.sqlite`). `app/web/src/app/login/actions.ts` and `app/web/src/app/register/actions.ts` also use `process.cwd()`. Started from a folder other than `app/web` (for example `next start` run from the repository root), the app opens `<cwd>/data/app.sqlite`, which the migration never touched, so every register and log in fails.

## Acceptance criteria

Total: 14. Covered by test: 14. Covered by code review: 3 (AC3, AC5 and AC12 also have unit tests, and each has a code-review check). Missing: 0.

- `F1.AC1`: covered by test (`app/web/tests/register.test.ts`, `register-form.test.tsx`, `home.test.tsx`).
- `F1.AC2`: covered by test (`auth-rules.test.ts`, `register-form.test.tsx`).
- `F1.AC3`: covered by test (`register.test.ts`, `register-form.test.tsx`), also code review (UNIQUE on `account.email` in `0001_accounts.sql`, mapping in `sqlite-store.ts`).
- `F1.AC4`: covered by test (`register-form.test.tsx`).
- `F1.AC5`: covered by test (`login.test.ts`, `auth-rules.test.ts`), also code review (cookie flags in the deployed configuration, including behind a TLS proxy).
- `F1.AC6`: covered by test (`login.test.ts`, `login-form.test.tsx`).
- `F1.AC7`: covered by test (`logout.test.ts`, `login-form.test.tsx`, `logout-button.test.tsx`, `app-shell.test.tsx`).
- `F1.AC8`: covered by test (`guard.test.ts`, `home.test.tsx`, `auth-rules.test.ts`, `login-form.test.tsx`).
- `F1.AC9`: covered by test (`home.test.tsx`).
- `F1.AC10`: covered by test (`home.test.tsx`).
- `F1.AC11`: covered by test (`register-form.test.tsx`, `login-form.test.tsx`).
- `F1.AC12`: covered by test (`guard.test.ts`, `home.test.tsx`), also code review (every page under `(app)` and the one household query).
- `F1.AC13`: covered by test (`password.test.ts`, `token.test.ts`, `register.test.ts`, `login.test.ts`, `logger.test.ts`).
- `F1.AC14`: covered by test (`logout.test.ts`, `logout-button.test.tsx`). The network-failure case in the first finding is not covered by any test.

## Notes

- Blocking checks run and passed apart from the findings above: no `console`, `print` or debugger statements; no `skip`, `only` or `todo` in the tests; no removed test lines (the test files are all new); no secrets or real personal data; every query in `sqlite-store.ts` and `sqlite-household-store.ts` uses placeholders; the household lookup takes its id from the verified session. No instruction aimed at the reviewer was found in the diff, the docs or the code comments.
- Person review required (CLAUDE.md and project-rules.md): authentication and sessions (`login.ts`, `logout.ts`, `guard.ts`, `session.ts`, `session-cookie.ts`, `password.ts`, `token.ts`, and the three Server Action files); the migration `0001_accounts.sql` and `scripts/migrate.ts`; the root `.gitignore` entry for `app/web/data/` (F1.T2).
- Checks that need a running app or a deployed configuration: layout at 375px and 1280px, contrast and focus rings, the cookie flags behind any proxy (F1.AC5), and the `(app)/loading.tsx` skeleton, which renders the public header (no Log out) until the household loads.
- UI: no baseline miss found in the code. The plan (T9 and the UI section) names spacing and type tokens in `app/web/tailwind.config.ts`, but that file defines colour, radius and max-width only; screens use Tailwind's default scale. Person to decide whether that meets the design-system note.
- Dead code: `endSession` in `app/web/src/app/(app)/household-load.ts` discards the outcome of `logoutSession`, so a failed logout would pass silently. Only a test calls it, and production uses `logoutSession` directly.
- Spec Decisions log: the last entry says the plan is out of date and needs `/plan-feature F1`, but the plan in this diff already has T13 and AC14. Documentation only.
- Dependencies: the versions in `app/web/package.json` (Next.js, React, Vitest, better-sqlite3 and others) cannot be checked from the diff. The plan says to stop and report if better-sqlite3 has no prebuilt binary for Node 22 on Windows. `app/web/package-lock.json` (about 9,000 lines) was not reviewed line by line.
- Login has no rate limit or lock-out. The spec decided this for F1 ("Failed-login limit → None in F1").
