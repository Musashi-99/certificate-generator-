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
