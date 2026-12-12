---
name: plan-feature
description: Plan one feature (F<N>) from its Approved spec in docs/specs/features/ — split it into small tasks F<N>.T<k> and map every acceptance criterion to unit tests or code review. Refuses a spec that is not Approved or still has open questions. Never edits the spec. Use when the user runs /plan-feature F<N> or asks to plan, break down, or build-plan a feature by its ID.
argument-hint: F<N> (e.g. F2)
---

# Plan a feature

Turn one **Approved** feature spec into a buildable plan at `docs/plans/F<N>-<slug>.md`, using [plan-template.md](plan-template.md) in this skill's folder.

Target feature: **$ARGUMENTS**

## 1. Resolve the feature

- Expect an ID like `F2` (accept `f2` or `2`). No argument → list the feature IDs from `docs/specs/features/` and ask which one.
- Spec file: `docs/specs/features/F<N>-<slug>.md`. Not found → say so and stop. Don't guess a close match.
- `<slug>` = the slug in the spec's file name.
- Plan file: `docs/plans/F<N>-<slug>.md`. If it exists, read it and **revise** it: keep its Decisions log and any task IDs that still apply, and only change what the spec's current version changed. Never reuse the ID of a task that is already committed (`git log --format=%s` shows `F<N>.T<k>:` subjects) for different work; add new tasks after the last ID. If you change the substance of an `Approved` plan, set it back to `Draft` and note that in the Decisions log.

## 2. Gate: refuse unless the spec is ready

Read the spec's header line and its **Open questions** section, then check:

1. The header says `_Status: Approved`. If it says `Draft` (or anything else), stop. Tell the user to run `/spec-feature F<N>` and get approval first.
2. **Open questions** has no unchecked item (`- [ ]`). Each open item must be answered in the spec before planning. If any remain, stop and list them. Don't plan around them.
3. Every dependency in the spec's **Dependencies** section that is another F-ID has a plan in `docs/plans/` with `Status: Approved`. If one does not, say which, and ask whether to continue anyway. Don't continue without an answer.

If the gate fails, do not write a plan file. The only output is the reason and the next step.

## 3. Gather context (read, don't skim)

- The whole spec: requirements `F<N>.R*`, acceptance criteria `F<N>.AC*`, data & contract, states & errors, edge cases, test plan.
- `CLAUDE.md` at the repo root: stack, layout, commands, testing and working rules. Follow it. Where it names a library or pattern, use that, and don't add a new one.
- `.claude/project.json`: the unit test command and the named check commands (for example build and lint). A task's **Done when** names a check by writing its command exactly as it appears there.
- Everything under `docs/rules/`. Their rules are binding.
- Plans for features this one depends on (`docs/plans/`), so the new plan reuses their shared pieces (helpers, stores, error shape) and doesn't duplicate them.
- Existing code that the feature will touch, only as far as needed to name real files.

## 4. Decide what the plan must not guess

The plan covers how to build the spec, not what the product does. Product behavior is settled in the spec. If the planning turns up a product question (a limit, copy, behavior, scope), **don't answer it in the plan**. Record it in the plan's Open questions and point the user to `/spec-feature F<N>` to settle it there.

Implementation choices (module layout, helper names, the order of tasks) are yours to make. Make them, and list them under Key decisions.

## 5. Split the work into tasks

- IDs: `F<N>.T1`, `F<N>.T2`, … Each task is one commit whose message starts with its ID.
- Each task is small: one concern, a short list of files, and one check that says it is done.
- Each task row has: **Work**, **Files** (backticked paths to create or change; a path ending in `*` allows anything under that prefix), **Covers** (the AC and R IDs it satisfies), and **Done when** (a concrete check: a named test passes, a command runs, or a review step is done).
- When a task must also pass a named check from `.claude/project.json` (for example the build or lint command), write that command exactly, in backticks, in its **Done when** cell. `/implement-feature` and `/feature-loop` run the checks they find there.
- Order tasks by dependency. Put shared pieces (helpers, stores, error shape) before the code that uses them.
- **Scaffold first if the app does not exist yet.** If the folders `CLAUDE.md` names for the app are missing, the first task (`F<N>.T1`) sets the project up: the package or project manifest with pinned versions, the unit test runner wired so the `commands.test` command in `.claude/project.json` works, the logger, and one passing smoke test. Its Files cell names everything it creates (a folder may end in `*`). Its Done when is that the test command passes.
- **UI follows `docs/rules/ui-standards.md`.** Fill in the plan's **UI** section for every screen in the spec. If the design system it names (component library, tokens, app shell, formatters) is not in the code yet, the first task that needs it sets it up, before any screen is built. Give a screen its own task (or tasks), separate from the back-end work it calls, so it is not squeezed in as an afterthought. Its Files cell names the screen's components and their component tests; its Done when names the tests for the screen's states and validation.
- A task that introduces a database migration, authentication or session code, secrets or environment files, CI or deployment config, or deletes or disables a test is marked **[Person review]** (project-rules.md and CLAUDE.md).

## 6. Map every acceptance criterion

Every `F<N>.AC*` in the spec appears in the **Test mapping** table exactly once, with one of:

- **Unit tests:** the names of the test cases, each carrying the AC ID in its name (for example `F3.AC4 rejects a negative amount`). Tests use fakes for the database, network, clock, logger and other external dependencies, and never read the real clock or a real database (CLAUDE.md, project-rules.md).
- **Code review:** only for criteria that a unit test cannot prove: database ownership checks, database constraints, cascading deletes, and the visual parts of ui-standards.md (layout at each breakpoint, contrast, use of the design system). Say what the reviewer checks. A screen's states, validation messages and main action are proven by component tests, not left to code review.

A criterion that is neither mapped to tests nor to code review is a gap. Fix it before writing the plan. Don't leave it blank.

Don't plan integration or end-to-end tests (project-rules.md). A front-end component test with a headless browser is allowed.

## 7. Write the plan

Fill in [plan-template.md](plan-template.md) and save it as `docs/plans/F<N>-<slug>.md`. Keep the header on line 3 and the `## Tasks` table format exactly as the template has them: `/implement-feature`, `/feature-loop` and `/open-pr` read them. In the header, `Build order: step <n>` is the feature's position in the MVP scope table of `docs/specs/product.md` (its first row is step 1); the helper builds plans in that order. Status is `Draft` until the user approves it. Set `_Status: Approved` (and today's date) only when the user explicitly says yes, in this run or later. Never approve a plan on your own.

Don't edit the spec. Its file stays as it is, including its status. If a planning problem needs a spec change, say so in the plan's Open questions and stop there.

Don't commit. When `/feature-loop` runs this skill, the loop commits the approved plan.

## 8. Finish

Reply with:
- the plan file path,
- the number of tasks,
- the number of acceptance criteria mapped (unit tests and code review counted separately), and any gaps,
- the open questions, and which of them need `/spec-feature F<N>`,
- the approval question: ask whether to approve the plan.
