# TECH_STACK.md — IDC | Color Lab Certificate Management System

**Document purpose:** End-to-end technical architecture, technology choices, services, data model, processing flows, security, deployment and engineering standards.

## 1. Architecture summary

Build a secure, modular web application with:
- Next.js web application for administrator, professor and public verifier experiences.
- PostgreSQL as the source of truth.
- Prisma ORM and versioned migrations.
- Private object storage for templates and issued PDFs.
- A PDF rendering module that overlays configured fields and QR codes onto approved templates.
- A background worker/queue for bulk generation and email delivery.
- Public database-backed certificate verification.
- Audit logging for sensitive actions.

### Recommended high-level architecture

```text
Browser
 ├── Admin workspace
 ├── Professor workspace
 └── Public verification
          |
          v
Next.js App Router (UI + server/API layer)
 ├── Authentication & authorisation
 ├── Template management
 ├── Certificate issuance
 ├── Bulk batch orchestration
 ├── Verification endpoints
 └── Reporting
       |             |                |
       v             v                v
 PostgreSQL     Private object     Background queue
 (Prisma)       storage            (Redis + BullMQ)
                    ^                    |
                    |                    v
             PDF rendering <------ Worker process
                    |
                    v
             Generated PDF + QR
```

## 2. Technology decisions

Choose current stable, maintained versions at implementation time. Pin versions in the lockfile and review security advisories before deployment.

| Layer | Recommended technology | Responsibility |
|---|---|---|
| Language | TypeScript | Shared type-safe application code |
| Frontend | Next.js App Router + React | Admin, professor and public UI |
| Styling | Tailwind CSS | Design tokens and responsive layouts |
| UI primitives | Radix UI or shadcn/ui | Accessible dialogs, menus, forms |
| Icons | Lucide React | Consistent interface icons |
| Forms | React Hook Form | Form state and validation |
| Schemas | Zod | Shared client/server validation |
| Server state | TanStack Query where needed | Caching, refetching and mutation state |
| Charts | Recharts | Dashboard analytics |
| Database | PostgreSQL | Users, labs, templates, certificates, batches |
| ORM | Prisma | Queries, schema and migrations |
| Authentication | Auth.js / NextAuth or institution SSO | Secure sessions and identity |
| Password hashing | Argon2id | Password storage if credentials are used |
| PDF | pdf-lib + @pdf-lib/fontkit | PDF background, text, fonts and QR placement |
| Image processing | Sharp | Image conversion/resizing |
| SVG rendering | Controlled SVG-to-PDF pipeline | Safe SVG template support |
| QR | `qrcode` | QR image generation |
| CSV/XLSX | Maintained parser such as ExcelJS or reviewed alternatives | Spreadsheet ingestion and reports |
| Queue | Redis + BullMQ | Bulk generation and email jobs |
| Storage | S3-compatible private object storage | Templates, PDFs, batch uploads |
| Email | Institution SMTP or Resend | Certificate delivery |
| Testing | Vitest + Playwright | Unit, integration and browser E2E |
| Monitoring | Sentry + structured logs | Error and performance monitoring |
| Deployment | Docker-compatible platform | App and worker deployment |
| CI | GitHub Actions | Lint, typecheck, test, build, dependency audit |

**Avoid blindly adopting the old Vura dependency versions.** Audit package health, current maintenance, licensing and vulnerabilities before choosing exact versions.

## 3. Application structure

Suggested monorepo or single repository layout:

```text
src/
  app/
    (auth)/
      login/
      forgot-password/
    (workspace)/
      layout.tsx
      dashboard/
      issue/
      bulk/
      certificates/
      batches/
      templates/
      laboratories/
      programmes/
      professors/
      reports/
      audit-logs/
      settings/
    verify/
      page.tsx
      [certificateNumber]/
        page.tsx
    api/
      auth/
      admin/
      labs/
      templates/
      certificates/
      batches/
      public/
  components/
    layout/
    dashboard/
    forms/
    tables/
    template-editor/
    certificate/
    batch/
    verification/
    ui/
  lib/
    auth/
    authz/
    db/
    storage/
    pdf/
    qr/
    certificates/
    batches/
    validation/
    email/
    audit/
    dates/
    rate-limit/
  server/
    services/
    repositories/
    jobs/
  workers/
    batch-worker.ts
    email-worker.ts
  types/
  styles/
prisma/
  schema.prisma
  migrations/
  seed.ts
public/
docs/
tests/
  unit/
  integration/
  e2e/
```

