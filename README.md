# IDC | Color Lab Certificate Management

A web application for academic laboratories to issue, deliver and verify certificates. Professors issue single or bulk certificates from institution-approved templates. Every certificate has a unique number, a QR code, a database record and a public verification page.

## Features

- Single and bulk (CSV/XLSX) issuance, with preview and ZIP download
- Template editor: upload artwork, place fields, preview, approve, activate
- Public verification by QR code or certificate number
- Revocation with a recorded reason
- Roles for Super Administrators and professors, with per-lab access
- Audit log, rate limiting and private file storage
- Optional email delivery

## Tech stack

Next.js, React, TypeScript, Tailwind CSS, PostgreSQL (Prisma), Redis (BullMQ), pdf-lib. Files are stored on disk or in S3-compatible storage.

## Requirements

Node.js 22 or newer and Docker.

## Getting started

```sh
npm ci
cp .env.example .env
docker compose up -d db redis
npm run db:deploy
npx prisma generate
npm run seed        # optional: sample labs, programmes and a placeholder template
npm run bootstrap-admin -- --email you@example.edu --name "Your Name"
npm run dev         # http://localhost:3100
npm run worker      # second terminal; needed for bulk generation and email
```

Open the one-time link printed by `bootstrap-admin` to set the administrator password. There are no default accounts or passwords, and there is no public sign-up.

## Usage

**Set up (administrator)**

1. _Laboratories_: create each lab. The code (for example `IDC`) starts every certificate number.
2. _Programmes_: add activities such as Summer Internship.
3. _Templates_: upload artwork, place the fields, Save, Preview, tick the approval box and Activate. See [the template guide](docs/TEMPLATE_GUIDE.md).
4. _Professors & Access_: invite people and assign labs. Copy the one-time link to them if email is not configured.

**Issue one certificate**: _Issue Certificate_, fill in the form, Preview, Issue, Confirm, Download PDF.

**Issue many**: _Bulk Generate_, choose lab and template, upload CSV/XLSX, map columns, review every row, confirm, then download the ZIP and report. See [bulk generation](docs/BULK_GENERATION.md).

**Verify**: scan the QR code or enter the number at `/verify`. No sign-in is needed.

**Revoke**: open the certificate, choose _Revoke_, give a reason, review and confirm. Requires a Super Administrator or a "may revoke" assignment.

## Certificate artwork

Institution artwork and signatures are not part of this repository. Upload approved artwork in the template editor. `npm run import-iedc` works only if you have the IEDC artwork locally under `template/`. The institution must approve artwork, wording and signatures before any real use.

## Checks

```sh
npm run lint && npm run typecheck && npm run format:check
npm test            # unit and integration; needs the db and redis containers
npm run build && npm run test:e2e
```

Each test run creates its own new database and drops only that one.

## Project layout

| Path          | Contents                                     |
| ------------- | -------------------------------------------- |
| `src/app`     | Pages and API route handlers                 |
| `src/server`  | Sessions, permissions, services, PDF pipeline |
| `src/workers` | Bulk generation and email jobs               |
| `src/lib`     | Helpers shared with the browser              |
| `prisma`      | Schema, migrations and development seed      |
| `tests`       | Unit, integration and end-to-end tests       |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [API](docs/API_SPEC.md)
- [Verification and security](docs/VERIFICATION_SECURITY.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Test plan](docs/TEST_PLAN.md)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)

## Note for Windows

If Application Control blocks the native Next.js compiler, `scripts/next.mjs` falls back to the WebAssembly compiler automatically.
