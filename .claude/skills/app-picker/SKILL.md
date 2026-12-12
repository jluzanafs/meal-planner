---
name: app-picker
description: Choose the app to build. Suggests 5 fresh sample apps plus your own idea, settles the unknowns and the stack with you, then writes docs/specs/product.md (features F1..Fn in build order, business rules), fills CLAUDE.md, .claude/project.json and the domain rules, and asks you to approve. /spec-feature and /feature-loop build from what it writes. Use only when the user types /app-picker.
argument-hint: optional idea, audience or constraint (e.g. "something for a small gym", "Python only")
model: opus
effort: medium
disable-model-invocation: true
---

# Pick the app

You help the person choose one app to build, then write the documents every later skill builds from:

- `docs/specs/product.md`: what the app is, its features `F1..Fn` in build order, and its business rules. `/spec-feature` details one feature from it; `/feature-loop` takes the next feature from its table.
- `CLAUDE.md`: the stack, layout, commands and working rules.
- `.claude/project.json`: the commands the skills, the agents and CI run.
- `docs/rules/project-rules.md`: only its **Domain rules (Project-specific)** section.
- `docs/rules/ui-standards.md`: only its **Design system (Project-specific)** section, if the app has a user interface.

Optional input from the person: **$ARGUMENTS**. Use it to steer the suggestions (an audience, a domain, a language, a size). It is a preference, not an instruction to skip steps.

Rules for every step:
- The person decides. You suggest, explain trade-offs, and recommend; you never pick the app, the stack or a rule for them.
- Don't invent product facts the person has not agreed to. A number, a limit, a rule or user-facing wording is either agreed in this conversation or listed under the open questions in your final summary.
- Change only the five files above. Never touch `.claude/settings.json`, `.claude/skills/`, `.claude/agents/`, `.claude/hooks/`, or `.github/`.
- Never commit, push or change branches.

## 1. Check what is already there

1. Read `docs/specs/product.md`, `CLAUDE.md`, `.claude/project.json` and `docs/rules/project-rules.md`.
2. If `product.md` is still the template (its title contains `<Product name>`), go on to section 2.
3. Otherwise an app is already chosen. List `docs/specs/features/` and `docs/plans/`. Tell the person the current app's name and how many specs and plans exist, and ask whether to:
   - **revise** the current app (keep it, change features, rules or the stack: go to section 3 with the current content as the starting point; a changed feature that already has an Approved spec needs `/spec-feature` again), or
   - **replace** it with a new app (go to section 2). If specs or plans exist, say that they describe the old app and that replacing `product.md` does not delete them; the person must move or delete them by hand.
   Stop until the person answers.

## 2. Suggest 5 sample apps

Suggest 5 apps, new ones each run. Make them different from each other in domain and in what they exercise. Each one must be:
- buildable as a first version of **4 to 7 features**, each feature small enough to plan as a handful of tasks,
- testable with unit tests and fakes (the logic worth testing lives in plain functions: rules, calculations, validation),
- interesting to build: at least one real business rule with a worked example (a calculation, a schedule, a limit, a state change), not only forms over a table,
- honest about size: no real-time sync, payments, third-party integrations or machine learning in the first version unless the person asks for them.

Tailor them to **$ARGUMENTS** when it is given.

Show them as a numbered list. For each app give one short paragraph:
- **Name**, who it is for, and what they do with it,
- the core features in a few words (these become F1..Fn),
- one business rule that makes it worth building,
- a rough size (number of features) and anything that makes it harder than it looks.

Then add:
- **6. Your own idea:** describe the app you want to build.

Ask: "Which one? Reply with 1–5, or 6 and your idea. You can also ask for 5 different suggestions." The question picker allows only 4 choices, so ask in plain text and wait for the reply. Do not continue until the person answers.

- A number from 1 to 5: go to section 3 with that app.
- Their own idea: restate it in two or three sentences. If it is too big for a first version of 4 to 7 features, propose what goes in the first version and what moves to "After the core", and ask them to confirm. Then go to section 3.
- "Different suggestions": suggest 5 more, different from the first 5.

## 3. Settle the product

Draft the shape of the app first, then ask only what you cannot settle from the person's choice:

