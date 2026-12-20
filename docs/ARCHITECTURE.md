# Architecture

```
Browser (admin, professor, public verifier)
   |
Next.js App Router ── server pages ──┐
   |  route handlers (src/app/api)   │
   v                                 v
src/server/services  (all business rules and permission checks)
   |            |                 |
PostgreSQL   private storage    Redis (BullMQ queue, rate limits)
(Prisma)     (disk or S3)             |
                  ^             src/workers (bulk rows, email)
                  └── src/server/pdf (template pipeline, renderer)
```

| Path | Responsibility |
|---|---|
| `src/lib` | Pure helpers shared with the browser: dates, layout schema, certificate numbers |
| `src/server` | Sessions, authorisation, HTTP wrapper, storage, audit, rate limit, settings |
| `src/server/services` | Templates, certificates, batches, users, labs, verification, email, statistics |
| `src/server/pdf` | Upload sanitising, rendering, rasterising |

## Issuance flow
1. Validate input; check role, lab membership, template, programme and dates.
2. Insert a `PENDING` record with a random number and a unique idempotency key.
3. Take a 90-second lease on the record.
4. Render, validate, hash and store the PDF.
5. In one transaction set `ISSUED` and write the audit entry. On any error set `FAILED`.

Only `ISSUED` verifies as valid. A retry with the same key reuses the same record and number.

## Decisions that differ from TECH_STACK.md
| Decision | Reason |
|---|---|
| Own database sessions instead of Auth.js | Auth.js credential sign-in cannot use database sessions; suspension must end sessions immediately |
| Native `<dialog>` and small components instead of Radix/shadcn | Built-in focus handling; fewer dependencies |
| No TanStack Query | Only batch progress polls |
| pdf.js for previews | Preview is a picture of the real PDF, so it matches the final output |
| Latin/Greek/Cyrillic as text, other scripts as shaped outlines | `pdf-lib` loses glyph positioning for complex scripts |
| Fonts trimmed with HarfBuzz | `pdf-lib`'s own subsetting silently dropped glyphs |
| Sentry not wired in | Needs an institutional account; structured JSON logs and `/api/health` are provided |
