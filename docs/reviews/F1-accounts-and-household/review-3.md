## Verdict: NOT OK

## Findings

- `app/web/src/lib/db/app-root.ts:15` (bugs): `APP_WEB_ROOT` is derived from `import.meta.url` and three `..` steps. In the built or dev server bundle, `import.meta.url` names the bundle file under `app/web/.next/`, so the root resolves to `app/web/.next` and the default database becomes `app/web/.next/data/app.sqlite`, while `scripts/migrate.ts` migrates `app/web/data/app.sqlite`. Unless `DATABASE_PATH` is set, the running app then finds no tables. The test in `app/web/tests/app-root.test.ts` checks only a source-tree path, so it cannot catch this. Not confirmed by running the build, which this review cannot do; a person should run `npm run build --prefix app/web`, start the server, and confirm which file it opens.

If there are no other findings, the list above is the full set. The blocking checks for secrets, injection, access, debug output, skipped or deleted tests, UI standards and project checklist found nothing else.

## Acceptance criteria

Total: 14. Covered by test: 14. Covered by code review: 3 (F1.AC3, F1.AC5, F1.AC12, each also has unit tests). Missing: 0.

- `F1.AC1`: covered by test (`app/web/tests/register.test.ts`, `app/web/tests/home.test.tsx`, `app/web/tests/migrate.test.ts`).
- `F1.AC2`: covered by test (`app/web/tests/auth-rules.test.ts`, `app/web/tests/register-form.test.tsx`).
- `F1.AC3`: covered by test (`app/web/tests/register.test.ts`), also code review (UNIQUE on `account.email` in `app/web/db/migrations/0001_accounts.sql`; mapping in `app/web/src/lib/auth/sqlite-store.ts`).
- `F1.AC4`: covered by test (`app/web/tests/register-form.test.tsx`).
- `F1.AC5`: covered by test (`app/web/tests/login.test.ts`), also code review (cookie flags behind any TLS-terminating proxy).
- `F1.AC6`: covered by test (`app/web/tests/login.test.ts`, `app/web/tests/login-form.test.tsx`).
- `F1.AC7`: covered by test (`app/web/tests/logout.test.ts`, `app/web/tests/logout-button.test.tsx`, `app/web/tests/login-form.test.tsx`, `app/web/tests/app-shell.test.tsx`).
- `F1.AC8`: covered by test (`app/web/tests/guard.test.ts`, `app/web/tests/home.test.tsx`, `app/web/tests/auth-rules.test.ts`).
- `F1.AC9`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC10`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC11`: covered by test (`app/web/tests/register-form.test.tsx`, `app/web/tests/login-form.test.tsx`).
- `F1.AC12`: covered by test (`app/web/tests/guard.test.ts`, `app/web/tests/home.test.tsx`), also code review (every household query filters by the session's household id).
- `F1.AC13`: covered by test (`app/web/tests/password.test.ts`, `app/web/tests/token.test.ts`, `app/web/tests/register.test.ts`, `app/web/tests/logger.test.ts`, `app/web/tests/login.test.ts`).
- `F1.AC14`: covered by test (`app/web/tests/logout.test.ts`, `app/web/tests/logout-button.test.tsx`).

## Notes

- Changes that need a person's review, all in this branch: the migration `app/web/db/migrations/0001_accounts.sql` (UNIQUE on `account.email`, foreign keys, the household name CHECK); the authentication and session code under `app/web/src/lib/auth/` and `app/web/src/app/login`, `app/web/src/app/register`, `app/web/src/app/(app)`; the root `.gitignore` entry for `app/web/data/`; the migration runner under `app/web/src/lib/db/` and `app/web/scripts/migrate.ts`. No CI or workflow config is in the diff.
- No test was removed, renamed, skipped or loosened. The diff has no removed lines in any test file, and the plan and spec are new files on this branch, not edits to files already on main.
- Session cookie flags (`httpOnly`, `secure`, `sameSite=lax`, 30-day max age) are set in `app/web/src/lib/auth/session-cookie.ts`. The person should confirm them in the deployed configuration, including behind any proxy that ends TLS (AC5).
- Not in the diff and not in the spec: there is no rate limit or lockout on login. A person may want to decide whether that belongs in F1.
- Not checkable from the diff: layout at 375px and 1280px, no horizontal scroll, contrast of text and the focus ring, and the behaviour of the header on a phone. The screens to look at in the running app are `/register`, `/login`, `/`, the loading skeleton, and the error page with Retry.
- The UI review against `docs/rules/ui-standards.md` and the spec's screen blocks found the form labels, required markers, aria-live regions, field-level errors, pending states, the show/hide button with `aria-pressed`, and the app shell variants as specified. It found no missed baseline item.
- The bundled-server database path (the finding above) could not be checked by running the app; the rest of the review rests on reading the diff.
