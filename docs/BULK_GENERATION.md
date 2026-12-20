# Bulk generation

## File
CSV (UTF-8) or XLSX (first sheet). First row is headings. Limits: `MAX_UPLOAD_MB` (10), `MAX_BATCH_ROWS` (1000), 50 columns.

```
student_name,student_email,programme_name,start_date,end_date
Example Student,student@example.edu,Summer Internship,2026-05-18,2026-07-31
```
Dates: `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, Excel dates or serial numbers. Day comes first. A default programme can replace the programme column.

## Validation
Each row is VALID, INVALID (with reasons) or DUPLICATE (same name, email, programme and dates as an earlier row or an issued certificate). No row is dropped. Duplicates are generated only if you tick the box.

## Processing
One queue job per row, `WORKER_CONCURRENCY` at a time (3). Transient errors retry with exponential backoff, up to 6 attempts; data errors fail at once.

Batch: UPLOADED → VALIDATING → READY → PROCESSING → COMPLETED, COMPLETED_WITH_ERRORS, FAILED or CANCELLED.

## No duplicates
Each row has a permanent idempotency key with a unique constraint on the certificate. A restart or retry finds the existing record. On start, and whenever the queue is empty, the worker re-queues rows still waiting.

## Outputs
ZIP of currently valid PDFs (revoked ones are excluded), streamed one file at a time; results CSV/XLSX; failure report. Exported cells are protected against formula injection.

Cancelling stops waiting rows. Certificates already issued stay valid; revoke them individually if required.
