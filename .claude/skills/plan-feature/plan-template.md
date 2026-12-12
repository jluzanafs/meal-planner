# F<N> Plan: <Feature name>

_Status: Draft · Last updated: <YYYY-MM-DD> · Spec: [F<N>-<slug>.md](../specs/features/F<N>-<slug>.md) (Approved <YYYY-MM-DD>) · Depends on: <F-IDs or "none"> · Build order: step <number>_

## Stack and layout
Follow `CLAUDE.md`. Name only the parts this feature uses. Don't restate the whole stack.

- Entry points / use cases / stores / pages touched: <paths>
- Commands: test `<unit test command>`; migration `<command>` (if any)

## Approach
How the feature is built, in a short paragraph or a few bullets. Name the shared pieces it reuses from earlier plans (for example an auth guard, an ownership lookup, the error shape), and say which of them it adds.

## Key decisions
Implementation choices made here, one line each. Product behavior is not decided here; it belongs in the spec.
- **<Decision>.** <Choice and reason.>

## Data and contract
Copy the spec's **Data & contract** section into implementable form: tables and columns, endpoints with request and response shapes, error codes. Write "None" if there are none.

## UI
How each screen in the spec is built to `docs/rules/ui-standards.md`. Write "None" if the feature has no UI.

| Screen | Route / file | Design-system components used | States (loading, empty, error, success) | Phone layout |
|---|---|---|---|---|
| <Screen name> | `<path>` | <for example AppShell, PageHeader, DataTable, Dialog, Form, Toast> | <how each is shown> | <what changes at the phone breakpoint> |

- New shared components or tokens this feature adds (and where): <list, or "none">.

## Tasks
Each task is one commit with the message starting `F<N>.T<k>`. Each commit includes its unit tests, and each test name carries its AC ID. Keep this table's columns and the bold task IDs as they are: the build skills read them.

| Task | Work | Files | Covers | Done when |
|---|---|---|---|---|
| **F<N>.T1** | <one concern> | `<path to create or change>`, `<another path>` | <F<N>.R1, F<N>.AC1> | <a named test passes, or a command runs, or a review step is done> |
| **F<N>.T2** | … | … | … | … |

- **Files:** every path in backticks. A path ending in `*` (for example `` `db/migrations/*` ``) allows any path that starts with the text before the `*`. Notes in parentheses are ignored.
- **Done when:** to require a named check, write its command exactly as in `.claude/project.json`, in backticks (for example `` `npm run build` `` passes).
- **UI tasks:** a task that builds a screen names its UI files and its component test files, and its Done when names the component tests for the screen's states and validation (and the build or lint command if the project has one).
- Mark a task that needs a person to review before merge with **[Person review]** in its Task cell: database migrations, authentication or session code, secrets or environment files, CI or deployment config, and deleting or disabling tests.

## Test mapping
Every acceptance criterion in the spec appears once. A criterion with no tests and no code review entry is a gap, and must be fixed before approval.

| AC | Proof | Test names or review check |
|---|---|---|
| **F<N>.AC1** | Unit tests | `F<N>.AC1 <short name of the behavior>` |
| **F<N>.AC2** | Code review | <what the reviewer checks: e.g. the ownership filter is in the query> |
| **F<N>.AC3** | Unit tests + code review | `F<N>.AC3 shows the empty state with an Add button`; review: layout at phone and desktop width matches ui-standards.md |

## Test approach
- Unit tests only (project-rules.md). Fakes for the database, network, clock and logger; no real clock, network or database.
- Test runner and command: <from CLAUDE.md>
- Headless-browser component tests: <which screens, and which states and validations each covers, or "none">

## Review and security notes
Points the reviewer must check by hand: ownership, parameterised queries, hashing, redaction in logs, any domain rule from project-rules.md (for example money handling or time zones), and for UI the parts of ui-standards.md a test cannot prove (layout at each breakpoint, contrast, use of the design system). Remove the ones that don't apply.

## Open questions
- [ ] … (anything still unclear. Product questions go to `/spec-feature F<N>`; never answer them here.)

## Decisions log
- <YYYY-MM-DD>: <question> → <answer>
