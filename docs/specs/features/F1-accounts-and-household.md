# F1 — Accounts and household

_Status: Approved · Last updated: 2026-12-13 · Source: product.md (Overview, Goals, Roles, Assumptions, Key terms, MVP scope F1, Business rules R5 and ownership rule, UI standards)_

## Summary
A person registers a household account with an email, a password and a household name. The household has one shared login, and the person can log in and out. Every page after login shows only that household's data. This feature gives the app its sign-in and the ownership check that every later feature relies on.

## User stories
- As a new household member, I want to register a household account, so that my household has a place to keep its recipes, pantry and plans.
- As a household member, I want to log in and log out, so that I can use the app on a shared device and then end my session.
- As a household member, I want to see only my household's data, so that no one outside the household can see or change it.

## Scope
**In:** Register a household (email, password, household name). Log in and log out. Session that lasts 30 days. Redirect of a logged-out visit to the login page and back. A home page that shows the household name and an empty state until F4. App shell with a header that shows the household name and a Log out button.

**Out:** Separate logins for each household member (product.md "After the core"). Password reset and email confirmation (not in product.md; ask before adding). Recipes, pantry, meal plan and shopping list pages (F2–F5). Sharing data between households (out of scope in product.md).

## User flow & screens

Flow A, register: a new person opens `/register`, fills in the form, and submits. On success they are logged in and land on the home page (`/`), which shows the empty state.

Flow B, log in: a person opens `/login`, enters email and password, and submits. On success they go to the page they asked for, if it is one of this household's pages; otherwise to `/`.

Flow C, log out: the person clicks Log out in the header. The session ends at once and they land on `/login` with the message "You are logged out."

Flow D, logged-out visit: a logged-out person opens any page other than `/login` or `/register`. They are sent to `/login`, and the page they asked for is remembered for the redirect after login.

Navigation: the header holds the household name and the Log out button. No other navigation links exist in F1; F2–F5 add theirs.

### Register (`/register`)
- **Purpose:** create a household account with its one shared login.
- **Layout:** app shell header with the product name only (no household name, nobody is signed in). Page title "Create a household account" as a heading. A single centred card, one column, full width on a phone. Submit button at the bottom of the card. Link below the card: "Already have an account? Log in" (to `/login`).
- **Content:** no data shown; the form only.
- **Actions:** "Create account" (primary, submit). Link "Log in" (secondary). On success: redirect to `/` with a message "Account created." (see Open questions for the wording). On error: form stays filled in (password field cleared, as a security measure; see Form fields).
- **Form fields:**
  - Email: `type="email"`, required, label "Email". Validation: blank → "Enter your email."; not a valid email shape → "Enter an email like name@example.com."; already registered → "An account with this email already exists." under the field.
  - Password: `type="password"`, required, label "Password", with a show/hide toggle (icon button with text label "Show password"). Validation: blank → "Enter a password."; fewer than 8 characters → "Use at least 8 characters."
  - Household name: `type="text"`, required, label "Household name", max 60 characters. Validation: blank or only spaces → "Enter a household name."; longer than 60 characters → "Use 60 characters or fewer."
- **Reached from:** the "Create account" link on the login page (`/login`), and a direct link when logged out.

### Log in (`/login`)
- **Purpose:** log in to the household's shared account.
- **Layout:** app shell header with the product name only. Page title "Log in" as a heading. A single centred card, one column. Submit button at the bottom. Link below: "No account yet? Create one" (to `/register`).
- **Content:** no data shown. A status line above the form for messages carried from another page: "You are logged out." after Log out, and "Log in to continue." after a redirect from a protected page.
- **Actions:** "Log in" (primary, submit). Link "Create one" (secondary).
- **Form fields:**
  - Email: `type="email"`, required, label "Email". Validation: blank → "Enter your email."
  - Password: `type="password"`, required, label "Password", with show/hide toggle. Validation: blank → "Enter your password."
  - Failed login (form-level message above the fields): "Email or password is not right." (password cleared; email kept).
- **Reached from:** Log out (redirects here), a logged-out visit to any protected page, the "Log in" link on the register page.

