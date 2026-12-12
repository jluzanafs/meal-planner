## Verdict: OK

## Findings

None.

## Acceptance criteria

Total: 13. Covered by test: 13. Covered by code review: 3 (F1.AC3, F1.AC5, F1.AC12, each also covered by a named unit test). Missing: 0.

Test files are under `app/web/tests/`. Every test name in the diff carries its criterion ID.

- `F1.AC1`: covered by test (`register.test.ts`, `register-form.test.tsx`, `home.test.tsx`).
- `F1.AC2`: covered by test (`auth-rules.test.ts`, `register-form.test.tsx`).
- `F1.AC3`: covered by test (`register.test.ts`, `register-form.test.tsx`), also code review (UNIQUE on `account.email` in `app/web/db/migrations/0001_accounts.sql`; unique-error mapping in `app/web/src/lib/auth/sqlite-store.ts`).
- `F1.AC4`: covered by test (`register-form.test.tsx`).
- `F1.AC5`: covered by test (`login.test.ts`, `auth-rules.test.ts`), also code review (cookie flags in the deployed configuration).
- `F1.AC6`: covered by test (`login.test.ts`, `login-form.test.tsx`, `app-shell.test.tsx`).
- `F1.AC7`: covered by test (`logout.test.ts`, `logout-button.test.tsx`, `login-form.test.tsx`, `app-shell.test.tsx`).
- `F1.AC8`: covered by test (`guard.test.ts`, `auth-rules.test.ts`, `home.test.tsx`, `login-form.test.tsx`).
- `F1.AC9`: covered by test (`home.test.tsx`).
- `F1.AC10`: covered by test (`home.test.tsx`).
- `F1.AC11`: covered by test (`register-form.test.tsx`, `login-form.test.tsx`, `register.test.ts`).
- `F1.AC12`: covered by test (`guard.test.ts`, `home.test.tsx`), also code review (every page after login reads only the signed-in household; household query filters by `id = ?` with the session's household id).
- `F1.AC13`: covered by test (`password.test.ts`, `token.test.ts`, `register.test.ts`, `login.test.ts`, `logger.test.ts`).

## Notes

What this review did and did not do:
- Read-only review. No tests, build, lint, migration or install was run. Those need a person or the workflow's commands before merge.
- No test was removed, skipped, renamed away from its ID or loosened in the diff. No `console`, `print` or debugger statement was added. The secret scan found only fake fixture values in tests.
- `app/web/package-lock.json` (about 9,000 new lines) was checked for presence only, not audited. Native module install for `better-sqlite3` on Windows (plan stop condition) cannot be checked from the diff.
- The plan's logout-failure question is deliberately unbuilt and was not flagged. Note: if the logout Server Action throws, the error reaches `app/web/src/app/(app)/error.tsx`, which shows "Could not load your household. Try again." That wording is misleading after a failed logout. Revisit when the open question is settled.

Person review required (authentication, sessions, migrations, `.gitignore`, Server Actions):
- `.gitignore` entry `app/web/data/` (task F1.T2).
- Migration `app/web/db/migrations/0001_accounts.sql` and runner `app/web/src/lib/db/migrations.ts`, `app/web/scripts/migrate.ts` (F1.T3). Check UNIQUE on `account.email`, the foreign keys, the household name CHECK.
- Session and login code: `app/web/src/lib/auth/login.ts`, `logout.ts`, `session.ts`, `guard.ts`, `password.ts`, `token.ts`, `session-cookie.ts`, `sqlite-store.ts` (F1.T5 to T8).
- Server Actions: `app/web/src/app/register/actions.ts`, `app/web/src/app/login/actions.ts`, `app/web/src/app/(app)/actions.ts`, `app/web/src/app/(app)/session-context.ts` (F1.T10 to T12).
- Cookie flags (httpOnly, secure, sameSite lax, path /, 30 days) are checked by a test of the options object. Confirm the cookie the running app sends, including behind any proxy that ends TLS (AC5).

Checks to do in the running app:
- Home loading and error states render the public shell (`app/web/src/app/(app)/loading.tsx` and `error.tsx` pass `variant="public"`), so no household name or Log out button shows in those states. The spec's Home layout names the household header; the state copy does not. Confirm this is intended. Not counted as a finding.
- Layout at 375px and 1280px for register, log in and home, including the header wrap so Log out stays visible.
- Contrast of muted text and the focus ring; the password show/hide button label and `aria-pressed` state.
- Screen-reader announcement of "Something went wrong. Try again." and field messages.

Other observations:
- Runtime opens the database from `process.cwd()` (`app/web/src/app/(app)/session-context.ts`), while the migration script resolves from the `app/web` folder. They agree under the documented `npm ... --prefix app/web` commands. Check if a relative `DATABASE_PATH` is ever used with another working directory.
- Plan and spec are new on this branch (not edits to approved files on the target branch).
