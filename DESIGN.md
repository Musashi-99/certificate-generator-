# DESIGN.md — IDC | Color Lab Certificate Management System

**Document purpose:** Visual direction, design tokens, component rules, screen specifications, responsive behaviour and accessibility requirements.

## 1. Product design direction

Create a professional institutional operations dashboard inspired by the supplied Finexy dashboard reference. Preserve its useful visual qualities—bright neutral canvas, compact top navigation, rounded cards, clear metric hierarchy, orange emphasis, subtle shadows and dense-but-readable tables—while replacing all finance concepts with certificate operations.

The application must feel:
- Institutional and trustworthy, not playful or consumer-finance oriented.
- Calm, clean and efficient for professors issuing certificates.
- Data-rich without becoming visually crowded.
- Consistent across administrator and professor workspaces.
- Simple enough for occasional users who may issue certificates only a few times per semester.

**Core design principle:** make the next action obvious. The professor's primary tasks are Issue Certificate and Bulk Generate. Verification must be easy to find, and batch progress/errors must be visible.

## 2. Brand and visual identity

Working product name: **IDC | Color Lab Certificate Management**

Use the institution's official name and approved logo only after the institution provides them. Until then, use a neutral text-based placeholder mark. Do not imitate or reuse the Finexy logo.

### Visual mood
- Light-first interface.
- White and warm off-white surfaces.
- Deep charcoal/navy text.
- Orange as the primary action colour.
- Green for valid/success states.
- Amber for warnings and pending work.
- Red for errors and revoked certificates.
- Blue for informational states.

## 3. Design tokens

### Colour palette

| Token | Hex | Usage |
|---|---:|---|
| `--color-primary` | `#F46A2D` | Primary buttons, active nav, key accents |
| `--color-primary-hover` | `#DD5520` | Hover/pressed primary actions |
| `--color-primary-soft` | `#FFF0E8` | Soft orange surfaces |
| `--color-ink` | `#18212B` | Main text and headings |
| `--color-ink-muted` | `#66717D` | Secondary text, metadata |
| `--color-success` | `#22A35A` | Issued, valid, completed |
| `--color-success-soft` | `#EAF8EF` | Success backgrounds |
| `--color-warning` | `#D99416` | Pending, attention |
| `--color-warning-soft` | `#FFF6E3` | Warning backgrounds |
| `--color-danger` | `#E5484D` | Failed, revoked, destructive actions |
| `--color-danger-soft` | `#FDEDEE` | Error backgrounds |
| `--color-info` | `#3882F6` | Informational UI |
| `--color-background` | `#F6F7F8` | Application canvas |
| `--color-surface` | `#FFFFFF` | Cards, panels, menus |
| `--color-surface-muted` | `#F1F3F5` | Nested surfaces, table header |
| `--color-border` | `#E5E8EB` | Borders and separators |
| `--color-border-strong` | `#D6DCE2` | Inputs and stronger dividers |

Use colour plus text/icon labels for status. Never rely on colour alone.

### Typography

Primary font: **Inter**. Use a locally bundled or approved web font with suitable licensing. Fallback: `ui-sans-serif, system-ui, sans-serif`.

| Style | Size / line-height | Weight | Usage |
|---|---:|---:|---|
| Display | 32 / 40 px | 650 | Page welcome heading |
| H1 | 28 / 36 px | 650 | Page title |
| H2 | 21 / 28 px | 600 | Section title |
| H3 | 16 / 24 px | 600 | Card title |
| Body | 14 / 22 px | 400 | Default interface text |
| Body strong | 14 / 22 px | 600 | Emphasis |
| Small | 12 / 18 px | 400 | Helper text, metadata |
| Label | 12 / 16 px | 600 | Form labels |
| Metric | 28–34 / 36 px | 650 | Dashboard metrics |
| Table | 13 / 20 px | 400 | Dense data tables |

Avoid using tiny text for important status, certificate IDs or errors. Certificate IDs should use a tabular/monospaced style where useful.

## 4. Layout and spacing

- Desktop content max width: 1440 px.
- App shell: persistent left sidebar + top header + scrollable content.
- Sidebar width: 232–248 px expanded; 72 px collapsed.
- Header height: 68–76 px.
- Main content padding: 28–32 px desktop; 20 px tablet; 16 px mobile.
- Use a 4 px spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Card radius: 16 px.
- Input/button radius: 9–11 px.
- Small chip radius: 999 px.
- Border: 1 px solid `--color-border`.
- Shadows should be subtle: `0 4px 18px rgba(24,33,43,.045)`.
- Use whitespace and alignment rather than heavy dividers.

