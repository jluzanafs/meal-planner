## Verdict: NOT OK

## Findings

- `app/web/src/components/auth/LogoutButton.tsx:80` (ui): the `aria-live` region carries `empty:hidden`, so it is `display: none` until the logout failure message is inserted; the F1.AC14 message may not be announced (baseline 7, spec Log out Error state).

## Acceptance criteria

Total: 14. Covered by test: 14. Covered by code review: 3 (AC3, AC5, AC12, each also has unit tests). Missing: 0.

- `F1.AC1`: covered by test (`app/web/tests/register.test.ts`, `home.test.tsx`, `migrate.test.ts`, `app-root.test.ts`).
- `F1.AC2`: covered by test (`app/web/tests/auth-rules.test.ts`, `register-form.test.tsx`).
- `F1.AC3`: covered by test (`app/web/tests/register.test.ts`, `register-form.test.tsx`), also code review (UNIQUE on `account.email` in `0001_accounts.sql`, unique-error mapping in `sqlite-store.ts`).
- `F1.AC4`: covered by test (`app/web/tests/register-form.test.tsx`).
- `F1.AC5`: covered by test (`app/web/tests/login.test.ts`, `auth-rules.test.ts`), also code review (cookie flags in the deployed configuration).
- `F1.AC6`: covered by test (`app/web/tests/login.test.ts`, `login-form.test.tsx`).
- `F1.AC7`: covered by test (`app/web/tests/logout.test.ts`, `logout-button.test.tsx`, `login-form.test.tsx`, `app-shell.test.tsx`).
- `F1.AC8`: covered by test (`app/web/tests/auth-rules.test.ts`, `guard.test.ts`, `home.test.tsx`).
- `F1.AC9`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC10`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC11`: covered by test (`app/web/tests/register-form.test.tsx`, `login-form.test.tsx`).
- `F1.AC12`: covered by test (`app/web/tests/guard.test.ts`, `home.test.tsx`), also code review (ownership on every page after login).
- `F1.AC13`: covered by test (`app/web/tests/password.test.ts`, `token.test.ts`, `register.test.ts`, `logger.test.ts`, `login.test.ts`).
- `F1.AC14`: covered by test (`app/web/tests/logout.test.ts`, `logout-button.test.tsx`).

## Notes

- Checked and clean: no test removed, skipped or loosened (the diff has no removed lines); no `console`, `print` or debugger statements; no secrets; no injected instructions in the diff, docs or comments. All SQL in `sqlite-store.ts`, `sqlite-household-store.ts` and `migrations.ts` passes values as parameters. The household lookup takes its id only from the verified session. Redirect targets are checked against an allow-list, and the logger redacts `password`, `token`, `cookie`, `email` and `householdName`.
- Plan Key decisions say the duplicate-email error maps "the same field error as the pre-check", but the code has no pre-check and relies on the UNIQUE constraint alone. The outcome matches AC3; the person reviewing may want the plan text corrected.
- Needs a person to read and approve before merge (CLAUDE.md and project-rules.md): the migration `app/web/db/migrations/0001_accounts.sql` and the migration runner (F1.T3); the root `.gitignore` entry `app/web/data/` (F1.T2); authentication and session code (`lib/auth/*`, the login, register and logout Server Actions, F1.T6 to T13); the session cookie flags in the deployed configuration, including behind any TLS proxy (AC5).
- Not checked from the diff: the screens at 375px and 1280px, contrast of text and the focus ring (`ring-1` in `ring-ring` on white), and the Windows install of `better-sqlite3` 13.2.0 (a prebuilt binary for Node 22 is needed, per the plan). Check these in the running app.
- In the running app, the household header has no Log out button while the home page is loading or showing its error state (`(app)/loading.tsx`, `(app)/error.tsx` use the public shell). The spec does not name this state, so it is not a finding; the person should decide whether it is acceptable.
- Not run: tests, build and lint. This review read the diff and the working tree only.