Keep route handlers thin. Put business logic in testable server-side services. Do not place the entire certificate generator or batch workflow in a large page component.

## 4. Database architecture

PostgreSQL is the authoritative record store. Use Prisma migrations committed to source control.

### Core entities

| Model | Purpose |
|---|---|
| User | Administrator/professor identity and status |
| Lab | IDC, Color Lab and other authorised units |
| ProfessorLab | Many-to-many assignment between professors and labs |
| Programme | Internship/workshop/course options per lab |
| Template | Uploaded artwork, version and saved field layout |
| Certificate | Issued certificate record and lifecycle state |
| Batch | Bulk-generation job metadata |
| BatchRow | Per-spreadsheet-row validation and generation result |
| AuditLog | Immutable history of sensitive operations |
| EmailDelivery | Optional email attempt and delivery status |
| Session / AuthAccount | Auth provider data as required |

### Important database rules

- Unique index on `User.email`.
- Unique index on `Lab.code`.
- Unique index on `Certificate.certificateNumber`.
- Unique index on `BatchRow.idempotencyKey` where applicable.
- Foreign keys for all ownership and relationships.
- Index certificates by lab, status, issue date, certificate number and student name as query patterns require.
- Store template version and layout snapshot on certificate issuance.
- Store PDF object key and SHA-256 digest.
- Use transactions when issuing records and changing statuses.
- Do not permanently delete issued certificates through ordinary application actions.

### Certificate status enum

```text
PENDING
ISSUED
FAILED
REVOKED
```

Only `ISSUED` is valid for public verification. Pending, failed and revoked records must never show as valid.

## 5. Authentication and authorisation

Use invitation-only access by default.

Roles:
- `SUPER_ADMIN`
- `LAB_ADMIN` (optional)
- `PROFESSOR`

Public verifier has no account.

Implement:
- Secure session cookies.
- Password hashing with Argon2id if password authentication is used.
- Institutional SSO if available.
- Email verification and secure password reset.
- Session invalidation on suspension/password reset as appropriate.
- Server-side role checks.
- Server-side lab membership checks on every protected resource and mutation.

Suggested helpers:
- `requireAuthenticatedUser()`
- `requireRole([...])`
- `requireLabAccess(labId)`
- `requireCertificateAccess(certificateId)`

Never rely on client-side route hiding. Never include static default secrets, test passwords or developer-owned domains in production configuration.

## 6. Template and PDF rendering architecture

### Template storage
- Store uploaded PDF/image/SVG source in private object storage.
- Store metadata and field layout JSON in PostgreSQL.
- Keep versioned template records.
- Use an immutable template/layout snapshot for each issued certificate.

### Rendering pipeline
1. Load approved template asset.
2. Validate its type, size and page dimensions.
3. Load saved layout JSON.
4. Create PDF background from source PDF or converted image/SVG.
5. Embed approved fonts.
6. Render dynamic fields.
7. Generate QR pointing to canonical verification URL.
8. Render certificate number.
9. Validate output and page dimensions.
10. Calculate SHA-256.
11. Store final PDF privately.
12. Update certificate status to `ISSUED` only after successful storage.

### Rendering considerations
- Use `pdf-lib` and `@pdf-lib/fontkit` if the chosen version supports required fonts and output.
- Test Bengali, Hindi and other required Unicode scripts. Complex shaping may need a different renderer; do not assume all PDF libraries handle every script correctly.
- Use approved TTF/OTF fonts with proper embedding rights.
- Auto-fit long names to a configured maximum width.
- Handle wrapping and line-height explicitly.
- Keep all field positions within page bounds.
- Never trust field coordinates supplied by an untrusted client without validation.
- Generate preview output separately and watermark it.
- Never put preview watermarks on final issued PDFs.