### Responsive breakpoints

| Breakpoint | Width | Behaviour |
|---|---:|---|
| Wide | ≥ 1440 px | Full sidebar, 3–4 dashboard columns |
| Desktop | 1024–1439 px | Full/collapsible sidebar, 2–3 columns |
| Tablet | 768–1023 px | Collapsed sidebar or drawer, 2 columns |
| Mobile | < 768 px | Drawer navigation, single column, stacked actions |

Tables must remain usable on mobile. Prefer responsive row cards or a horizontally scrollable table with sticky key columns. Do not shrink text to unreadable sizes.

## 5. Application shell and navigation

### Header
- Left: institutional product mark and product name.
- Centre or left: current section / breadcrumb.
- Right: global search (optional), notifications, help, profile menu.
- Profile menu: name, role, assigned laboratories, account settings, sign out.

### Sidebar

Professor navigation:
1. Overview
2. Issue Certificate
3. Bulk Generate
4. Certificates
5. Batches
6. Verification
7. Help

Administrator navigation:
1. Overview
2. Certificates
3. Bulk Batches
4. Templates
5. Laboratories
6. Programmes
7. Professors & Access
8. Reports
9. Audit Logs
10. Settings

Highlight the active item with a soft orange background, orange icon and dark text. Use icons consistently from Lucide.

## 6. Dashboard design

Adapt the reference screenshot's card layout to certificate operations.

### Professor overview
Top greeting: `Good morning, [Professor name]`

Primary action buttons:
- **Issue Certificate**
- **Bulk Generate**
- **Verify Certificate**

Metric cards:
- Certificates issued this month.
- Total certificates issued.
- Batches processing.
- Certificates requiring attention / failed rows.

Main content:
- Recent certificate activity table.
- Batch progress panel.
- Certificates by programme chart.
- Issuance trend chart.
- Quick actions.

Avoid finance-like metrics such as balance, spending or revenue. Do not show fake metrics; all values must come from the database.

### Administrator overview
- Total issued certificates.
- Active laboratories.
- Active professors.
- Templates currently active.
- Monthly issuance chart.
- Certificates by lab.
- Recent batches and failures.
- Recent audit activity.

## 7. Core screens and interaction specifications

### 7.1 Issue Certificate
Use a clear two-column desktop layout:
- Left: form.
- Right: live certificate preview.

Form fields:
- Laboratory (only assigned labs for professor).
- Template (active templates for selected lab).
- Student full name.
- Student email (optional).
- Programme / activity.
- Start date.
- End date.
- Optional configured fields.

Actions:
- Save draft (only if drafts are supported).
- Preview.
- Issue Certificate.

Show field-level validation and clear date-format hints. The preview must be marked as preview and must not create a real certificate ID or issued record. Confirmation before issuance should summarise the recipient, lab, programme and date range.

### 7.2 Bulk Generate wizard
Use a stepper with five steps:

1. **Choose** — lab, programme defaults, template.
2. **Upload** — CSV/XLSX upload and sample file download.
3. **Map columns** — map name, email, programme and dates.
4. **Validate** — row count, valid/invalid rows, duplicate warnings, row-level errors.
5. **Generate** — confirmation, progress, completion summary and downloads.

Show a validation table with row number, student name, result and reason. Allow download of an error report. Never hide invalid rows.

During processing show:
- Progress bar and percentage.
- Processed / total.
- Successful / failed.
- Current status.
- Safe retry action for failed rows.

Completion state offers ZIP download and CSV/XLSX results report.

### 7.3 Templates
Template library cards or table:
- Template preview thumbnail.
- Template name.
- Lab.
- Version.
- Status: Draft / Active / Archived.
- Last updated.
- Actions: Preview, Edit, Duplicate, Activate, Archive.

Template editor:
- Large central page canvas.
- Left panel: field list and add-field controls.
- Right panel: selected field properties.
- Top toolbar: zoom, undo/redo, save, preview.
- Drag field handles and numeric X/Y controls.
- Grid/ruler guides optional.
- Clear indication of page dimensions and print area.