### Home (`/`)
- **Purpose:** show the household is signed in and point to what comes next. Replaced by the weekly meal plan in F4.
- **Layout:** app shell: header (product name on the left, household name and Log out on the right), page title "Home" as a heading, content area. On a phone the header collapses so the Log out button is still visible and nothing overlaps.
- **Content:** the household name as the page's lead line. Below it, an empty-state panel (see States).
- **Actions:** Log out (ghost/secondary, header). No primary action on this page in F1.
- **Reached from:** the redirect after register and log in; the product name in the header.

## Requirements
- **F1.R1** Registration creates one household and its one shared login, from an email, a password and a household name. The email is the login name. Each account belongs to exactly one household.
- **F1.R2** Log in checks the email and password. A correct pair starts a server-side session that lasts 30 days and is stored in the database. The session cookie is httpOnly and secure.
- **F1.R3** Log out ends the session on the server at once. The session cookie is cleared, and the signed-out person cannot reuse the old session.
- **F1.R4** Every page after login shows and changes only the signed-in household's data. Being logged in is not enough; every action checks the data belongs to the signed-in household (product.md ownership rule; project-rules.md Security).
- **F1.R5** Passwords are stored only as salted, slow hashes, never in plain text, logs or test output (CLAUDE.md, project-rules.md).
- **F1.R6** A logged-out visit to a protected page sends the person to `/login` and, after a successful login, returns them to the page they asked for if that page is one of the household's pages. Otherwise they go to `/`.
- **F1.R7** The home page shows the household name and an empty state until F4 adds the weekly plan.
- **F1.R8** Authentication events are logged through the project logger, with passwords, session tokens and personal data redacted (CLAUDE.md, project-rules.md Logging).

## Data & contract
- **Household:** id, name (1–60 characters, trimmed), created time in UTC.
- **Account:** id, household id, email (unique across the app, stored in lower case; see Open questions), password hash, created time in UTC.
- **Session:** id, account id, token hash (not the raw token), created time, expiry time (created + 30 days), in UTC. The raw token exists only in the httpOnly secure cookie.
- Every table that holds household data (in F2–F5) carries a household id. F1 has no such data beyond the household row itself.
- Migrations live in `app/web/db/migrations/`. The first migration creates these three tables. A person reviews it before merge (CLAUDE.md, project-rules.md).
- **Routes:** `POST /register` and `POST /login` take email, password and (register only) household name; return the session cookie and a redirect target on success; on failure return the form-level or field-level error with no field values except the email. `POST /logout` ends the session and clears the cookie, and redirects to `/login?status=logged-out`. If the session cannot be ended on the server, it returns the form-level error "Something went wrong. Try again." and keeps the session and the cookie. Every protected route returns a redirect to `/login` when the session is missing or expired.
- Error shape for the forms: `{ field?: "email" | "password" | "householdName", message: string }` — a field error when the problem is one field, no `field` when it is form-level.

## States & errors
For each screen:

**Register**
- Loading: while the request is pending, the submit button shows a pending state with the text "Creating account…" and cannot be pressed twice.
- Empty: not applicable; the form is always shown.
- Error: field errors as listed under Form fields. A server or network failure shows the form-level message "Something went wrong. Try again." (wording to confirm, see Open questions); the typed email and household name are kept.
- Success: redirect to `/`, with the success message on the home page.

**Log in**
- Loading: pending state on the submit button, text "Logging in…", no double submit.
- Empty: not applicable.
- Error: "Email or password is not right." (form-level). Server or network failure: "Something went wrong. Try again." The email is kept; the password is cleared.
- Success: redirect as in R6.

**Home**
- Loading: a skeleton in place of the household name and the empty-state panel while the session is checked.
- Empty: the panel with the heading "No meals planned yet" and the text "Your weekly plan will appear here." Action: a link "Add a recipe" — shown only once F2 exists; until then the panel shows the heading and text only (see Open questions).
- Error: if the household name cannot load, a message "Could not load your household. Try again." with a Retry button. Never a raw error.
- Success: the household name and the empty-state panel.

**Log out**
- Pending: the Log out button shows the pending state until the server confirms; no double submit.
- Error: if the server cannot end the session, the session and the cookie are kept, the person stays on the page they are on, and the form-level message "Something went wrong. Try again." appears in the `aria-live` region above the header's Log out button. The person can press Log out again. Nothing is retried automatically.
- Success: redirect to `/login` with "You are logged out."

