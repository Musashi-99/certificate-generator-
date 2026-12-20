# Deployment

## Services
Web app, worker, PostgreSQL, Redis (with persistence), private S3-compatible bucket, TLS reverse proxy, SMTP (optional).

One image runs both processes:
```sh
docker build -t iedc-certificates .
docker run --env-file production.env iedc-certificates npm run db:deploy
docker run --env-file production.env -p 3100:3100 iedc-certificates
docker run --env-file production.env iedc-certificates npm run worker
```
`docker-compose.yml` is for development: its default passwords must not be used in production.

## Environment
| Variable | Required | Meaning |
|---|---|---|
| APP_BASE_URL | yes | Public HTTPS address; printed in every QR code, so choose it before issuing |
| DATABASE_URL | yes | PostgreSQL |
| REDIS_URL | yes | Queue and rate limits |
| STORAGE_DRIVER | yes | `s3` in production (`local` only with a persistent, backed-up volume shared by web and worker) |
| STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY | with s3 | Private bucket |
| SMTP_URL, EMAIL_FROM | no | Enables email |
| TRUST_PROXY | behind a proxy | `1` if the proxy overwrites X-Forwarded-For |
| APP_TIMEZONE, MAX_UPLOAD_MB, MAX_BATCH_ROWS, WORKER_CONCURRENCY | no | Defaults in `.env.example` |

Sessions are random database tokens, so no signing secret is needed.

## Steps
1. Provision services and secrets; block public access on the bucket.
2. `npm run db:deploy`.
3. `npm run bootstrap-admin -- --email … --name …` (refuses once an administrator exists).
4. Start web and worker. Check `/api/health` shows `database`, `queue`, `worker` true.
5. Create labs, programmes, template; issue a test certificate, scan it, revoke it.
6. Set up monitoring on `/api/health` and error-level log lines.

Do not run `npm run seed` in production (it refuses when `NODE_ENV=production`).

## Backup and restore
Back up the database and the bucket together; a record without its file cannot be downloaded.
```sh
pg_dump --format=custom "$DATABASE_URL" > certs-$(date +%F).dump
# restore into a new, empty database
pg_restore --no-owner --dbname "$NEW_DATABASE_URL" certs-YYYY-MM-DD.dump
```
Enable bucket versioning. Test a restore before go-live and periodically after. Redis holds only queue and limit data; the worker re-queues unfinished rows.

## Credential rotation
Replace the secret, restart web and worker, revoke the old one. To end all sessions, delete the rows of the `Session` table.

## Go-live checklist (none done yet)
- [ ] Institution approves artwork, wording, logos, seal and signatures
- [ ] Official lab codes, programme names and date format confirmed
- [ ] Public domain and TLS in place
- [ ] Privacy and retention policy agreed (spreadsheets are currently kept indefinitely)
- [ ] SMTP tested with a real mailbox
- [ ] Restore drill completed
- [ ] Printed QR scanned from paper
- [ ] Manual accessibility and security review
