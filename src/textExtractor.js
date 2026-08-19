'use strict';

const { compose, applyToPoint } = require('./geometry');
const { resolveFont } = require('./fontMapper');

/**
 * Combines pdfjs `getTextContent()` output with the ordered fill-color
 * array collected from the operator list to produce absolutely-positioned
 * text runs ready for HTML/CSS rendering.
 *
 * Color-to-text zipping is a best-effort heuristic: it assumes the
 * `showText`/`showSpacedText` operators occur in the same order as the
 * text items returned by `getTextContent()`. This holds for the vast
 * majority of real-world PDFs; pathological content streams (heavy use of
 * marked content re-ordering, uncommon clipping tricks) may cause a color
 * mismatch on a subset of text, which is an accepted approximation.
 */
async function extractPageText(page, viewport, textFillColors) {
  const textContent = await page.getTextContent();
  const runs = [];
  let colorIndex = 0;

  for (const item of textContent.items) {
    // Each text item generally corresponds to one showText/showSpacedText
    // operator in the content stream, so advance the color pointer
    // unconditionally to keep the two sequences aligned, even for
    // whitespace-only items we choose not to render.
    const color = textFillColors[colorIndex] || 'rgb(0, 0, 0)';
    colorIndex++;

    if (!item.str || item.str.trim() === '') {
      continue;
    }

    const tx = compose(viewport.transform, item.transform);
    const angle = Math.atan2(tx[1], tx[0]);
    const fontHeight = Math.hypot(tx[2], tx[3]);
    const style = (textContent.styles && textContent.styles[item.fontName]) || {};
    const ascentRatio = typeof style.ascent === 'number' && !Number.isNaN(style.ascent) ? style.ascent : 0.8;
    const fontAscent = fontHeight * ascentRatio;

    let left;
    let top;
    if (Math.abs(angle) < 0.001) {
      left = tx[4];
      top = tx[5] - fontAscent;
    } else {
      left = tx[4] + fontAscent * Math.sin(angle);
      top = tx[5] - fontAscent * Math.cos(angle);
    }

    const horizontalScale = Math.hypot(tx[0], tx[1]);
    const width = item.width * horizontalScale;

    const font = resolveFont(page, textContent, item.fontName);

    runs.push({
      text: item.str,
      left,
      top,
      width,
      fontSize: fontHeight,
      angleDeg: (angle * 180) / Math.PI,
      fontFamily: font.cssFontFamily,
      bold: font.bold,
      italic: font.italic,
      color,
    });
  }

  return runs;
}

module.exports = { extractPageText };
