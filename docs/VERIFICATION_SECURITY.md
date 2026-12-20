# Verification and security

## Numbers and QR
`LABCODE-YEAR-XXXXXXXX`, 8 characters from a 31-letter alphabet using a cryptographic random source, unique in the database. The QR holds only `APP_BASE_URL/verify/<number>`; the request Host header is never used.

## Public results
| Record | Shown |
|---|---|
| ISSUED | Valid certificate |
| REVOKED | Certificate revoked (date, not the reason) |
| PENDING, FAILED | Not a valid certificate |
| none | Certificate not found |
| database error | Temporarily unavailable |

Public fields: name, number, laboratory, programme, dates (can be hidden in Settings), issue date, institution.

## Controls
- Invitation only; Argon2id; 12-character minimum; one-time links (invite 72 h, reset 2 h) with the token in the URL fragment.
- Database sessions (12 h), httpOnly, SameSite=Lax, Secure on HTTPS; ended on suspension, role change or password reset.
- Server-side role and lab checks in the service layer. Professors see only what they issued.
- Origin check on every state-changing request; Zod validation; rate limits (fail closed if Redis is down).
- Uploads checked by content, size and pages; SVG external references rejected.
- Files are private; downloads go through authorised routes.
- Security headers and CSP (`script-src` still needs `'unsafe-inline'` for Next.js).
- Logs carry no passwords, tokens or student details.

## Limits to understand
- SHA-256 is an integrity check, **not** a digital signature.
- A forged PDF can carry a copied QR code. Verifiers must compare the name and details shown online with the document.
- Without `TRUST_PROXY=1` behind a trusted proxy, anonymous rate limits are shared by all visitors.
- Audit entries are not tamper-proof against someone with direct database access.

## Dependency advisories (`npm audit --omit=dev`, 2026-12-20)
`unzipper` and `uuid` are overridden to patched versions. Remaining, with no compatible fix at the time:
- `prisma` → `@prisma/config` → `effect`, `deepmerge-ts` (high): used by the Prisma command line reading this project's own configuration, not by request handling.
- `archiver`/`exceljs` → `glob`, `minimatch` (moderate): file-matching features this application does not call.

Re-check before deployment.

## Revocation
Only `ISSUED` can be revoked, with a reason; actor and time are recorded and audited. The record and PDF are kept. A replacement is a new issuance.
