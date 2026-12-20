# API

All bodies are JSON unless noted. Every non-GET request must send `Origin` equal to `APP_BASE_URL`. Sign-in is the `cert_session` httpOnly cookie. Request schemas are the Zod schemas in each route or service file.

**Errors**: `{ "error": { "code", "message", "details?" } }` with 400 VALIDATION, 401 UNAUTHENTICATED/BAD_CREDENTIALS, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT/IN_PROGRESS, 413 TOO_LARGE, 422 RENDER, 429 RATE_LIMITED, 500, 503.

Roles: S = Super Administrator, L = Laboratory Administrator, U = any signed-in user (limited to own labs), P = public.

| Method and path | Role | Request → response | Rate limit |
|---|---|---|---|
| POST /api/auth/login | P | email, password → cookie | 10 per account / 15 min, plus per client |
| POST /api/auth/logout | P | → clears cookie | |
| POST /api/auth/forgot | P | email → `{emailEnabled}` (never reveals accounts) | 5 / 15 min |
| POST /api/auth/set-password | P | token, password (12+) | 20 / 15 min |
| POST /api/auth/password | U | current, password | 10 / 15 min |
| GET, POST /api/users | S | invite: name, email, role, labs[] → one-time link | |
| PATCH /api/users/:id | S | status?, role?, labs? | |
| POST /api/users/:id/link | S | → new invite or reset link | |
| GET /api/labs · POST /api/labs | U · S | name, code | |
| PATCH /api/labs/:id | S | name?, active? | |
| GET /api/programmes · POST | U · S,L | labId, name | |
| PATCH /api/programmes/:id | S,L | name?, active? | |
| GET /api/templates · POST (multipart file, labId, name) | U · S,L | | upload 30 / 10 min |
| GET, PATCH /api/templates/:id | U, S,L | layout on a draft; GET includes version history | |
| POST /api/templates/:id/action | S,L | activate (needs `institutionApproved`), archive, version, duplicate | |
| POST /api/templates/:id/preview | S,L | layout?, values? → PNG | 60 / min |
| GET /api/templates/:id/background | U | → PNG | |
| GET /api/certificates | U | q, labId, programmeId, status, from, to, issuedById, page | |
| POST /api/certificates | U | header `Idempotency-Key: <uuid>`; issue fields → id, number, status | 60 / min |
| POST /api/certificates/preview | U | issue fields → watermarked PNG, creates nothing | 60 / min |
| GET /api/certificates/:id | U | detail and history | |
| GET /api/certificates/:id/download | U | PDF (`?inline=1`) | |
| POST /api/certificates/:id/revoke | permitted | reason (5-500) | |
| POST /api/certificates/:id/email | U | queues delivery | 30 / 10 min |
| GET /api/batches · POST (multipart file, labId, templateId, programmeId?) | U | → batch id | upload 30 / 10 min |
| GET /api/batches/sample | U | `format=csv|xlsx`, templateId? | |
| GET /api/batches/:id | U | progress, columns, rows | |
| POST /api/batches/:id/action | U | validate (mapping), confirm (includeDuplicates, sendEmail), retry, cancel | 60 / min |
| GET /api/batches/:id/zip · /report | U | ZIP; `format`, `failures=1` | |
| GET /api/reports/certificates | U | same filters, `format=csv|xlsx` | |
| GET, PATCH /api/settings | S | institutionName, showDatesPublicly, supportContact | |
| GET /api/public/verify/:number | P | minimal result | 30 / min per client |
| GET /api/health | P | database, queue, worker booleans | |

Confirming a batch twice returns 409. Reusing an idempotency key with different details returns 409.
