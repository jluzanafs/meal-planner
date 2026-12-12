# CLAUDE.md

Project guidance for Claude Code. The rules for everyone are in `docs/rules/project-rules.md`. Read it first.

The app does not exist until the first feature's first task scaffolds it.

## Stack (chosen 2026-12-13, pending product approval)
- Language and runtime: Node.js 22 LTS, TypeScript, ES modules
- Framework: Next.js (App Router)
- Back-end layout: route handlers in `app/web/src/app/` call plain use-case and rule functions in `app/web/src/lib/`
- Database: SQLite through better-sqlite3, one file at `app/web/data/`. Schema and migrations live in `app/web/db/migrations/`.
- Authentication and sessions: email and password. Passwords are hashed with a salted, slow hash function. Sessions are server-side and stored in the database; the session cookie is httpOnly and secure.
- Logging: `app/web/src/lib/logger.ts` (pino). Never use `console`. Passwords, session tokens and personal data are redacted there.
- Front end: Tailwind CSS with shadcn/ui, lucide-react icons. UI follows `docs/rules/ui-standards.md`; its design system section names the component library, tokens and app shell.

## Layout
- `app/web/src/app/` routes and pages. `app/web/src/components/` UI and the app shell. `app/web/src/lib/` rules (scaling, units, shopping list), formatters and the logger. `app/web/db/migrations/` schema changes. `app/web/tests/` unit tests.
- `app/web/data/` the SQLite file, never committed.
- `docs/specs/` what each feature does. `docs/plans/` how it is built.

## Commands
Run from the repository root. The same commands are in `.claude/project.json`, which the skills and CI read. Keep the two in step.
- Install: `npm install --prefix app/web`
- Unit tests: `npm test --prefix app/web`
- Build: `npm run build --prefix app/web`
- Lint: `npm run lint --prefix app/web`
- Dev server: `npm run dev --prefix app/web`
- Database migration (review before merge): `npm run db:migrate --prefix app/web`

## Before writing code
- Read the Next.js guide for the installed version before writing routes, pages or server actions. Its APIs change between major versions.

## Testing
- Unit tests only. No integration or end-to-end tests (project-rules.md). Component tests may use a headless browser.
- Use fakes for the database, the session store, the clock, the logger and the network. Tests must not read the real clock or a real database.
- Name each test with its acceptance criterion ID, for example `F5.AC3`.

## Working rules for this stack
- Database queries pass values as parameters only. Every query on household data filters by the signed-in user's household; a query without that filter is a bug.
- Passwords are stored only as salted hashes, never in plain text, logs or test output.
- Calculations (scaling, unit conversion, the shopping list) live in plain functions in `app/web/src/lib/` with unit tests that use the worked examples in `docs/specs/product.md`.
- These changes need a person to review before merge: authentication and sessions (F1), database migrations, CI and workflow config, and the `.gitignore` entry for `app/web/data/`.
