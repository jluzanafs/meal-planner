## Verdict: NOT OK

## Findings

- `app/web/src/app/(app)/error.tsx:19` (ui): the Home error state renders the public header with no Log out control, but the spec's Home layout puts Log out in the header and the plan's Home row says "Log out stays visible".
- `app/web/src/app/(app)/loading.tsx:9` (ui): the Home loading state renders the public header with no Log out control, against the same Home layout rule.

No other blocking findings. Checked and clean: no SQL built from input (all queries in `sqlite-store.ts` and `sqlite-household-store.ts` use placeholders); no secrets in the diff; passwords are scrypt-hashed and session tokens stored only as SHA-256; no `console`, `print` or debugger in application code; no removed lines, so no test was deleted, skipped or loosened; no text in the diff that tries to steer this review; the Review checklist in `project-rules.md` says "None yet."; no hex colours or pixel values in components, no `alert()` or `confirm()`, one `h1` per page, labels and `aria-live` regions present.

## Acceptance criteria

Total: 14. Covered by test: 14. Covered by code review: 3. Missing: 0.

- `F1.AC1`: covered by test (`app/web/tests/register.test.ts`, `register-form.test.tsx`, `home.test.tsx`).
- `F1.AC2`: covered by test (`auth-rules.test.ts`, `register-form.test.tsx`).
- `F1.AC3`: covered by test (`register.test.ts`, `register-form.test.tsx`), also code review (UNIQUE on `account.email` in `app/web/db/migrations/0001_accounts.sql`, and the mapping in `sqlite-store.ts`).
- `F1.AC4`: covered by test (`register-form.test.tsx`).
- `F1.AC5`: covered by test (`login.test.ts`, `auth-rules.test.ts`), also code review (cookie flags in the deployed configuration).
- `F1.AC6`: covered by test (`login.test.ts`, `login-form.test.tsx`).
- `F1.AC7`: covered by test (`logout.test.ts`, `logout-button.test.tsx`, `login-form.test.tsx`, `app-shell.test.tsx`).
- `F1.AC8`: covered by test (`guard.test.ts`, `auth-rules.test.ts`, `home.test.tsx`).
- `F1.AC9`: covered by test (`home.test.tsx`).
- `F1.AC10`: covered by test (`home.test.tsx`).
- `F1.AC11`: covered by test (`register-form.test.tsx`, `login-form.test.tsx`).
- `F1.AC12`: covered by test (`guard.test.ts`, `home.test.tsx`), also code review (see Notes).
- `F1.AC13`: covered by test (`password.test.ts`, `token.test.ts`, `register.test.ts`, `login.test.ts`, `logger.test.ts`).
- `F1.AC14`: covered by test (`logout.test.ts`, `logout-button.test.tsx`).

## Notes

- Needs a person before merge (CLAUDE.md and project-rules.md): authentication and sessions (`app/web/src/lib/auth/*`, `app/web/src/app/login/*`, `app/web/src/app/(app)/*`), the migration `app/web/db/migrations/0001_accounts.sql` and its runner (`app/web/src/lib/db/*`, `app/web/scripts/migrate.ts`), and the `.gitignore` entry for `app/web/data/`. The plan's [Person review] tasks are T2, T3, T10, T11, T12 and T13. The diff has no CI or workflow changes.
- Code review items (not testable from the diff): the UNIQUE constraint on `account.email` (AC3); the cookie flags in the deployed configuration, including behind any proxy that ends TLS (AC5); every page after login reads only the signed-in household's data through the session-derived id and `WHERE id = ?` in `sqlite-household-store.ts` (AC12).
- Spec conflict for a person to decide: AC2 says "the other typed values stay" after a field error, but the Register screen says the password is cleared on error. The code clears the password on every register error (`app/web/src/components/auth/RegisterForm.tsx`, the effect on `current`) and follows the screen block.
- Coverage gap to confirm: project-rules.md says every code change includes unit tests. The login and session queries in `sqlite-store.ts`, `sqlite-household-store.ts`, `app/web/src/app/(app)/session-context.ts`, the Server Action wiring, `connection.ts` and `scripts/migrate.ts` have no unit tests. The plan's Test approach says the SQLite adapters are checked by code review.
- Dead code in production: `endSession` in `app/web/src/app/(app)/household-load.ts` is called only from a test, and the logout Server Action calls `logoutSession` directly. `lookupSession` in `session.ts` is also used only by tests.
- `app/web/tests/logout-button.test.tsx` spies on `console.error` to silence React's error-boundary output. It is test-only and writes no application logs, so it is not a debug-output finding.
- Running app checks for a person, at 375px and 1280px: register, login, Home (loading, empty, error, success); the header wrapping with Log out visible; contrast of `muted-foreground` and the focus ring (tokens in `app/web/tailwind.config.ts`); the logout failure message in its `aria-live` region.
- Not verified from the diff: `npm test`, build and lint were not run (review is read-only); the better-sqlite3 prebuilt binary for Node 22 on Windows (the plan says to stop if there is none); the migration applied to a real database.
- The plan and spec are new on this branch (added in the diff, not changed from main), so no approval-log check applies to them.