### 7.4 Certificates
A searchable, filterable table:
- Certificate ID.
- Student.
- Laboratory.
- Programme.
- Issue date.
- Status.
- Issued by.
- Actions.

Filters: lab, programme, status, issue date, professor. Row actions depend on permissions. Certificate detail view includes PDF preview/download, metadata, audit history and revoke action if permitted.

### 7.5 Public verification
A minimal, distraction-free public page:
- Institution identity.
- Heading: `Verify a Certificate`.
- Large certificate-number input.
- Verify button.
- Optional QR route directly resolves to result.
- Clear states:
  - Valid certificate (green).
  - Revoked certificate (red).
  - Not found (neutral/error).
  - Temporarily unavailable (amber).
- Show only institution-approved public information.
- Do not expose private email, internal notes, storage keys or staff-only fields.

## 8. Components

Build reusable components:
- `AppShell`
- `Sidebar`
- `Topbar`
- `PageHeader`
- `MetricCard`
- `StatusBadge`
- `DataTable`
- `SearchInput`
- `FilterPopover`
- `DateRangePicker`
- `FileDropzone`
- `ColumnMapper`
- `ValidationSummary`
- `BatchProgress`
- `CertificatePreview`
- `TemplateCanvas`
- `FieldInspector`
- `ConfirmDialog`
- `EmptyState`
- `ErrorState`
- `Toast`
- `AuditTimeline`

### Buttons
- Primary: orange fill, white text.
- Secondary: white surface, border.
- Tertiary/ghost: transparent, muted text.
- Destructive: red, reserved for revoke/archive confirmation.
- Loading state must prevent accidental duplicate submissions.

### Status badges
- Issued / Valid: green.
- Pending / Processing: amber.
- Failed / Revoked: red.
- Draft / Archived: neutral.
- Use text and optionally an icon.

### Forms
- Persistent labels above controls.
- Helper text below when needed.
- Visible focus ring.
- Inline error messages.
- Required fields marked accessibly.
- Do not rely on placeholder text as a label.

## 9. Charts and data visualisation

Use charts only when they help answer operational questions:
- Monthly issuance: line or bar chart.
- Certificates by lab: bar chart.
- Programme distribution: horizontal bar chart.
- Batch outcomes: stacked bar or compact status breakdown.

Charts need titles, date ranges, tooltips and accessible text summaries. Do not use 3D charts or decorative gradients that obscure values.

## 10. Motion and feedback

Motion should be restrained:
- 150–220 ms transitions.
- Small fade/slide for menus and dialogs.
- Progress bar updates for batch jobs.
- Skeletons for loading data.
- Toast for successful actions.
- Confirmation dialog for issuing/revoking when consequences are significant.

Respect `prefers-reduced-motion`. Avoid animation that delays a professor's workflow.

## 11. Accessibility

Target WCAG 2.2 AA:
- Keyboard navigable menus, dialogs, tables and template editor.
- Visible focus indicators.
- Correct labels and accessible names.
- Semantic headings and landmarks.
- Contrast at least 4.5:1 for normal text.
- Status not communicated by colour alone.
- Announce batch progress and validation updates to assistive technology.
- Dialog focus trap and focus restoration.
- Provide accessible alternatives to drag-only template positioning (numeric coordinates and keyboard controls).

## 12. Print and certificate preview rules

The dashboard and the generated certificate are separate design systems:
- Dashboard follows the orange/neutral application UI.
- Certificate output preserves the institution-approved template design.
- Do not apply dashboard colours or UI cards to the official certificate.
- PDF preview must match final output.
- Preview watermark must never appear on an issued final PDF.
- Check actual print dimensions, margins and page orientation.

## 13. Design acceptance checklist

- [ ] The dashboard clearly prioritises Issue and Bulk Generate.
- [ ] The UI follows the defined token system.
- [ ] Professor only sees assigned laboratories.
- [ ] All data and metrics are real.
- [ ] Bulk wizard explains errors at row level.
- [ ] Template editor has mouse and keyboard/numeric positioning.
- [ ] Public verification is minimal and understandable.
- [ ] All statuses have text labels.
- [ ] Mobile and tablet layouts work.
- [ ] Loading, empty, error and success states exist.
- [ ] Accessibility and reduced-motion support are implemented.
- [ ] Official certificate artwork remains unchanged by dashboard styling.
