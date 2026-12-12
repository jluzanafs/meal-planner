## Verdict: OK

## Findings

None.

## Acceptance criteria

Total: 14. Covered by test: 14. Covered by code review: 3 (F1.AC3, F1.AC5 and F1.AC12 also have code review; each has unit tests as well). Missing: 0.

- `F1.AC1`: covered by test (`app/web/tests/register.test.ts`, `app/web/tests/register-form.test.tsx`, `app/web/tests/home.test.tsx`).
- `F1.AC2`: covered by test (`app/web/tests/auth-rules.test.ts`, `app/web/tests/register-form.test.tsx`).
- `F1.AC3`: covered by test (`app/web/tests/register.test.ts`, `app/web/tests/register-form.test.tsx`), also code review (UNIQUE on `account.email` in `app/web/db/migrations/0001_accounts.sql`; unique-error mapping in `app/web/src/lib/auth/sqlite-store.ts`).
- `F1.AC4`: covered by test (`app/web/tests/register-form.test.tsx`).
- `F1.AC5`: covered by test (`app/web/tests/login.test.ts`, `app/web/tests/auth-rules.test.ts`), also code review (cookie flags behind a TLS proxy).
- `F1.AC6`: covered by test (`app/web/tests/login.test.ts`, `app/web/tests/login-form.test.tsx`).
- `F1.AC7`: covered by test (`app/web/tests/logout.test.ts`, `app/web/tests/logout-button.test.tsx`, `app/web/tests/login-form.test.tsx`, `app/web/tests/home.test.tsx`, `app/web/tests/app-shell.test.tsx`).
- `F1.AC8`: covered by test (`app/web/tests/guard.test.ts`, `app/web/tests/auth-rules.test.ts`, `app/web/tests/login-form.test.tsx`, `app/web/tests/home.test.tsx`).
- `F1.AC9`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC10`: covered by test (`app/web/tests/home.test.tsx`).
- `F1.AC11`: covered by test (`app/web/tests/register-form.test.tsx`, `app/web/tests/login-form.test.tsx`).
- `F1.AC12`: covered by test (`app/web/tests/guard.test.ts`, `app/web/tests/home.test.tsx`), also code review (`app/web/src/app/(app)/(household)/layout.tsx`, `app/web/src/lib/household/household-store.ts`, `app/web/src/lib/household/sqlite-household-store.ts`).
- `F1.AC13`: covered by test (`app/web/tests/password.test.ts`, `app/web/tests/token.test.ts`, `app/web/tests/register.test.ts`, `app/web/tests/login.test.ts`, `app/web/tests/logger.test.ts`).
- `F1.AC14`: covered by test (`app/web/tests/logout.test.ts`, `app/web/tests/logout-button.test.tsx`).

## Notes

Blocking checks run on every added line: bugs, secrets, injection, access (ownership by session household id), debug output, skipped or deleted tests (none; every file is new), UI standards, the project checklist ("None yet."), domain rules R5 and the ownership rule. None produced a finding. The diff contains no secret values. Test fixtures are fake.

For the person reviewing (these areas always need a person):

- Authentication and sessions: `app/web/src/lib/auth/login.ts`, `logout.ts`, `session.ts`, `guard.ts`, `session-cookie.ts`, `password.ts`, `token.ts`, `app/web/src/app/login/actions.ts`, `app/web/src/app/register/actions.ts`, `app/web/src/app/(app)/actions.ts`, `app/web/src/app/(app)/household-load.ts`, `app/web/src/app/(app)/session-context.ts`. The cookie is always set with `secure: true`, `httpOnly`, `sameSite: lax`, 30-day max age. Check the flags in the deployed configuration, including behind any proxy that ends TLS (AC5). Plain HTTP development only accepts a secure cookie on localhost. Login has no rate limit or lock-out; the spec records that as a decision.
- Database migration: `app/web/db/migrations/0001_accounts.sql` (UNIQUE on `account.email`, lower-case CHECK, household name length CHECK, foreign keys), the runner in `app/web/src/lib/db/migrations.ts`, and `app/web/scripts/migrate.ts`. Run `npm run db:migrate --prefix app/web` and review the result before merge.
- `.gitignore`: the root file gains `app/web/data/`, and `app/web/.gitignore` has the Next.js defaults. Confirm with `git check-ignore app/web/data/app.sqlite`.
- No CI or workflow config is in the diff. The plan and the spec are new files on this branch, not edits to files already on main.
- AC12 (ownership on every page after login): read by hand. The `(household)` layout and page take the household id only from the guarded session lookup, and `findHouseholdById` filters by that id. No entry point reads a household id from the URL or the form.
- Layout and contrast, which the diff cannot show: check the header, the auth cards and the home page at 375px and 1280px (no horizontal scroll, the Log out control stays visible). Check contrast of the muted and destructive text and the focus ring. Motion uses `motion-safe` and `motion-reduce` classes.
- Plan vs code, not a finding: the plan lists spacing and type tokens in `app/web/tailwind.config.ts`. That file defines colour, radius and max-width only. Components use Tailwind's default spacing and type scale and no hard-coded values.
- Test labels: the four tests in `app/web/tests/app-root.test.ts` are named `F1.AC1`, but they check database path resolution, which no criterion names. The AC1 redirect test is in `register-form.test.tsx`, not `register.test.ts` as the plan says. Both still carry the ID, so coverage holds.
- `app/web/tests/logger.test.ts` uses a token-shaped string (`tok_9f2c...`) as a redaction fixture. Confirm it is not a live credential.
- `app/web/tests/logout-button.test.tsx` spies on `console.error` to silence React output. This is test-only and not debug output in the app.
- Test-only helpers: `endSession` (`household-load.ts`) and `lookupSession` (`session.ts`) are used by tests only; the expiry rule also exists in `guard.ts`. Maintainability only.
- Each of `session-context.ts`, `login/actions.ts` and `register/actions.ts` opens its own SQLite connection per process. Works, but duplicated.
- Dependencies: `better-sqlite3` is pinned at 13.2.0 while `@types/better-sqlite3` is 9.6.0. A typings mismatch could break typecheck or build. I could not check it from the diff. The 594 `resolved` URLs in `app/web/package-lock.json` all point to `registry.npmjs.org`.
- Not run: this review is read-only, so tests, build and lint were not run. Earlier reviews and the fix log were not read.