**Validation messages** are listed on each screen above. They appear next to the field, and the first invalid field gets focus.

## Accessibility
- Every input has a visible label; required fields are marked (asterisk plus the word "required" in the label for screen readers).
- The password show/hide toggle is a `<button>` with a text label and `aria-pressed`.
- Form-level messages (failed login, server error) appear above the submit button in an `aria-live="polite"` region; field errors are linked to their field with `aria-describedby`.
- Focus order follows the visual order; after an error, focus moves to the first invalid field.
- Visible focus ring on every control. Text contrast at least 4.5:1 (3:1 for the large page title). Error text carries an icon and words, not colour alone.
- The header and the page title follow heading order (one `<h1>` per page).
- No animation beyond the design system's default; respect reduced motion.

## Edge cases
- Email with spaces at the start or end: trimmed before checking and saving.
- Email in mixed case, for example "Ana@Example.com": stored and checked in lower case (see Open questions on whether to confirm this rule).
- Password exactly 8 characters: accepted. 7 characters: rejected.
- Household name with spaces at the ends: trimmed. Exactly 60 characters: accepted. 61: rejected.
- Two registrations at the same moment with the same email: one succeeds; the other shows "An account with this email already exists."
- Session expires while the person is on a page: the next action redirects to `/login` with "Log in to continue."
- Logged-out visit to a page of a different household's id (for example a copied link): the person sees the login page, not the other household's data (R4).
- A redirect target that is not a relative path inside the app (for example a full web address) is ignored, and the person goes to `/`.
- Log out in a second tab: the first tab keeps showing its last page until its next request, then redirects to `/login`.
- Log out while the server cannot end the session: the person stays signed in and sees "Something went wrong. Try again." (AC14). Nothing is cleared, so the session still works.

## Acceptance criteria
- **F1.AC1** Given a visitor on `/register` with a valid email, a password of 8 or more characters and a household name of 1 to 60 characters, when they submit, then one household and one account are created, they are logged in, and they land on `/` with "Account created."
- **F1.AC2** Given the register form, when a field is blank, too long, too short or not a valid email, then the message from Form fields appears next to that field, focus moves to the first invalid field, and the other typed values stay.
- **F1.AC3** Given an email that already has an account, when someone registers with it, then "An account with this email already exists." appears under the email field and no household is created.
- **F1.AC4** Given the register form is submitting, when the person presses the submit button again, then the second press does nothing and the button shows "Creating account…".
- **F1.AC5** Given a registered account, when the person logs in with the right email and password, then a server-side session is created that expires 30 days later and the cookie is httpOnly and secure.
- **F1.AC6** Given a registered account, when the person logs in with a wrong password or an unknown email, then "Email or password is not right." appears, the email is kept, the password is cleared, and no session is created.
- **F1.AC7** Given a signed-in person, when they click Log out, then the session ends on the server, the cookie is cleared, they land on `/login` with "You are logged out.", and a request with the old cookie is redirected to `/login`.
- **F1.AC8** Given a logged-out visitor opens a protected page, when they then log in, then they return to that page if it belongs to their household, or to `/` otherwise (R6).
- **F1.AC9** Given the home page is loading, then a skeleton shows in place of the household name and the empty panel, not a blank page.
- **F1.AC10** Given the home page cannot load the household, then the message "Could not load your household. Try again." and a Retry button appear, and no raw error is shown.
- **F1.AC11** Given a server or network failure on register or log in, then "Something went wrong. Try again." appears and the typed email (and household name on register) is kept.
- **F1.AC12** Given a signed-in person, when any page after login loads, then it shows and changes only that household's data (code review; not a unit test).
- **F1.AC13** Given a password is stored, then it is a salted slow hash, and neither the logs nor the test output contain the password or the session token (F1.R5, F1.R8).
- **F1.AC14** Given a signed-in person, when they click Log out and the server cannot end the session, then the person stays on the page, "Something went wrong. Try again." appears, the session still resolves on the server, the cookie is kept, and a second press of Log out can succeed.

