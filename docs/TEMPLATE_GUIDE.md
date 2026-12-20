# Template guide

## Files
| Type | Notes |
|---|---|
| PDF | Preferred. One upright page, not password protected, 200-2000 pt. Scripts, forms and annotations are dropped |
| PNG, JPG | Becomes an 842 pt wide (landscape) or 595 pt wide (portrait) page. Use at least 2480 px width for print |
| SVG | Rasterised. Must be self-contained: no scripts, DOCTYPE or external links |

Artwork is never recoloured or redrawn. Supply signatures, seals and logos inside the artwork.

## Fields
Add from the list, then drag, resize, or type X, Y, width and height (points from the top-left). With a field focused, arrow keys move 1 pt (Shift: 10 pt) and Delete removes it.

Built in: student name, certificate number, programme, laboratory, from date, to date, issue date, QR code. *Department* and *Custom text* become inputs on the issue form and spreadsheet columns.

Activation requires student name, certificate number and a QR code of at least 50 pt.

**Paragraph** fields hold fixed wording with placeholders, for example `held from {start_date} to {end_date}`. Filled values can have their own colour. A placeholder that is not built in, such as `{branch}`, becomes a required input and a spreadsheet column.

## Text fitting
"Shrink to fit" lowers the size to the minimum; "Wrap" uses more lines if the box is tall enough. If text still does not fit, issuing fails with a message. Text is never allowed to overflow.

Fonts: Noto Sans, Noto Serif, Great Vibes, Open Sans; Noto Sans Bengali and Devanagari are used automatically. Characters no font covers are rejected. Add an institutional font in `src/server/pdf/fonts.ts` only if its licence permits embedding.

## The supplied IEM/UEM artwork
1. Run `npm run import-iedc` (creates laboratory `IEDC` and a draft with all fields placed).
2. Open it under Templates.
3. Preview with the longest real name and both programmes.
4. Print at actual size; check nothing overlaps wording or signatures and the QR scans.
5. Obtain institutional approval, then Activate.

## Versions
Active versions are read-only. *Create new version* makes a draft; activating it archives the previous one. Issued certificates keep their own layout snapshot.

## Uploading a ZIP or folder

Under Templates choose a ZIP, a folder, or several files at once. The system picks the template (HTML
with fields is preferred, then PDF, SVG, PNG, JPG; files in `source`, `sample` or `editor` folders
rank last) and keeps the CSS, image and font files it mentions. Everything else is ignored. If it picks
the wrong file, upload that file on its own. The supplied `IEDC_Certificate_System` folder can be
uploaded as it is. The total upload may be up to five times `MAX_UPLOAD_MB`.

## HTML templates

An HTML template may use CSS, image (PNG, JPG, SVG) and font (WOFF, WOFF2, TTF, OTF) files, referred
to by relative path (`fonts/name.woff2`). Scripts do not run and nothing is loaded from the internet.

`{{ placeholder }}` templates need no preparation: each becomes a field. `name` and `student_name` mean
the recipient, `cert_id` the certificate number (it replaces the whole line around it), and a sentence
containing placeholders becomes editable wording.

The page size comes from a CSS `@page { size: 960px 675px }` rule if there is one; otherwise it is A4
landscape (842 × 595 pt, or 1123 × 794 CSS px). You can also set it, in points:

```html
<meta name="certificate-size" content="595x842">
```

Mark each value to be filled in with `data-field`, and give the element a width and height:

```html
<div data-field="recipient_name" style="position:absolute; top:300px; left:160px; width:800px; height:60px">Name</div>
<div data-field="qr_code" style="position:absolute; top:620px; left:940px; width:130px; height:130px"></div>
```

The element's position, size, colour, alignment and font size become the field. Its own text is not
printed. Field names are `recipient_name`, `certificate_number`, `programme_name`, `laboratory_name`,
`start_date`, `end_date`, `issue_date`, `qr_code`, or your own (asked for when issuing).

Optional attributes: `data-label`, `data-font` (`sans`, `serif`, `script`, `open-sans`),
`data-wrap`, `data-required`, `data-date-format`, and `data-text` for wording such as
`data-text="from {start_date} to {end_date}"`.

An activated template needs `recipient_name` and `certificate_number`; `qr_code` only if its QR
setting is Enabled. To change an HTML template, use **Replace file** on the template page; assets you
do not upload again are carried over.
