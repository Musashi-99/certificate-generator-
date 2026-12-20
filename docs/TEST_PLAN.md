# Test plan and evidence

Commands: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.

## Last run (2026-12-20, Windows 11, Node 24)
| Check | Result |
|---|---|
| Prettier, ESLint, TypeScript | pass |
| Vitest (unit + integration, real PostgreSQL and Redis) | 34 passed |
| Production build | pass (WebAssembly compiler, see README) |
| Playwright (Chromium, production build plus worker) | 5 passed |

## Acceptance scenarios
| Scenario | Evidence (`tests/e2e/acceptance.spec.ts`) |
|---|---|
| A Single issuance | Admin creates labs and programmes, uploads and configures a template, invites a professor; professor previews, issues, downloads; PDF text checked; public page shows Valid |
| B Bulk | 100 rows with 5 deliberate problems; 95 issued; ZIP holds 95; report lists 95 numbers |
| C Winter internship | Bulk rows and a downloaded PDF show "Winter Internship" and both dates |
| D Revocation | Reason required; public page shows Revoked without the reason; PDF still available to staff; audit entry |
| E Security | Unauthenticated 401, other laboratory 403, admin pages denied, unknown number, CSP present |

Retry safety is covered in `tests/integration/workflow.test.ts`: forced storage failure, retry, replay of an issued row, 93 rows giving 93 distinct certificates.

## Also covered
Upload type and safety checks, version immutability, idempotent issue, failed generation never verifying, printed-ink check for missing glyphs, script-font spacing, Bengali and Hindi names, wording paragraphs, QR decoding, Argon2id and one-time links, suspension, CSV formula injection, email failure isolation, rate limiting, axe WCAG 2.x A/AA checks, 390 px layout.

## Not tested
Scanning a printed certificate; a real SMTP server; batches above 100 rows; load; other browsers; manual screen-reader use; database restore; S3 beyond a put/get/stream/anonymous-denied check against SeaweedFS (run by hand).
