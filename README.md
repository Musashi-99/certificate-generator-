# IEDC Lab Certificate Management

A web application for IEDC Lab at the University of Engineering and Management Kolkata. Professors issue single or bulk certificates from approved templates. Every certificate has a unique number, a QR code, a database record and a public verification page.

![Sign in](docs/images/login.png)

## Screens

| Overview | Make certificates |
| --- | --- |
| ![Dashboard](docs/images/dashboard.png) | ![Make certificates](docs/images/make.png) |

| Issue one certificate | Template library |
| --- | --- |
| ![Issue certificate](docs/images/issue.png) | ![Templates](docs/images/templates.png) |

| Bulk generate | Certificates |
| --- | --- |
| ![Bulk generate](docs/images/bulk.png) | ![Certificates](docs/images/certificates.png) |

| Public verification | Valid certificate |
| --- | --- |
| ![Verify](docs/images/verify.png) | ![Valid certificate](docs/images/verify-result.png) |

## Institution

IEDC Lab (Innovation and Entrepreneurship Development Cell) of the Department of CST, CSIT, CSE (Cybersecurity) and CSE (Networks), University of Engineering and Management (UEM) Kolkata.

Certificate signatories:

| Name | Role |
| --- | --- |
| Prof. (Dr.) Rajiv Ganguly | Dean (Science), UEMK |
| Prof. (Dr.) Maumita Chakraborty | Professor & Head, Dept. of CST/CSIT/CSE(CS)/CSE(NW) |
| Prof. (Dr.) Subhalaxmi Chakraborty | Professor & Asst. Head, Dept. of CST/CSIT/CSE(CS)/CSE(NW) |

## Features

- Make certificates from a name list, or issue one student with preview
- Bulk CSV/XLSX issuance, ZIP download and batch reports
- Template editor: upload artwork, place fields, preview, approve, activate
- Public verification by QR code or certificate number
- Revocation with a recorded reason
- Roles for Super Administrators and professors, with per-lab access
- Audit log, verification activity, rate limiting and private file storage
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
npm run seed
npm run bootstrap-admin -- --email you@example.edu --name "Your Name"
npm run dev
npm run worker
```

Open [http://localhost:3100](http://localhost:3100). Open the one-time link printed by `bootstrap-admin` to set the administrator password. Alternatively, `npm run default-admin` creates a Super Administrator with ID `admin` and password `12345678`; change both under Account settings right after the first sign-in, and do not leave them on a server others can reach. No account is created automatically, and there is no public sign-up.

`npm run worker` is needed in a second terminal for bulk generation and email.

## Usage

**Set up (administrator)**

1. **Laboratories**: create each lab. The code (for example `IEDC`) starts every certificate number.
2. **Programmes**: add activities such as Summer Internship.
3. **Templates**: upload artwork, place the fields, Save, Preview, tick the approval box and Activate. See [the template guide](docs/TEMPLATE_GUIDE.md).
4. **Professors & Access**: invite people and assign labs. Copy the one-time link to them if email is not configured.

**Make certificates**: open **Make Certificates**, pick a template, paste names, then generate.

**Issue one certificate**: **Issue Certificate**, fill in the form, Preview, Issue, Confirm, Download PDF.

**Issue many**: **Bulk Generate**, choose lab and template, upload CSV/XLSX, map columns, review every row, confirm, then download the ZIP and report. See [bulk generation](docs/BULK_GENERATION.md).

**Verify**: scan the QR code or enter the number at `/verify`. No sign-in is needed.

**Revoke**: open the certificate, choose **Revoke**, give a reason, review and confirm. Requires a Super Administrator or a "may revoke" assignment.

## Certificate artwork

Institution artwork and signatures are not part of this repository. Upload approved artwork in the template editor. `npm run import-iedc` works only if you have the IEDC artwork locally under `template/`. The institution must approve artwork, wording and signatures before any real use.

## Checks

```sh
npm run lint && npm run typecheck && npm run format:check
npm test
npm run build && npm run test:e2e
```

Each test run creates its own new database and drops only that one.

## Project layout

| Path | Contents |
| --- | --- |
| `src/app` | Pages and API route handlers |
| `src/server` | Sessions, permissions, services, PDF pipeline |
| `src/workers` | Bulk generation and email jobs |
| `src/lib` | Helpers shared with the browser |
| `prisma` | Schema, migrations and development seed |
| `tests` | Unit, integration and end-to-end tests |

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
