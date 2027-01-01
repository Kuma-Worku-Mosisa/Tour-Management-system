# Frontend Design System Plan

**Status:** The initial CSS foundation, design tokens, and responsive Sprint 1 Customer discovery components are implemented. Other role-specific feature designs remain unimplemented.

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

## 1. Design goals

- Professional, contemporary tourism interface that supports exploration without implying that mock or unavailable data is live.
- Consistent public/customer, Manager, Admin and separate Tourist Test Portal patterns, with clearly distinct role navigation.
- Accessible forms, meaningful feedback, responsive layout from 360 px and fast completion of the SRS booking journey.
- Plain HTML/CSS/JavaScript only; no UI framework or external component library is assumed.

## 2. Visual direction (provisional)

Use an editorial travel style: warm neutral surfaces, deep forest/teal primary actions, restrained coral/amber accents, generous photography only when an image URL is returned by the API, and high-contrast text. Avoid using color alone to communicate status. Keep the Tourist Test Portal visibly marked “Tourist Test Portal” so it is not confused with Manager/Admin operations.

Suggested CSS custom-property starting point (to be reviewed before implementation):

| Token | Planned value | Use |
|---|---|---|
| `--color-ink` | `#18312D` | Body text/headings |
| `--color-primary` | `#176B5B` | Primary actions, links |
| `--color-primary-strong` | `#105447` | Hover/focus action state |
| `--color-accent` | `#D97755` | Small emphasis only |
| `--color-surface` | `#FFFFFF` | Cards/forms |
| `--color-canvas` | `#F5F7F4` | Main page background |
| `--color-border` | `#D7E0DB` | Boundaries and dividers |
| `--color-success` | `#24734D` | Success |
| `--color-warning` | `#8A5A00` | Warning |
| `--color-error` | `#B42318` | Error |
| `--space-1..6` | 4, 8, 12, 16, 24, 32 px | Spacing scale |
| `--radius-card` | 12 px | Cards, dialogs |
| `--content-max` | 1200 px | Main content width |

These are proposals, not SRS requirements; validate contrast and visual consistency when implementing.

## 3. Typography and layout

- Use a system sans-serif stack for predictable rendering without a network font dependency.
- Body text 16 px minimum; labels 14 px or larger; avoid low-contrast small metadata.
- Desktop: constrained content width, multi-column search/cards, persistent top navigation.
- Tablet: reduce columns and allow filter panels to collapse accessibly.
- Mobile (360 px and above): single-column forms/cards, touch targets at least 44 by 44 CSS px, visible focus, no page-level horizontal overflow.
- Participant and administrative records must preserve all required fields at small widths; switch table rows to labelled stacked records if necessary.

## 4. Reusable components

| Component | Behavior and accessibility |
|---|---|
| Header/navigation | Semantic `nav`, current-page indication, keyboard-operable mobile menu, role-filtered links. |
| Search/filter form | Explicit labels, grouped filters, submit/reset controls, query values retained across supported pagination. |
| Card/list item | Heading hierarchy, image alt text from meaningful context, buttons with descriptive names. |
| Form field | Associated `label`, `required`/`aria-describedby`, inline errors and focus on invalid field after server validation. |
| Alert/status | `role="status"` for routine outcomes and `role="alert"` for urgent failures; never color-only. |
| Loading/empty state | Announced state, useful next action where applicable, no fabricated data. |
| Pagination | Real buttons/links with current page semantics; only on APIs with confirmed pagination. |
| Confirmation dialog | Keyboard focus management, explicit cancel/confirm labels, destructive-action explanation. |
| Booking summary | Price/currency, schedule and participant totals tied to the API response. |
| Data table/record | Column headers on wide layouts; mobile labels retain field meanings. |

## 5. Forms, status and error handling

- Use browser-native input types and validation hints where they improve usability, but always show server errors.
- Do not echo password values or expose credential/token data in status messages.
- Map 400 validation errors to relevant fields when an `errors` entry identifies a field; otherwise show a page-level message.
- A 401 offers sign-in again and clears expired session state. A 403 explains the action is unavailable; do not redirect to an unauthorized edit page.
- A 404 shows an unavailable/removed record state. A 409 is presented as a business conflict (capacity, ownership/state, deletion restriction, or cancellation window) using the server message. A 500/network failure is recoverable and does not invent an empty result.
- Confirm destructive deletes/cancellations before sending. Booking cancellation messaging states that at least 24 hours before departure is required; the backend remains authoritative.

## 6. Accessibility and quality checks

- Target WCAG 2.2 AA contrast; verify with automated and manual checks.
- Full keyboard operation, logical focus order, visible focus, skip link, semantic headings/landmarks, reduced-motion support and accessible names for icon-only controls.
- Test at 360 px, 768 px and desktop widths; zoom/reflow; screen reader labels and announcements; long names and server error text.
- Ensure external links (if any) do not embed tokens or secrets. No external provider calls originate from browser code.

## 7. Proposed visual review gate

Approve colors, navigation density, card/table treatment and the separate portal identity before implementation. This visual direction must not introduce new business fields or workflows beyond the SRS and verified API contracts.

