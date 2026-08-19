'use strict';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function buildShapeDiv(shape) {
  const styles = [
    'position:absolute',
    `left:${round2(shape.x)}px`,
    `top:${round2(shape.y)}px`,
    `width:${round2(shape.width)}px`,
    `height:${round2(shape.height)}px`,
  ];
  if (shape.fill) styles.push(`background-color:${shape.fill}`);
  if (shape.border) styles.push(`border:${round2(shape.border.width)}px solid ${shape.border.color}`);
  return `<div class="pdf-shape" style="${styles.join(';')}"></div>`;
}

function buildImageTag(image) {
  const { minX, minY, maxX, maxY } = image.box;
  const width = round2(maxX - minX);
  const height = round2(maxY - minY);
  const styles = [
    'position:absolute',
    `left:${round2(minX)}px`,
    `top:${round2(minY)}px`,
    `width:${width}px`,
    `height:${height}px`,
  ];
  return `<img class="pdf-image" style="${styles.join(';')}" src="${image.dataUri}" alt="" />`;
}

function buildTextSpan(run) {
  const styles = [
    'position:absolute',
    `left:${round2(run.left)}px`,
    `top:${round2(run.top)}px`,
    `font-size:${round2(run.fontSize)}px`,
    `font-family:${run.fontFamily}`,
    `color:${run.color}`,
    'white-space:pre',
    'line-height:1',
  ];
  if (run.bold) styles.push('font-weight:bold');
  if (run.italic) styles.push('font-style:italic');
  if (Math.abs(run.angleDeg) > 0.05) {
    styles.push(`transform:rotate(${round2(run.angleDeg)}deg)`);
    styles.push('transform-origin:left bottom');
  }
  return `<span class="pdf-text" style="${styles.join(';')}">${escapeHtml(run.text)}</span>`;
}

function buildPageHtml(pageData, pageIndex) {
  const { width, height, shapes, images, textRuns } = pageData;
  const parts = [];
  parts.push(`<div class="pdf-page" id="page-${pageIndex + 1}" style="width:${round2(width)}px;height:${round2(height)}px;">`);
  for (const shape of shapes) parts.push(buildShapeDiv(shape));
  for (const image of images) parts.push(buildImageTag(image));
  for (const run of textRuns) parts.push(buildTextSpan(run));
  parts.push('</div>');
  return parts.join('\n  ');
}

const BASE_CSS = `
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #808080;
    font-family: Arial, Helvetica, sans-serif;
  }
  .pdf-document {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    padding: 24px 0;
  }
  .pdf-page {
    position: relative;
    background: #ffffff;
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.35);
    overflow: hidden;
    page-break-after: always;
  }
  .pdf-text {
    display: inline-block;
    transform-origin: left bottom;
  }
  @media print {
    body { background: #ffffff; }
    .pdf-document { gap: 0; padding: 0; }
    .pdf-page { box-shadow: none; margin: 0; }
  }
`;

/**
 * Assembles the final self-contained HTML document from per-page extracted
 * data (shapes, images, text runs).
 *
 * @param {Array<{width:number,height:number,shapes:Array,images:Array,textRuns:Array}>} pages
 * @param {{title?: string, limitations?: string[]}} meta
 */
function buildDocumentHtml(pages, meta = {}) {
  const title = escapeHtml(meta.title || 'Converted PDF');
  const pagesHtml = pages.map((p, i) => buildPageHtml(p, i)).join('\n');

  const limitationsComment =
    meta.limitations && meta.limitations.length
      ? `<!--\n  Known limitations for this conversion:\n${meta.limitations.map((l) => `  - ${l}`).join('\n')}\n-->\n`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<style>${BASE_CSS}</style>
</head>
<body>
${limitationsComment}<div class="pdf-document">
${pagesHtml}
</div>
</body>
</html>
`;
}

module.exports = { buildDocumentHtml };
