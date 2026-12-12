# F<N> — <Feature name>

_Status: Draft · Last updated: <YYYY-MM-DD> · Source: product.md (<sections used>)_

## Summary
What it does and why it matters to the user. 2–4 sentences.

## User stories
- As a <who>, I want <what>, so that <why>.

## Scope
**In:** …
**Out:** … (link the F-IDs that cover it, if any)

## User flow & screens
Step-by-step flow. Reference the mock screens in `docs/design/` (if available) by screen name.

One block per screen, page or dialog this feature adds or changes (write "None" if the feature has no UI). Each screen must meet `docs/rules/ui-standards.md`; describe it well enough that the developer cannot build a bare version.

### <Screen name> (`<route or where it opens>`)
- **Purpose:** what the user comes here to do.
- **Layout:** the regions from top to bottom (page title, summary, filters, list or table, form sections, actions), and how it changes on a phone.
- **Content:** each field or column shown, with its format (for example "amount as money, right-aligned").
- **Actions:** each button or link, its label, which one is primary, and what happens after it (toast, redirect, updated list). Destructive actions name their confirmation text.
- **Form fields:** label, input type, required or optional, and each validation message (if the screen has a form).
- **Reached from:** the navigation item or link that opens it.

## Requirements
- **F<N>.R1** …

## Data & contract
Changes to schemas, storage, or the API (request and response, error shapes). Write "None" if there are none.

## States & errors
For each screen: loading, empty, error and success, and the user-facing copy for each (ui-standards.md section 3). Also validation errors, and the copy for each.

## Accessibility
Keyboard, focus, labels, contrast, and reduced motion, as they apply to this feature.

## Edge cases
- …

## Acceptance criteria
- **F<N>.AC1** Given … when … then …

For each screen, include criteria for its states (loading, empty, error), its validation messages, and its main action, not only the happy path.

## Dependencies
Other features (F-IDs), build-order step, and external services.

## Test plan
Unit tests only (project rules), each mapped to the AC IDs. For an AC that only a database or the full app can prove (ownership, constraints, cascades), say "code review" instead of a test.

## Open questions
- [ ] … (anything unanswered; never filled in with a guess)

## Decisions log
- <YYYY-MM-DD>: <question> → <user's answer>