## 7. Certificate ID and QR architecture

Suggested ID:

```text
IDC-2026-7KQ4M9XD
CLR-2026-8P2N6RWT
```

Generate random characters server-side using a cryptographically secure random source. Enforce a unique database constraint and retry on collision.

Canonical QR destination:

```text
https://certificates.example.edu/verify/IDC-2026-7KQ4M9XD
```

Use a configured `APP_BASE_URL`, never an incoming Host header. QR contains a URL/identifier only. Verification always queries PostgreSQL.

## 8. Bulk generation architecture

### Upload and validation
- Accept CSV and XLSX.
- Validate file signature/type, size and row count.
- Parse in a controlled server/worker process.
- Map columns to defined certificate fields.
- Convert spreadsheet serial dates explicitly.
- Validate every row before issuance.
- Produce row-level error codes and safe messages.
- Store original upload privately only for the required retention period.

### Job processing
Use Redis + BullMQ or a managed job queue.

Suggested jobs:
- `validate-batch`
- `generate-certificate-row`
- `retry-certificate-row`
- `build-batch-zip`
- `send-certificate-email`

Use bounded concurrency and job retries with exponential backoff for transient errors. Do not retry permanent validation failures automatically.

### Idempotency
A batch row must not create duplicate certificates when a worker restarts or a retry is requested. Use:
- Stable batch ID.
- Stable row key.
- Unique idempotency key.
- Transactional state changes.
- Unique certificate ID constraint.
- Explicit retry policy.

### Batch output
- ZIP of successful PDFs.
- CSV/XLSX report.
- Failure report.
- Batch summary and progress state.

Do not load an unbounded number of generated PDFs into memory. Stream ZIP creation or use temporary object storage.

## 9. Storage

Use private S3-compatible object storage in production.

Suggested key structure:

```text
templates/{labId}/{templateId}/v{version}/source.pdf
batches/{batchId}/source-upload.xlsx
certificates/{labCode}/{year}/{certificateNumber}.pdf
exports/{batchId}/certificates.zip
reports/{batchId}/results.csv
```

Rules:
- Bucket must not be public.
- Use authenticated download endpoints or short-lived signed URLs.
- Validate object ownership before serving.
- Avoid user-controlled raw object keys.
- Use lifecycle policies for temporary uploads and exports.
- Local filesystem storage is for local development only unless persistent storage and backup are explicitly configured.

## 10. Email

Email delivery is optional and must be decoupled from issuance.

- Send only to validated, reviewed recipient addresses.
- Use institution-approved email identity.
- Escape all user-controlled email content.
- Track queued, sent, failed and retry states.
- Use provider message IDs where available.
- Decide whether to attach PDF or send a short-lived secure download link.
- A failed email must not change an issued certificate to failed or revoked.

## 11. API design

Use versioned, validated route handlers or a documented equivalent.

Main endpoint groups:
- Authentication and account administration.
- Laboratories and programmes.
- Templates and template previews.
- Single certificate preview and issue.
- Certificate history and download.
- Batch upload, validation, confirmation, progress, retry and exports.
- Public certificate verification.
- Revocation and audit history.

For each endpoint define:
- HTTP method and path.
- Request schema.
- Response schema.
- Auth requirement.
- Role/lab permission.
- Validation errors.
- Rate limits.
- Idempotency behaviour where relevant.

Never expose internal stack traces in API responses.

## 12. Security and privacy

- No public account registration by default.
- Environment-based secrets only.
- Zod or equivalent validation at all trust boundaries.
- Role and lab authorisation on server.
- Rate limits for login, uploads and public verification.
- File upload restrictions and content inspection.
- Private object storage.
- CSRF protection as appropriate.
- Secure headers and TLS.
- Avoid SSRF by not fetching arbitrary user-supplied URLs.
- Prevent CSV formula injection in exported files.
- Escape HTML email content.
- Audit issuance, revocation, template changes and permission changes.
- Minimise public verification data.
- Define retention for spreadsheets and temporary exports.
- Do not log credentials, tokens or private certificate contents.

