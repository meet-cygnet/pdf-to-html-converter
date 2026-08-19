# pdf-to-html-converter

Converts PDF files into a single, self-contained **HTML + CSS only** file (no SVG, no rasterized page images). Text, simple vector shapes (rectangles/lines/borders/backgrounds/table grids), and embedded raster images (logos/photos/icons) are reconstructed as absolutely-positioned HTML elements that visually match the original PDF layout as closely as plain HTML/CSS allows.

## Why this approach

The converter uses [`pdfjs-dist`](https://www.npmjs.com/package/pdfjs-dist) (Mozilla's PDF engine) directly in Node — a pure JavaScript dependency, **no external binaries** (no Poppler, no ImageMagick, no system fonts required).

For each page it does a single pass over the PDF's low-level operator list (the decoded sequence of drawing instructions) while tracking the graphics state (current transform matrix, fill/stroke color, line width):

- **Text** — `page.getTextContent()` gives each text run's exact position (via its transform matrix), font, and size. The operator list is walked in parallel to capture the fill color active at each `showText` call, so every run of text keeps its original color.
- **Shapes** — rectangles and straight lines drawn with `re`/`f`/`S`/`B` operators are converted into absolutely-positioned `<div>` elements styled with `background-color`/`border`. This covers the vast majority of table borders, cell backgrounds, dividers, and boxed sections found in real documents.
- **Images** — embedded raster images (photos, logos, icons) are decoded from the PDF, re-encoded as PNG, and embedded directly as base64 `data:` URIs inside `<img>` tags. This is the one case where actual image bytes are unavoidable — a real photograph cannot be reproduced with CSS alone.
- **Everything else stays HTML/CSS** — no SVG output, no page screenshots. The final file only ever contains `<div>`, `<span>`, `<img>` (base64), and a single embedded `<style>` block.

## Known Limitations

This tool **does not claim pixel-perfect conversion**. The following PDF features cannot be fully represented using plain HTML/CSS and are approximated or explicitly reported instead of being silently misrendered:

- **Complex vector graphics** — bezier curves, non-rectangular paths, gradients/shadings beyond a flat fill, tiling/pattern fills, and clipping masks are approximated (flat gray fill) or omitted, and reported in the "known limitations" list printed after conversion.
- **Rotated/skewed shapes** — only axis-aligned rectangles/lines are converted to CSS boxes; rotated vector shapes are omitted.
- **Embedded/custom fonts** — glyphs are not extracted; text is rendered with the closest web-safe CSS font stack (serif/sans-serif/monospace + best-effort bold/italic detection), so exact glyph shapes, kerning, and ligatures will differ from the original font.
- **Blend modes & transparency groups** — not modeled beyond basic solid colors.
- **Form fields, annotations, embedded JavaScript** — not extracted or made interactive.
- **Scanned / image-only PDFs** — there is no real text layer to extract; such pages will only show whatever raster images they contain (no OCR is performed).
- **Text/color ordering edge cases** — text color is matched to text runs by content-stream order; unusual content streams (heavy marked-content reordering) may rarely mis-assign a color to a run.

Every conversion run prints a **limitations report** listing exactly what was approximated or skipped for that specific PDF.

## Installation

```bash
npm install
```

Requires Node.js 16+. No system/OS-level dependencies (no Poppler, no Ghostscript, no native `canvas` package) are needed.

## Usage

```bash
node pdf-to-html.js input.pdf output.html
```

Example:

```bash
node pdf-to-html.js examples/sample.pdf examples/sample.html
```

Open `output.html` directly in any browser — it is fully self-contained (all CSS and images are inlined).

On completion the CLI prints the page count, output file size, and any known limitations detected for that specific file, e.g.:

```
Converted 3 page(s) -> C:\...\output.html (48213 bytes)

Known limitations for this conversion:
  - Rotated or curved vector shapes were approximated or omitted (not representable in plain CSS boxes).
  - Pattern/shading fills are approximated with a flat gray fill.
```

## Project Structure

```
pdf-to-html-converter/
├── package.json
├── README.md
├── pdf-to-html.js          # CLI entry point
├── src/
│   ├── pdfLoader.js        # loads/validates the PDF via pdfjs-dist
│   ├── contentExtractor.js # walks the operator list: text colors, shapes, images
│   ├── textExtractor.js    # merges getTextContent() with extracted colors/fonts
│   ├── imageExtractor.js   # decodes embedded raster images to base64 PNG (pngjs)
│   ├── fontMapper.js       # maps PDF fonts to web-safe CSS font stacks
│   ├── geometry.js         # small 2D affine-matrix helper functions
│   ├── htmlBuilder.js      # assembles the final self-contained HTML document
│   └── errors.js           # custom error classes
└── test/
    └── manual-test-notes.md
```

## Error Handling

The CLI reports clear, specific errors for:

- Missing or non-PDF input file
- Password-protected/encrypted PDFs
- Corrupt/malformed PDF data
- Zero-page PDFs
- Non-existent output directory / write failures
- Individual pages/images/fonts that fail to extract (conversion continues for the rest of the document; the failure is listed in the limitations report rather than aborting the whole run)

## Example

Place any PDF in `examples/` and run:

```bash
node pdf-to-html.js examples/sample.pdf examples/sample.html
```

then open `examples/sample.html` in a browser to compare against the original PDF.