## Dependencies
- None. F1 is build-order step 1. F2 and F3 depend on F1; F4 replaces the home page's empty state.
- External services: none.

## Test plan
Unit tests only (project-rules.md Testing). Each test name carries its AC ID.

- **Rules (plain functions, no database):** email normalisation and validation (AC2, Edge cases); household name trim and length 1–60 (AC2); password length 8 minimum (AC2); redirect-target check accepts only relative in-app paths (AC8, Edge cases); session expiry = created + 30 days, using a fake clock (AC5).
- **Register and log in use cases, with fake database, fake clock and fake logger:** household and account created together in one transaction (AC1); duplicate email returns the field error and writes nothing (AC3); wrong credentials return the form error and create no session (AC6); session stored with a hash of the token, not the token (AC5, AC13); logger receives no password or token (AC13).
- **Password hashing:** a hash is produced and verified; the stored value is not the password (AC13). Uses the real hasher with a short cost setting in tests only if the hasher takes its cost as a parameter; otherwise tested through a fake hasher.
- **Logout use case with fake session store:** session removed, cookie cleared (AC7); when the store fails, the session and cookie are kept and the form error is returned (AC14).
- **Component tests (headless browser allowed):** register form field errors, focus move, and double-submit guard (AC2, AC4); login form-level error and kept email (AC6); home loading skeleton and error with Retry (AC9, AC10); server error copy (AC11); "You are logged out." message on `/login` (AC7); logout failure message and pending state on the header button (AC14, AC7).
- **Code review (not a test):** AC12 ownership on every page after login; the migration itself (CLAUDE.md requires a person to review it); the cookie flags in the deployed config (AC5); responsive layout at 375px and 1280px; contrast and focus ring (ui-standards.md section 7).

## Open questions
None. All six were confirmed on 2026-12-13 (see Decisions log).

## Decisions log
- 2026-12-13: Sign-up fields (email, password, household name) → Email, password and household name (Recommended).
- 2026-12-13: Minimum password length → 8 characters minimum (Recommended). No character-mix rule is included (the passphrase option was described that way).
- 2026-12-13: Session length → 30 days, then log in again (Recommended).
- 2026-12-13: Landing after register or log in, and failed-login message → Meal plan page; generic failure message "Email or password is not right." (Recommended). Because the meal plan does not exist until F4, the landing page is the empty-state home page (next answer).
- 2026-12-13: Duplicate email on register → Inline error on the email field (Recommended).
- 2026-12-13: Household name rules → Required, 1 to 60 characters (Recommended).
- 2026-12-13: Logged-out visit → Login page, then back to the page they wanted (Recommended).
- 2026-12-13: Logout → Immediate; back to login with "You are logged out." (Recommended).
- 2026-12-13: Landing page before F4 → Empty-state home page (Recommended).
- 2026-12-13: Approval → User approved the spec as it stands. The six open questions above remain open and are not answered by this approval.
- 2026-12-13: Copy → Proposed wording accepted: "Account created.", "Something went wrong. Try again.", and the field messages in Form fields.
- 2026-12-13: Email case → Stored and checked in lower case (Recommended).
- 2026-12-13: Failed-login limit → None in F1; no lock-out or rate limit (Recommended).
- 2026-12-13: Logout when the server request fails → End the session on the client and go to `/login` (Recommended).
- 2026-12-13: Home empty state link → "Add a recipe" shown once F2 exists; not before (Recommended).
- 2026-12-13: Navigation → F1 header only (household name and Log out), no nav links (Recommended).
- 2026-12-13: The six open questions were answered with the recommended option. The answers match the text already in this spec, so the spec stays Approved and the plan does not need to change.
- 2026-12-13: Logout when the server cannot end the session → Keep the person logged in and show "Something went wrong. Try again." (Recommended; the user picked this option). This replaces the earlier answer "End the session on the client and go to `/login`", which could not clear the httpOnly cookie. Added Route, State and AC14 text and the matching tests. Set back to Draft for the revision, and approved by the user on 2026-12-13 after the revision (Approval → User approved the revised spec); `docs/plans/F1-accounts-and-household.md` (T12's failure path, and its Open questions entry) is out of date and needs `/plan-feature F1` before any further build.