A SHA-256 hash helps detect file changes when compared with the stored digest, but it is not a cryptographic digital signature. If digital signing is required, implement a separately reviewed signing and key-management design.

## 13. Observability and operations

- Structured JSON logs with request/job correlation IDs.
- Error monitoring (e.g. Sentry).
- Health endpoint for app and worker.
- Database connection and queue health checks.
- Metrics for batch duration, success/failure, PDF render errors and email delivery.
- Alerts for repeated worker failures and storage/database outages.
- Automated database backups.
- Periodic restore tests.
- Documented incident and credential rotation process.

Do not log personal student details unnecessarily.

## 14. Testing strategy

### Unit tests
- Certificate number generation.
- Date parsing and formatting.
- Spreadsheet mapping.
- Template layout validation.
- Auto-fit calculations.
- QR URL construction.
- Permission helper functions.

### Integration tests
- Database issuance transaction.
- PDF generation and storage.
- Batch row idempotency.
- Revocation.
- Public verification states.
- Private download permissions.
- Email status isolation from certificate status.

### End-to-end tests
1. Admin creates lab and invites professor.
2. Admin uploads template and configures fields.
3. Professor issues one certificate.
4. Professor uploads a 100-row spreadsheet with valid and invalid rows.
5. Batch completes with correct totals and downloads.
6. QR verification returns correct record.
7. Revocation changes public status while preserving history.
8. Cross-lab access is denied.
9. Unauthenticated issue/download is denied.

Run:
- Formatter.
- ESLint.
- TypeScript type check.
- Unit and integration tests.
- Playwright E2E.
- Dependency vulnerability audit.
- Production build.

## 15. Deployment

Production services:
- Next.js web service.
- Background worker service.
- PostgreSQL database.
- Redis/queue service.
- Private object storage.
- Email provider.
- Monitoring/error reporting.

Required environment variable examples:

```dotenv
NODE_ENV=production
APP_BASE_URL=https://certificates.example.edu
DATABASE_URL=
AUTH_SECRET=
AUTH_TRUST_HOST=true
REDIS_URL=
STORAGE_ENDPOINT=
STORAGE_REGION=
STORAGE_BUCKET=
STORAGE_ACCESS_KEY_ID=
STORAGE_SECRET_ACCESS_KEY=
EMAIL_FROM=
EMAIL_PROVIDER_API_KEY=
SENTRY_DSN=
```

Use provider-specific variables only as required. Never commit real secrets. Keep `.env.example` placeholders only.

Deployment sequence:
1. Provision services and secrets.
2. Run database migrations.
3. Seed initial laboratory/programme configuration.
4. Create the first administrator through a secure one-time bootstrap process.
5. Deploy web application and worker.
6. Verify storage and email.
7. Run smoke tests.
8. Test public verification using a non-production certificate.
9. Confirm backups and restore procedure.
10. Enable production issuance only after institutional approval.

## 16. Engineering milestones

### Milestone 1 — Foundation
Authentication, roles, labs, database, migrations, audit logging, private storage.

### Milestone 2 — Templates
Upload, versioning, visual editor, field layout persistence, preview.

### Milestone 3 — Single issuance
Issue form, PDF rendering, unique ID, QR, storage, history and download.

### Milestone 4 — Bulk
CSV/XLSX, mapping, validation, queue, progress, retries, ZIP and reports.

### Milestone 5 — Verification and revocation
Public search, QR lookup, valid/revoked/not-found/unavailable states, audit trail.

### Milestone 6 — Production hardening
Email, monitoring, backups, accessibility, security review, deployment and acceptance tests.

## 17. Definition of done

The system is ready only when:
- An authorised professor can issue one certificate using a saved template.
- An authorised professor can bulk issue certificates from CSV/XLSX.
- Each successful record has a unique certificate number and QR code.
- Each PDF preserves the approved design and displays correct data.
- Batch retries do not duplicate issued records.
- Public verification queries the database and reports accurate status.
- Revocation preserves the record and updates the public result.
- Cross-laboratory access is blocked.
- Private PDFs cannot be downloaded by unauthorised users.
- All acceptance tests pass and deployment/backup procedures are documented.
