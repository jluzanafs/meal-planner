# Skills and agents base

A reusable Claude Code setup for building any app feature by feature: pick the app, spec, plan, build with a developer agent, review and fix locally, open a pull request, and get an AI review in CI. It is the workflow from the Trip Expense Tracker with the app code and all stack-specific details taken out.

Copy this folder into a new repository, run `/app-picker`, and the skills work for any stack.

## The workflow

```text
/app-picker  (Opus, medium)       5 fresh app ideas or your own → settles features, rules and stack with you
        │                         writes docs/specs/product.md (F1..Fn in build order), CLAUDE.md,
        │                         .claude/project.json and the domain rules; you approve product.md
        ▼
/feature-loop [F<N>] [base]       one feature, from product.md to a pull request:
        │   1. branch             creates F<N>-<slug> from the base branch
        │   2. spec               runs /spec-feature: asks you the unknowns, you approve → commit "F<N>: Add spec"
        │   3. plan               runs /plan-feature: tasks F<N>.T1..Tk, ACs mapped, you approve → commit "F<N>: Add plan"
        │   4. build              developer agent per task → tests rerun → commit "F<N>.T<k>: ..."
        │                         (3 agent runs per task, 5 tasks per run: "limits" in project.json)
        │   5. review             reviewer agent runs the review-pr checklist on the branch diff
        │   6. fix                NOT OK → bug-fixer agent (Sonnet, medium) → tests rerun → commit → review again
        │                         (at most 2 fix rounds; findings it can't settle → you choose: stop, or
        │                         open the PR with them listed)
        │   7. PR                 commits the review, runs /open-pr
        ▼
CI: .github/workflows/pr-checks.yml
        tests job                 runs lint, unit tests and build from .claude/project.json on every push
        review job                runs /review-pr on the PR, posts review.md, fails unless "Verdict: OK";
        │                         reviews again on each push while the last verdict is NOT OK
        │                         (/fix-review <PR number> fixes a CI review's findings by hand)
        ▼
a person reviews and merges, then /clear and /feature-loop for the next feature
```

Lost track? `/progress` checks the setup, shows every feature's phase and pending tasks, and names the one command to run next. It changes nothing.

The skills also work one step at a time: `/spec-feature F<N>`, `/plan-feature F<N>`, `/implement-feature` (one task, commits only after your yes), `/open-pr`, `/review-pr` and `/fix-review`.

Every task is one commit whose subject starts with its ID (`F3.T2: ...`). Progress lives in git history and in the files' status lines, so `/feature-loop` resumes where it stopped: run `/clear`, then `/feature-loop` again. Merge pull requests with a merge commit, a rebase, or a squash that keeps the commit list in its message (GitHub's default squash message does): the helper finds the task IDs in either place. A squash whose message is only the PR title loses them, and the feature looks unbuilt.

## What's in this repository

