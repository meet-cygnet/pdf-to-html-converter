'use strict';

/**
 * Resolves PDF font references to CSS-safe font declarations.
 *
 * pdfjs' `getTextContent()` already returns a `styles` map keyed by the
 * internal font id, where each entry carries a `fontFamily` string that
 * pdfjs itself computed as a CSS-ready generic fallback (e.g. "serif",
 * "sans-serif", "monospace", or a named system font). We reuse that value
 * directly instead of guessing font metrics ourselves.
 *
 * Bold/italic detection is best-effort: pdfjs' internal Font object
 * (available via `page.commonObjs.get(fontName)` once loaded) exposes
 * `bold`/`italic` flags derived from the font descriptor. If unavailable,
 * we fall back to inspecting the font's declared name for common
 * "bold"/"italic"/"oblique" substrings, and finally default to normal
 * weight/style. This is documented as an approximation limitation since
 * exact glyph weight cannot always be determined from a fallback font.
 */

const limitations = new Set();

function resetFontLimitations() {
  limitations.clear();
}

function getFontLimitations() {
  return Array.from(limitations);
}

function detectBoldItalicFromName(name) {
  const n = (name || '').toLowerCase();
  return {
    bold: /bold|black|heavy/.test(n),
    italic: /italic|oblique/.test(n),
  };
}

/**
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {object} textContent result of page.getTextContent()
 * @param {string} fontName internal font id from a text item
 */
function resolveFont(page, textContent, fontName) {
  const styleEntry = (textContent.styles && textContent.styles[fontName]) || {};
  let fontFamily = styleEntry.fontFamily || 'sans-serif';

  // Normalize pdfjs generic fallback names into safe CSS stacks.
  const stackMap = {
    serif: "'Times New Roman', Georgia, serif",
    'sans-serif': 'Arial, Helvetica, sans-serif',
    monospace: "'Courier New', Courier, monospace",
  };
  const cssFontFamily = stackMap[fontFamily] || `${fontFamily}, Arial, sans-serif`;

  let bold = false;
  let italic = false;
  let realName = fontName;

  try {
    const fontObj = page.commonObjs.get(fontName);
    if (fontObj) {
      realName = fontObj.name || fontObj.fallbackName || fontName;
      if (typeof fontObj.bold === 'boolean') bold = fontObj.bold;
      if (typeof fontObj.italic === 'boolean') italic = fontObj.italic;
      if (!bold && !italic) {
        const guess = detectBoldItalicFromName(realName);
        bold = guess.bold;
        italic = guess.italic;
      }
    }
  } catch (err) {
    limitations.add('Some fonts could not be fully introspected; bold/italic detection may be approximate.');
  }

  return { cssFontFamily, bold, italic, realName };
}

module.exports = { resolveFont, resetFontLimitations, getFontLimitations };