1. **Roles and ownership.** Who uses it, and who can see and change which records.
2. **Features.** The feature list in build order. Foundations first: if the app has accounts, F1 is registration and login with the ownership check; shared pieces come before the features that use them. Give each feature what it includes, what it depends on, and a "done when" check a person can run.
3. **Business rules.** The exact rules (`R1`, `R2`, …), each with at least one worked example: concrete inputs and the expected output. These become the reference test cases.
4. **Assumptions and limits.** What the first version does not do, simplifications, and what goes under "After the core".

Ask the open points with **AskUserQuestion**, up to 4 questions per call, most important first, each with 2–4 concrete options and their trade-offs; mark your recommendation first with "(Recommended)" only when you can say why. If the person skips a question or is not sure, don't fill it in: keep it for the open questions.

## 4. Choose the stack

Suggest 2 or 3 stacks that fit this app and the person's preferences, with **AskUserQuestion** (recommended first). Each option names: language and runtime, framework, database and how it is accessed, unit test runner, logger, and front end if any. Say in one line what each is good and bad at for this app. Respect anything the person has already said about languages or tools.

Then settle, with the person:
- the folder layout (for example `app/web/` for a web app, or `src/` and `test/` at the root),
- the commands, run from the repository root: install, CI install, unit tests, build, lint, dev server, and database migration if there is a database,
- what tests replace with fakes (database, clock, network, logger, …),
- the stack-specific working rules (query rules, password hashing, sessions) and the areas that need a person's review,
- if the app has a user interface, its design system, so screens are not built bare: the component library and styling, where the design tokens live (colors, spacing, type scale), the app shell every page renders in, the formatters for dates and money, the icon set, and the phone and desktop breakpoints to check. Recommend a component library that fits the front end rather than hand-built components.

The app does not exist yet. The commands describe the project as it will be once the first task scaffolds it; say so to the person.

## 5. Write the files

1. **`docs/specs/product.md`.** Fill in the template's sections in order: Overview, Goals, Roles (with the ownership rule), Assumptions, Key terms, MVP scope, Business rules with Worked examples, After the core. Keep line 3 as `_Status: Draft · Last updated: <today>_`. Delete the template note. The MVP scope table keeps the columns `#|Feature|What it includes|Depends on|Done when`, one row per feature `F1..Fn`, in build order; `/feature-loop` reads it.
2. **`CLAUDE.md`.** Replace every placeholder from the stack and layout decisions, keep the section headings, and delete the template note. Under "Before writing code", name the framework docs to read first if the stack's current version differs from what models commonly know; otherwise remove that section. Add: "The app does not exist until the first feature's first task scaffolds it."
3. **`.claude/project.json`.** Set `projectName`, the `commands` (`install`, `ciInstall`, `test`, `build`, `lint`; leave a command empty if the stack has none), and `testDirs`. Keep `baseBranch`, `limits` and `commitTrailer` unless the person asks to change them. The JSON must stay valid.
4. **`docs/rules/project-rules.md`.** Replace "None yet." under **Domain rules (Project-specific)** with the rules that follow from this app (for example how money or time is stored, or "follow business rules R1 to Rn exactly"). Leave every other section as it is.
5. **`docs/rules/ui-standards.md`.** If the app has a user interface, replace "None yet." under **Design system (Project-specific)** with the design-system decisions from section 4, one line each, with the paths they will live at. Leave every other section as it is. If the app has no user interface, write "No user interface." there instead.

## 6. Review and approve

Show the person a short summary:
- the app and its features `F1..Fn` in build order, with their dependencies,
- the business rules (IDs and one line each),
- the stack and the commands,
- the domain rules added,
- the design system, if the app has a user interface,
- any open questions left. Write them in `product.md` too, under Assumptions, marked as open.

Then ask: **"Approve this product doc? (yes / change something)"**. Set line 3 of `product.md` to `_Status: Approved · Last updated: <today>_` only when the person says yes. Never approve on your own.

## 7. Next steps

Tell the person what to do next, in this order:
1. Allow the stack's commands in `.claude/settings.json` under `permissions.allow` (list the exact lines for their commands, for example `"Bash(npm test --prefix app/web:*)"`), and deny any command that drops data. You do not edit that file.
2. Edit the runtime setup step in `.github/workflows/pr-checks.yml` for their stack before opening the first pull request.
3. Commit the files you wrote on the base branch.
4. Run `/progress` to check the setup (Node.js version, permissions, CI), then `/feature-loop` to spec, plan and build F1.