| Path | What it holds |
|---|---|
| `CLAUDE.md` | **Template.** Your stack, layout, commands and working rules (filled in by `/app-picker`) |
| `.claude/project.json` | Project name, base branch, install/test/build/lint commands, test folders, limits, commit trailer (filled in by `/app-picker`). Read by the skills, the helper script, the agents and CI |
| `.claude/settings.json` | Permissions (read-only and safe git and gh allowed, history-rewriting git denied, `.env` unreadable) and the hooks |
| `.claude/agents/developer.md` | `developer` (model: inherit): implements exactly one plan task with unit tests, never commits |
| `.claude/agents/reviewer.md` | `reviewer` (model: inherit, read-only except `review.md`): runs the review-pr checklist for `/feature-loop` |
| `.claude/agents/bug-fixer.md` | `bug-fixer` (Sonnet, medium effort): fixes a review's findings with tests; marks each Fixed, Needs person or Disagree; never commits |
| `.claude/skills/app-picker/` | `/app-picker [idea]` (Opus, medium effort, person-only): picks the app and writes product.md, CLAUDE.md, project.json and the domain rules |
| `.claude/skills/spec-feature/` | `/spec-feature F<N>` and its spec template |
| `.claude/skills/plan-feature/` | `/plan-feature F<N>` and its plan template |
| `.claude/skills/implement-feature/` | `/implement-feature` and `task-state.mjs`, the helper that picks the next feature or task, counts agent runs, resolves commands, writes the local review inputs, makes every commit the skills make, and reports `status` |
| `.claude/skills/progress/` | `/progress` (Haiku, read-only): setup checks, every feature's phase, and the one command to run next |
| `.claude/skills/feature-loop/` | `/feature-loop [F<N>] [base]` (person-only): the orchestrator, spec → plan → build → review → fix → PR |
| `.claude/skills/open-pr/` | `/open-pr [base] [auto]` |
| `.claude/skills/review-pr/` | `/review-pr`: the review checklist, used by CI and the `reviewer` agent (person-only as a command) |
| `.claude/skills/fix-review/` | `/fix-review <review.md or PR number>`: runs `bug-fixer` on one review, commits after your yes |
| `.claude/hooks/` | Command guard (blocks forbidden commands in Bash and PowerShell), context-size warning, task-committed reminder |
| `.github/workflows/pr-checks.yml` | Lint, unit tests and build on every PR push; AI review when a PR is opened, and again on each push while it is NOT OK |
| `docs/specs/product.md` | **Template.** The product requirements |
| `docs/rules/project-rules.md` | Rules for people and agents. Fill in its **Project-specific** sections |
| `docs/rules/ui-standards.md` | The standard every screen meets (design system, loading/empty/error states, forms, accessibility, responsive layout). Specs describe screens to it, the `developer` agent builds to it, and `/review-pr` blocks on it. Fill in its **Design system** section |
| `docs/specs/features/`, `docs/plans/`, `docs/reviews/` | Empty: specs, plans and local review outputs go here |
| `scripts/setup-openrouter.mjs` | Optional: run Claude Code in this project through OpenRouter |

Your app goes wherever `CLAUDE.md` says (for example `app/`, `src/`).

## Start a new project from this base

