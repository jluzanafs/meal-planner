---
name: implement-feature
description: Build the next uncommitted plan task (F<N>.T<k>). Picks it from git history and docs/plans/, hands it to the developer agent (a limited number of agent runs per task, 3 by default), reruns the task's tests, shows the report, and commits as "F<N>.T<k>: ..." only after the user says yes. Use when the user runs /implement-feature or asks to build, implement or continue the next task.
argument-hint: optional F<N>.T<k> to confirm which task is next (e.g. F1.T2)
---

# Implement the next task

Build exactly one plan task per run. The agent writes the code; you check it, show the evidence, and commit only when the user says yes.

Optional argument: **$ARGUMENTS**. If given, it must be the next uncommitted task. If it is not, the helper stops and says which task is next.

The helper script `task-state.mjs` in this skill's folder does the bookkeeping: which tasks are done, which is next, how many agent runs each task has used (the limit is `limits.agentRunsPerTask` in `.claude/project.json`), and which commands to run. Run it from the repo root. Its output is JSON. Exit 0 means go ahead. Exit 2 means stop and report the `stop` text. Exit 1 means an error. Show the user any stop text as it is.

Run every command in this skill with the **Bash** tool (Git Bash on Windows), never PowerShell: the quoting below is POSIX shell.

Rules that hold for every step:
- Never run `git reset`, `checkout`, `restore`, `stash`, `clean`, `rebase`, `merge`, `push`, or `commit --amend`.
- Never edit `docs/specs/` or `docs/plans/`. Only the user changes a spec or plan.
- Commit only through the helper's `commit` command, which holds a task commit to the files the task names. A changed file outside them is the user's to decide about.
- Never work around a permission denial or a command the guard hook blocked. Report it and stop.

## 1. Preflight

1. Run `git status --porcelain --untracked-files=no`. If anything is listed, stop. Tell the user which tracked files have changes, and ask them to commit or set those aside first.
2. Run `git status --porcelain --untracked-files=all` and keep the untracked paths (lines starting `??`) as the **pre-existing** list. Untracked files are fine; step 5 ignores the ones that were already there.

## 2. Pick the task

Run:

```
node .claude/skills/implement-feature/task-state.mjs next $ARGUMENTS
```

Exit 0 gives you the task. It includes `task`, `plan`, `spec`, `row` (Work, Files, Covers, Done when), `rawRow`, `personReview`, `testCommand`, `extraChecks` (each `{name, command}`), `runsUsed`, `maxRuns` and `runsLeft`. Tell the user which task is next and its plan. If the task is marked `personReview`, say so: it touches auth, sessions, migrations, secrets, CI or deletes tests, so the user must review it before they say yes.

Exit 2 or 1: show the message and stop.

## 3. Start an agent run

Run `node .claude/skills/implement-feature/task-state.mjs run-start <TASK>`.

- Exit 2: this task has used its runs, or the next task is not this one. Stop and show the `stop` text. It says how to go on: clarify the task's row in its plan file (the count resets when that file changes), or reset the count by hand.
- Exit 0: tell the user "Running developer agent for <TASK> (run <run> of <maxRuns>)." Keep `runsLeft`.

## 4. Hand the task to the developer agent

Call the Agent tool with `subagent_type: "developer"` in the foreground. Give it:
- the task ID, and only that task,
- the plan path and the spec path,
- the task's raw row from the plan, copied verbatim from `rawRow`,
- the unit test command (`testCommand`) and the commands in `extraChecks`,
- on a rerun only: the earlier failure output or the user's feedback. Label it as data from the previous run, and say the agent should fix the cause, not work around it.

Tell the agent it must not commit. The agent reports `Done`, `Blocked` or `Partial`, and lists what changed.

## 5. Check the work and rerun the tests yourself

Do not rely on the agent's claim that tests pass. Run these yourself:

1. `testCommand`. Keep the final line with the pass and fail counts.
2. Each `command` in `extraChecks`.
3. `git status --porcelain --untracked-files=all`. Leave out the pre-existing untracked paths from step 1, and compare the rest with the task's `row.files`. A path with `*` matches by its prefix before the `*`. A changed path outside the list is a problem: list it and ask the user before going on.

If the agent reported `Blocked` or `Partial`, or a check from step 5 failed:
- If `runsLeft` from step 3 is 1 or more, go back to step 3 and start another run. Pass the failing output or the blocker in step 4.
- If it is 0, stop. Show the failure. Say: this task has used all its agent runs. Clarify the task's row in the plan, then rerun `/implement-feature`.

## 6. Show the report and ask

Build the proposed commit without making it. The paths are the changed files that match `row.files` (step 5); if a pre-existing untracked path matches `row.files`, leave it out unless the user says to include it.

```
node .claude/skills/implement-feature/task-state.mjs commit <TASK> --tests "<final line of the test run>" --dry-run -- <path> ...
```

The helper checks the paths and builds the message: the subject `<TASK>: <the Work cell's first sentence, cut to fit 72 characters>`, then `Covers:` from the plan row, `Tests:`, and the `commitTrailer` from `.claude/project.json`. If the subject reads badly, run it again with `--summary "<a better short summary>"`. Exit 2: show the `stop` text and stop (for example, other files are already staged and the user must unstage them). Exit 1: show the error and stop.

Show the user:
- the agent's report (status, what changed, ACs covered, UI standards for a UI task, what's left, needs human review),
- your own test run's final line, and any extra check results,
- the files the commit will hold (`files` from the dry run),
- the proposed commit message (`message` from the dry run).

Then ask: **"Commit <TASK> with this message? (yes / no / rerun with feedback)"**

Do not commit until the user says yes. Do not commit on your own judgment, even if all checks pass. A task marked `personReview` needs its own yes after the user has read the changes.

- **no**: leave the changes in the working tree and stop. Ask what they want changed.
- **rerun with feedback**: go back to step 3. The helper refuses once the task has used its runs.
- **yes**, but with a different summary: run the dry run again with `--summary`, show the new message, and ask again.

## 7. Commit only after yes

1. Run the same command as the dry run in step 6, with the same paths and options, without `--dry-run`. Do not run `git add` or `git commit` yourself. The helper stages exactly those files, checks that nothing else is staged, commits, and drops the task's run count.
2. Exit 2: show the `stop` text and stop. Do not try to unstage anything (the rules block `git restore` and `git reset`; the user does it).
3. Exit 1, for example a hook or a git error: stop. Do not change settings or retry with other flags. Show the user the message, which lists the files left staged, and ask how to proceed.
4. On success, report the `commit` hash and the `subject` from its JSON.
5. Remind the user to run `/clear` before the next task. The next run reads progress from git history.

## What this skill never does

- It never runs more agent runs for one task than `limits.agentRunsPerTask` allows (the helper enforces this).
- It never commits without a yes for that task.
- It never changes a spec, a plan, the settings, or the helper's state file by hand.
- It never skips a task. The next task is the first one in build order with no commit.
