# Feature gap analysis: templates, optional QR, public verification

State before this work, what changed, and what is still limited.

## Already implemented (unchanged)

- Several templates per laboratory, uploaded as PDF, PNG, JPG or SVG
- Draft editing, field mapping, duplicate, archive, version history, watermarked preview
- Professors see only active templates of their laboratories
- Issued certificates keep their own layout snapshot and stored PDF
- `/verify`, `/verify/[certificateNumber]` and `/api/public/verify/[number]`, rate limited
- Public results expose approved fields only; revoked certificates show Revoked at the same URL
- Individual and bulk issuance

## Partially implemented, now completed

| Requirement | Before | Change |
|---|---|---|
| Template assignment | Laboratory only | Optional programme restriction, enforced on preview, issue and bulk |
| Activate, deactivate | Activate and archive | Deactivate (`INACTIVE`) and reactivate |
| QR code | Required on every active template | Institution default, template setting, per issue or batch override, permission for professors |
| Verification URL | Printed in the QR only | Shown on the certificate page; copy buttons on lists, issue result and batch rows |
| Pending or failed state | "Not a valid certificate" | Same state, wording now says pending or could not be generated |

## Previously missing, now added

- HTML templates with CSS, image and font assets (`docs/TEMPLATE_GUIDE.md`)
- Uploading a new file as the next version of a template
- Downloading a template's source and assets
- Template list filters by laboratory and programme
- Verification activity page (no visitor details stored)

## Data model changes

Migration `20261220180000_templates_qr_activity`, additive only:

- `Template`: `programmeId`, `qrEnabled` (null follows the default), `assetReferences`, status `INACTIVE`
- `Certificate.qrEnabled` (existing rows: true), `Batch.qrEnabled`
- `VerificationEvent`
- Settings `qrDefault` (on) and `professorsMayChooseQr` (off)

Not duplicated: "active" is `status`, `layoutJson` is `layout`, the HTML source is kept in file
storage (`sourceKey`), and the verification URL is derived from `APP_BASE_URL` and the certificate
number. Changing `APP_BASE_URL` therefore changes the links, but not QR codes already printed.

## Limits

- Fonts uploaded with an HTML template apply to its fixed artwork. Filled-in values use the four
  certificate fonts (sans, serif, script, open-sans).
- QR position and size are set in the layout editor (or by the HTML element), so changing them needs
  a new template version. Visibility is the QR setting.
- A QR code cannot be added to a template that has no QR position.
- Artwork such as a "Scan to verify" caption is part of the background and stays when QR is off.
- HTML templates need Chromium on the web server (`npx playwright-core install --with-deps chromium`;
  the Dockerfile does this).
- Verification events are not pruned.
