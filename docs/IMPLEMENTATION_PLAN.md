# Implementation plan

Single Next.js application plus a BullMQ worker, sharing services in `src/server`.

| Phase | Scope | Depends on | Exit check |
|---|---|---|---|
| 1 Foundation | Schema, migrations, sessions, roles, lab access, users, labs, audit, storage, app shell | Postgres, Redis | Role and lab permission tests |
| 2 Templates | Upload, versioning, editor, layout validation, preview | 1 | Saved layout drives the generator |
| 3 Single issuance | Numbering, QR, renderer, storage, history, download | 2 | Single issuance E2E |
| 4 Bulk | CSV/XLSX, mapping, validation, queue, retry, ZIP, reports | 3 | 100-row batch, retry creates no duplicates |
| 5 Verification | Public lookup, revocation, rate limits | 3 | Verification and revocation E2E |
| 6 Readiness | Email, health, headers, backups, deployment docs, CI | 1-5 | Checklist; institution approvals |

Actual progress and test evidence are recorded in `IMPLEMENTATION_STATUS.md`.