1. **Copy and initialise.** Copy this folder's contents (hidden folders included) into the new repository, `git init` if it is not a repository yet, and make a first commit on the base branch (`main` by default). The helper and the skills read git history.
2. **Prerequisites.** [Claude Code](https://docs.claude.com/en/docs/claude-code), [Node.js](https://nodejs.org/) 22 or later on your `PATH` (the version CI uses; the hooks and the helper are ES-module scripts), Git (on Windows, Git for Windows, whose Git Bash runs the hook commands), and the GitHub CLI signed in with `gh auth login`.
   - **Check Node in the shell that runs the hooks** (Git Bash on Windows): `node --version` must print `v22` or higher. If it prints an older version, or the hooks fail with `SyntaxError: Unexpected token import`, an older Node comes first on your `PATH`. `which -a node` lists every copy in the order the shell finds them. Install a current Node.js, then remove the old one or move it after the new one on your `PATH`. `/progress` runs this check (and the others below) for you.
3. **Run `/app-picker`** from the repository root. It suggests 5 apps (or takes your idea), settles the features, rules and stack with you, and writes `docs/specs/product.md`, `CLAUDE.md`, `.claude/project.json` the **Domain rules** in `docs/rules/project-rules.md`, and the **Design system** in `docs/rules/ui-standards.md` (if the app has a UI). Approve `product.md` when it asks. You can also write these by hand from the templates; `/feature-loop` needs `product.md` Approved and `commands.test` set.
4. **Review the rules.** Add any **Review checklist** items to `docs/rules/project-rules.md`. Change the testing policy there if your project wants more than unit tests (and update the plan template to match).
5. **Allow your stack's commands** in `.claude/settings.json` under `permissions.allow`; `/app-picker` lists the lines, for example `"Bash(npm test --prefix app/web:*)"`, and `/progress` warns about any test or check command still missing. Deny anything that drops data, for example `"Bash(npx prisma migrate reset:*)"`.
6. **Commit** those files on the base branch. `/feature-loop` refuses a dirty working tree.
7. **Set up CI** (before the first PR):
   - In `pr-checks.yml`, change the runtime setup step for your stack, and add any pre-test step (for example generating an ORM client).
   - Add the repository secret `CLAUDE_CODE_OAUTH_TOKEN` (create it with `claude setup-token`).
   - Optional: set the repository variable `REVIEW_MODEL` to change the review model. The default is `claude-sonnet-5-5`, because this review is the main quality gate before a person looks; `claude-haiku-5-5` is cheaper but shallower, `claude-opus-5-5` the most thorough. The review runs once per PR, plus once per push while its verdict is NOT OK.
   - The review job reads `review-pr` from the PR's **target** branch, so merge `.claude/` into it first.
8. **Run `/feature-loop`.** Without arguments it takes the first feature in `product.md` that is not built yet.
9. **Models and effort.** `settings.json` sets no model, so sessions (and `/feature-loop`, `/spec-feature`, `/plan-feature`) use your account default; add `"model": "..."` to pin one. Set in frontmatter: `/app-picker` Opus with medium effort (applies when you type `/app-picker`), `bug-fixer` Sonnet with medium effort, `developer` and `reviewer` inherit the session's model, `open-pr` Haiku. Change the `model:` and `effort:` lines to suit your budget.
10. **Rewrite this README** for the project.

## `.claude/project.json` reference

```json
{
  "projectName": "My Project",
  "baseBranch": "main",
  "commands": {
    "install": "npm install --prefix app/web",
    "ciInstall": "npm ci --prefix app/web",
    "test": "npm test --prefix app/web",
    "build": "npm run build --prefix app/web",
    "lint": "npm run lint --prefix app/web"
  },
  "testDirs": ["app/web/test"],
  "limits": { "agentRunsPerTask": 3, "tasksPerRun": 5, "fixRounds": 2 },
  "commitTrailer": "Co-Authored-By: Claude <noreply@anthropic.com>"
}
```

| Key | Used by | Meaning |
|---|---|---|
| `baseBranch` | `/feature-loop`, `/open-pr` | Default PR target. The loop creates the feature branch from it and never builds on it |
| `commands.test` | helper, skills, agents, CI | The unit test command. Required before the build phase |
| `commands.install` / `ciInstall` | CI | Install dependencies. CI uses `ciInstall` when set |
| other `commands.*` | helper, skills | Named checks (any name). A task runs one when its plan row's **Done when** cell contains the command text exactly, for example `` `npm run build --prefix app/web` passes ``. CI also runs `lint` and `build` when set |
| `testDirs` | `/review-pr`, `bug-fixer` | Folders searched for tests named by AC ID; the bug-fixer may add tests there |
| `limits.agentRunsPerTask` | helper (`/feature-loop`, `/implement-feature`) | Developer-agent runs one task may use, counted across sessions (default 3). The count resets when the task's plan file changes, or by hand with `node .claude/skills/implement-feature/task-state.mjs clear F<N>.T<k>` |
| `limits.tasksPerRun` | `/feature-loop` | Tasks built before the loop stops for a `/clear` (default 5) |
| `limits.fixRounds` | `/feature-loop` | Bug-fixer rounds per local review before you decide (default 2) |
| `commitTrailer` | the helper's `commit` (for `/implement-feature`, `/feature-loop`, `/fix-review`) | Last line of every commit the skills make. Empty to leave it out |

All commands run from the repository root. Keep them in step with the Commands section of `CLAUDE.md`.

## Conventions the skills rely on

- **IDs.** Features `F<N>`, requirements `F<N>.R<k>`, acceptance criteria `F<N>.AC<k>`, tasks `F<N>.T<k>`.
- **Product doc.** The MVP scope table in `docs/specs/product.md` has one row per feature, `|F<N>|<name>|...|`; its order is the build order. The slug is the feature name in kebab-case.
- **File names.** `docs/specs/features/F<N>-<slug>.md` and `docs/plans/F<N>-<slug>.md`, with the same slug.
- **Status line.** Line 3 of `product.md`, a spec or a plan starts with `_Status: Draft` or `_Status: Approved`. Only a person approves.
- **Plan header.** Holds the spec link `(../specs/features/F<N>-<slug>.md)` and `Build order: step <n>`; `/implement-feature` builds plans in that order.
- **Tasks table.** Columns `Task | Work | Files | Covers | Done when`; each row starts with `| **F<N>.T<k>**`; `[Person review]` in the Task cell marks tasks a person must review; every path in Files is in backticks.
- **Tests.** Every test name carries its AC ID. The reviewer counts coverage by those IDs.
- **Commits.** `F<N>.T<k>: <summary>` for a task, `F<N>: <summary>` for anything else in the feature (spec, plan, review fixes, review files). The skills never run `git add` or `git commit` themselves; the helper's `commit` command does, so every commit looks the same and holds only the files named:

  ```bash
  # A task: the subject comes from the plan row's Work cell (or --summary), the body adds Covers:, Tests: and the trailer.
  node .claude/skills/implement-feature/task-state.mjs commit F3.T2 --tests "14 passed, 0 failed" -- app/people.js test/people.test.js
  # Anything else in a feature: spec, plan, review fixes, review files.
  node .claude/skills/implement-feature/task-state.mjs commit F3 --subject "Fix review findings" --fixed "app/people.js:42 (bugs)" --tests "15 passed" -- app/people.js
  ```

  `--dry-run` prints the message and files without committing. A task commit must be the plan's next uncommitted task and may only hold that task's Files. The command refuses when other files are already staged or the subject is over 72 characters.
- **Branches.** One branch per feature, named `F<N>-<slug>` like the plan (for example `F3-people`), one PR per feature. `/feature-loop` creates it.
- **Local reviews.** `/feature-loop` keeps its review files in `docs/reviews/F<N>-<slug>/` (`pr-info.md`, `review.md`, earlier rounds as `review-<n>.md`, and the bug-fixer's results per round in `fixes.md`) and commits them with the PR. `pr.diff` is written there too but git-ignored, since git can rebuild it. `/fix-review <PR number>` copies the CI review into the git-ignored `ci/` subfolder.
- **Merging.** Keep the task IDs in the base branch's history: a merge commit, a rebase, or a squash whose message lists the commits.

## Hooks

The **command guard** (`guard-commands.mjs`) runs before every Bash and PowerShell call, the agents' included. The deny list in `settings.json` matches a command by its start only, and only for Bash; the guard also catches the same commands with options in front (`git -C . reset --hard`), inside a chain (`cd app && git reset --hard`), and in PowerShell (`Invoke-WebRequest`, `Get-Content .env`). It blocks history-rewriting and work-discarding git commands, forced or deleting pushes, `gh pr merge`, downloads, package publishing, and any command that names a `.env` file. Text in heredocs and quoted strings (commit messages, PR bodies) is not read as commands. Turn it off with `GUARD_COMMANDS_OFF=1`.

Two hooks run after every turn and show a one-line warning to you only (not sent to the model, so they cost no tokens):

- **Context warning** at about 80k tokens, and every 40k after: finish or commit the task, then `/clear` or `/compact`. Tune with `CONTEXT_WARN_TOKENS` and `CONTEXT_WARN_STEP`, or turn off with `CONTEXT_WARN_OFF=1`.
- **Task reminder** after a commit whose subject starts `F<N>.T<k>`: run `/clear` before the next task. Turn off with `TASK_REMINDER_OFF=1`.

## Run the review locally

`/review-pr` reads `pr.diff` and `pr-info.md` from one folder and writes `review.md` next to them. To run it on PR 12 without CI (Git Bash):

```bash
dir=docs/reviews/F3-people && mkdir -p "$dir"
gh pr diff 12 > "$dir/pr.diff"
gh pr view 12 --json number,title,url,headRefName,baseRefName,body \
  --jq '"# PR #\(.number)\n\n- Title: \(.title)\n- Base: \(.baseRefName)\n- Head: \(.headRefName)\n- Head files: .\n- URL: \(.url)\n\n## Description\n\n\(.body // "")"' > "$dir/pr-info.md"
```

Run it on the PR's branch, so the working tree (`Head files: .`) is the PR's version. Then type `/review-pr` with the prompt `Inputs are docs/reviews/F3-people/pr.diff and pr-info.md. Write the result to docs/reviews/F3-people/review.md.`

On your own feature branch, `node .claude/skills/implement-feature/task-state.mjs review-prep F3` writes both files for you, as `/feature-loop` does.

## Optional: OpenRouter

To run Claude Code in this project through OpenRouter instead of a Claude account, run `node scripts/setup-openrouter.mjs` from the repository root. It saves the key to the git-ignored `.claude/settings.local.json` (this project only). `--remove` takes it out again.

## Ground rules

1. **Start Claude Code from the repository root**, so it loads the settings, skills and hooks. On Windows the skills run their commands with the Bash tool (Git Bash): their heredocs and quoting are POSIX shell.
2. **One task per session.** Run `/clear` between tasks. Long, open-ended chats are the most common cause of overspending.
3. **Work through pull requests.** One branch and one PR per feature, so each AI review stays small. A person reviews and merges.
4. **Specs and plans change only through their skills and your approval.** The build skills and the agent never edit them.
