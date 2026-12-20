# Implementation status (2026-12-20)

## Working and tested
Invitation-only accounts and roles; laboratories, programmes and assignments; template upload, editor (drag, numeric, keyboard, undo/redo, wording paragraphs), versions, approval-gated activation; preview; single issue; CSV/XLSX bulk with mapping, validation, queue, retry, cancel, ZIP and reports; public verification; revocation; audit log; dashboards from database queries; CSV/XLSX export; settings; health check.

## Built, only partly tested
| Item | State |
|---|---|
| Email delivery | Tested with a non-sending transport only |
| S3 storage | Checked by hand against SeaweedFS |
| Password reset by email, forgot-password page | Needs SMTP to exercise |
| Cancel a running batch; template duplicate and archive; laboratory administrator screens | Implemented, little or no automated coverage |
| Dockerfile | Image built before the wording-paragraph changes; containers never run |
| CI workflow | Written, never run |

## Not done
- Sentry or other monitoring service (structured logs and `/api/health` only).
- Automatic retention or deletion of uploaded spreadsheets.
- Uploading custom fonts from the application; letter spacing and italics in the editor.
- Notifications centre and global search (the header shows a failed-row count).
- Digital signatures (only a SHA-256 integrity digest).

## Supplied IEM/UEM artwork
`npm run import-iedc` adds it as a **draft** under laboratory `IEDC`. Differences from the supplied HTML:
- The reference `CST/IEDC/Internship/<season>/<serial>` is replaced by the system's random certificate number, which is what verification looks up. Sequential public serials were ruled out by the specification.
- A QR code is added in the left margin beside the wording.
- Body text is drawn by the PDF renderer with Open Sans; line breaks can differ slightly.
- Each PDF is about 3 MB because the background is kept lossless. The supplier notes it is upscaled from a 960 px original: ask for high-resolution artwork.

## Blocked on the institution
Approval of artwork, wording and signatures; public domain; SMTP; retention policy; confirmation of lab codes. See the go-live checklist in `DEPLOYMENT.md`.

## Production readiness
**Not ready for production issuance** until the blocked items and the checklist are complete.
