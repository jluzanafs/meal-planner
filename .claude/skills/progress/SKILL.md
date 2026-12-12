---
name: progress
description: Show where the project stands and the one command to run next. Checks the setup (Node.js version, git, .claude/project.json, product.md, CLAUDE.md, the design system, permission rules for the test and check commands, the CI workflow), lists every feature's phase (spec, plan, build, built) with its pending tasks, and names the current branch. Read-only. Use when the user runs /progress or asks what is next, where they are, what is left, or what is still to set up.
model: haiku
---

# Progress

Show where the project stands, and what to run next. You change nothing: no files, no git state, no settings.

Run this with the **Bash** tool, from the repository root:

```
node .claude/skills/implement-feature/task-state.mjs status
```

It always exits 0 with JSON, unless Node.js itself is too old to run it. If it fails with `SyntaxError` or `Unexpected token`, the `node` on the PATH is older than 22: tell the user to install Node.js 22 or later and put it first on the PATH of the shell that runs the hooks (Git Bash on Windows; `which -a node` lists every copy), then stop. On any other error, show it and stop.

Show the result in this order, briefly:

1. **Next:** the `next` text, as it is, on its own line.
2. **Setup:** only the checks with `ok: false`. Errors first, then warnings. One line each: the `check`, then its `fix`. If every check is ok, say "Setup: all checks pass."
3. **Features:** a table with the columns Feature, Name, Phase, Pending tasks. For Pending tasks, show the count and the first ID (for example "3 (F2.T4 next)"), or "-" when there are none. Add any feature's `problem` under the table. Leave the table out if `features` is empty.
4. **Branch:** `currentBranch` (and `baseBranch` if they differ).
5. **Limits:** one line from `limits`: agent runs per task, tasks per `/feature-loop` run, fix rounds.

Do not add advice beyond the `next` text and the `fix` lines. Do not run any other command.
