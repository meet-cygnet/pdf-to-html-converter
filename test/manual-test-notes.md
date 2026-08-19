# Manual Verification Notes

No automated test harness is included (no PDF fixtures were available at authoring time). Verify the converter manually:

1. `npm install`
2. Pick a few representative PDFs to test with, e.g.:
   - A simple single-page text document (paragraphs, headings, bold/italic).
   - A document containing a table (borders, cell shading).
   - A document with a logo/photo image and/or a watermark.
   - A multi-page document, to confirm each page renders as its own container.
3. Run:
   ```bash
   node pdf-to-html.js path/to/sample.pdf path/to/sample.html
   ```
4. Open `sample.html` directly in a browser (double-click or drag into browser — no server needed) and compare side-by-side against the PDF opened in a PDF viewer.
5. Check the console output's "known limitations" report for that file, and confirm the flagged limitations correspond to visibly approximated/omitted content in the HTML (e.g., missing curved shapes, gray pattern fills).
6. Confirm the HTML file has no external references (no `<link>`, no `src="http..."`, no separate `.css`/`.js`/image files) — view page source and search for `src="` / `href="` to confirm all are `data:` URIs or absent.

## Things to specifically check per PDF type

- **Text position/alignment**: does each line/paragraph line up with the same location as in the PDF?
- **Font styling**: bold/italic sections should visually stand out (exact typeface will differ — this is expected, see README limitations).
- **Colors**: text and shape colors should closely match the PDF (RGB/CMYK/Gray colorspaces should all be handled; note any mismatches).
- **Tables/borders**: cell borders and shaded backgrounds should render as boxes in roughly correct positions.
- **Images/logos**: should appear in the correct position/size, embedded (view source to confirm `data:image/png;base64,...`).
- **Multi-page**: each page should be a separate `<div class="pdf-page">` with correct individual dimensions; scrolling shows pages stacked with a visible gap on-screen and clean page breaks when printed.
