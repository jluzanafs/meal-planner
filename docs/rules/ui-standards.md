# UI Standards

Every screen, page, form and component the app shows to a user meets this file. It applies to people and AI agents alike, whatever the front-end stack. The `developer` agent follows it when a task touches UI files, `/review-pr` treats a missed baseline item as a blocking finding, and `/spec-feature` and `/plan-feature` use it to describe and plan screens.

A screen that only "works" is not done. A bare form, an unstyled list, or raw data on a page does not meet this standard, even when its tests pass.

Fill in the **Project-specific** section when you start a project (`/app-picker` does it for you). Keep the baseline unless the team agrees to change it. Skip this file if the app has no user interface.

## Design system (Project-specific)

<!-- Settled by /app-picker. Examples:
- Component library: shadcn/ui on Tailwind CSS. Build screens from components in src/components/ui/; add a new one there only when no existing one fits.
- Design tokens: colors, spacing, radius and type scale live in tailwind.config.ts. Use those, never raw hex values or pixel sizes.
- App shell: src/components/layout/AppShell.tsx (header, navigation, page title, content area). Every page renders inside it.
- Formatters: dates through src/lib/format-date.ts, money through src/lib/format-money.ts.
- Icons: lucide-react only.
- Breakpoints checked: 375px (phone) and 1280px (desktop).
- Reference screens: docs/design/ (if any).
-->
- Component library: shadcn/ui on Tailwind CSS. Build screens from components in `app/web/src/components/ui/`; add a new one there only when no existing one fits.
- Design tokens: colors, spacing, radius and type scale live in `app/web/tailwind.config.ts`. Use those, never raw hex values or pixel sizes.
- App shell: `app/web/src/components/layout/AppShell.tsx` (header, navigation, page title, content area). Every page renders inside it.
- Formatters: dates through `app/web/src/lib/format-date.ts`; amounts with their unit (for example "300 g", "2 tbsp") through `app/web/src/lib/format-quantity.ts`.
- Icons: lucide-react only.
- Breakpoints checked: 375px (phone) and 1280px (desktop).
- Reference screens: none.

## Baseline (every screen)

### 1. Built from the design system
- Use the components, tokens and app shell named above. Do not hand-roll a button, input, table, dialog or card that the design system already has.
- No hard-coded colors, font sizes, spacing or shadows. Use the tokens. Inline styles only for values computed at run time.
- No unstyled browser defaults left on screen (plain `<button>`, bare `<table>`, default form controls) when the design system styles them.
- No browser `alert()`, `confirm()` or `prompt()`. Use the design system's dialog, toast or inline message.

### 2. Layout
- Every page renders inside the app shell, with a visible page title (a heading) and the navigation that reaches it.
- Content follows the spacing scale and the shell's content width. Related fields and actions are grouped; sections have headings.
- Responsive: the screen is usable at the project's phone and desktop breakpoints (375px and 1280px if none are named), with no horizontal scrolling of the page and no overlapping or clipped text. Wide tables scroll inside their own container or collapse into cards.

### 3. Every state is designed
Each view that loads, lists or saves data shows each of these, with the copy from the spec:
- **Loading:** a skeleton or spinner in the place of the content, not a blank screen.
- **Empty:** a message that says what is missing and, where the user can fix it, the action to take (for example "No expenses yet" with an "Add expense" button).
- **Error:** a readable message and a way forward (retry, go back, fix the input). Never a raw error, stack trace, status code or `[object Object]`.
- **Success:** the content itself, and visible feedback after an action (a toast, an inline message, or the updated list).

### 4. Forms
- Every field has a visible label (a placeholder is not a label). Required fields are marked.
- Inputs use the right type and control: number, email, date picker, select, checkbox, not a free-text box for everything.
- Validation errors appear next to the field they belong to, in words from the spec, and the first invalid field gets focus. A form-level message covers errors that are not about one field.
- While saving, the submit button shows a pending state and cannot be pressed twice.
- On error, the user's input stays in the form.
- Destructive actions (delete, cancel, remove) ask for confirmation in a dialog that names what will be lost, and use the design system's destructive style.

### 5. Data display
- Lists and tables have column headers, consistent alignment (numbers right-aligned), and a sensible order.
- Dates, times, money and numbers go through the project's formatters, in the user's terms from `product.md` Key terms. Never show ISO timestamps, raw ids, cents as integers, `null`, `undefined` or `NaN`.
- Long lists are paginated, or limited, as the spec says.
- Never render data with `JSON.stringify` or a debug dump.

### 6. Actions and navigation
- One primary action per screen or dialog; other actions use the secondary or ghost style.
- Every action gives feedback, and every screen the spec names is reachable from the navigation or a link. The user can always get back.
- Buttons and links say what they do ("Save expense", not "Submit" or "Click here").

### 7. Accessibility
- Semantic elements: headings in order, `<button>` for actions, `<a>` for navigation, `<label>` tied to each input, lists and tables marked up as such.
- Everything works with the keyboard alone, in a sensible tab order, with a visible focus ring. Dialogs trap focus and return it when they close.
- Text contrast is at least 4.5:1 (3:1 for large text and icons). Color is never the only signal: errors and statuses also have text or an icon.
- Images and icon-only buttons have text alternatives. Messages that appear after an async action are announced (an `aria-live` region or the design system's toast).
- Respect reduced motion: no animation that the user cannot turn off by the system setting.

### 8. Copy
- All user-facing text comes from the spec. No lorem ipsum, "TODO", "Test", or placeholder text left on screen.
- Use the same words for the same things everywhere, as `product.md` Key terms defines them.

## Testing UI

- Unit and component tests (a headless browser is allowed) cover, for each screen in the task: each state in section 3, field validation and its messages, the pending state while saving, and the main action. Each test is named with the AC ID it covers.
- What a test cannot prove (visual layout at each breakpoint, contrast, look and feel against the design system) is checked in code review. The plan's Test mapping says so.
