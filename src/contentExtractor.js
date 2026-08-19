'use strict';

const { getPdfjsLib } = require('./pdfjsLib');
const { compose, applyToPoint, isAxisAligned, boundingBoxOfPoints, IDENTITY } = require('./geometry');
const { resolveImageDataUri } = require('./imageExtractor');

// `OPS` and the derived op-code sets below are populated lazily on first
// use, since pdfjs-dist v6+ is ESM-only and must be loaded via a dynamic
// `import()` (see ensureOps()).
let OPS;
let PAINT_FILL_OPS;
let PAINT_STROKE_OPS;
let PAINT_OPS;

async function ensureOps() {
  if (OPS) return;
  const pdfjsLib = await getPdfjsLib();
  OPS = pdfjsLib.OPS;
  PAINT_FILL_OPS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  PAINT_STROKE_OPS = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  PAINT_OPS = new Set([...PAINT_FILL_OPS, ...PAINT_STROKE_OPS]);
}

function clamp255(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function cmykToRgb(c, m, y, k) {
  return [
    clamp255(255 * (1 - c) * (1 - k)),
    clamp255(255 * (1 - m) * (1 - k)),
    clamp255(255 * (1 - y) * (1 - k)),
  ];
}

function rgbToCss([r, g, b]) {
  return `rgb(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)})`;
}

/**
 * Converts a generic `sc`/`SC` color component array (1 = Gray, 3 = RGB,
 * 4 = CMYK, all in the 0-1 range) into a CSS color string, or null if the
 * component count is unrecognized (e.g. a named/Separation colorspace).
 */
function genericColorToCss(args) {
  if (args.length === 1) {
    const g = clamp255(args[0] * 255);
    return rgbToCss([g, g, g]);
  }
  if (args.length === 3) {
    return rgbToCss(args.map((v) => v * 255));
  }
  if (args.length === 4) {
    return rgbToCss(cmykToRgb(args[0], args[1], args[2], args[3]));
  }
  return null;
}

/**
 * Extracts a bounding box (and axis-alignment flag) for a `constructPath`
 * operator's args, in the path's own local coordinate space.
 */
function pathToDeviceBox(pathArgs, ctm) {
  // pdfjs has represented constructPath args both as a plain array
  // `[ops, args, minMax]` and (in some versions/contexts) as an object
  // `{ ops, args }`. Support both defensively.
  const subOps = Array.isArray(pathArgs) ? pathArgs[0] : pathArgs.ops;
  const coords = Array.isArray(pathArgs) ? pathArgs[1] : pathArgs.args;
  if (!subOps || !coords) return null;
  const points = [];
  let ci = 0;
  let rectOnly = subOps.length > 0;

  for (const subOp of subOps) {
    if (subOp === OPS.rectangle) {
      const x = coords[ci++];
      const y = coords[ci++];
      const w = coords[ci++];
      const h = coords[ci++];
      points.push([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
    } else if (subOp === OPS.moveTo || subOp === OPS.lineTo) {
      const x = coords[ci++];
      const y = coords[ci++];
      points.push([x, y]);
    } else if (subOp === OPS.curveTo) {
      ci += 6;
      rectOnly = false; // curves cannot be represented as a plain CSS box
    } else if (subOp === OPS.curveTo2 || subOp === OPS.curveTo3) {
      ci += 4;
      rectOnly = false;
    } else if (subOp === OPS.closePath) {
      // no coordinates
    } else {
      // Unknown sub-op: bail out safely.
      rectOnly = false;
    }
  }

  if (points.length === 0) return null;

  const devicePoints = points.map(([x, y]) => applyToPoint(ctm, x, y));
  const aligned = isAxisAligned(ctm) && rectOnly;
  const box = boundingBoxOfPoints(devicePoints);
  return { box, aligned };
}

/**
 * Walks a page's operator list once, tracking the graphics state (CTM,
 * fill/stroke color, line width), and collects:
 *   - textFillColors: an ordered array of CSS colors, one per showText call,
 *     used to zip against `getTextContent()` items (best-effort; PDF content
 *     streams generally emit text-showing operators in the same order that
 *     pdfjs' text extraction returns them for non-pathological documents).
 *   - shapes: axis-aligned rectangles/lines suitable for CSS div reconstruction.
 *   - images: positioned raster images resolved to base64 PNG data URIs.
 *   - limitations: human-readable notes about content that could not be
 *     faithfully represented in plain HTML/CSS.
 */
async function extractPageContent(page, viewport) {
  await ensureOps();
  const opList = await page.getOperatorList();
  const { fnArray, argsArray } = opList;

  const textFillColors = [];
  const shapes = [];
  const images = [];
  const limitations = [];
  const seenLimitations = new Set();

  function addLimitation(msg) {
    if (!seenLimitations.has(msg)) {
      seenLimitations.add(msg);
      limitations.push(msg);
    }
  }

  let ctm = IDENTITY;
  let fillColor = 'rgb(0, 0, 0)';
  let strokeColor = 'rgb(0, 0, 0)';
  let lineWidth = 1;
  const stack = [];

  let pendingPath = null;

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];

    switch (fn) {
      case OPS.save:
        stack.push({ ctm, fillColor, strokeColor, lineWidth });
        break;
      case OPS.restore: {
        const prev = stack.pop();
        if (prev) {
          ctm = prev.ctm;
          fillColor = prev.fillColor;
          strokeColor = prev.strokeColor;
          lineWidth = prev.lineWidth;
        }
        break;
      }
      case OPS.transform:
        ctm = compose(ctm, args);
        break;

      case OPS.setFillRGBColor:
        fillColor = rgbToCss(args);
        break;
      case OPS.setStrokeRGBColor:
        strokeColor = rgbToCss(args);
        break;
      case OPS.setFillGray: {
        const g = clamp255(args[0] * 255);
        fillColor = rgbToCss([g, g, g]);
        break;
      }
      case OPS.setStrokeGray: {
        const g = clamp255(args[0] * 255);
        strokeColor = rgbToCss([g, g, g]);
        break;
      }
      case OPS.setFillCMYKColor:
        fillColor = rgbToCss(cmykToRgb(args[0], args[1], args[2], args[3]));
        break;
      case OPS.setStrokeCMYKColor:
        strokeColor = rgbToCss(cmykToRgb(args[0], args[1], args[2], args[3]));
        break;
      case OPS.setFillColor: {
        const css = genericColorToCss(args);
        if (css) fillColor = css;
        break;
      }
      case OPS.setStrokeColor: {
        const css = genericColorToCss(args);
        if (css) strokeColor = css;
        break;
      }
      case OPS.setFillColorN: {
        const numericArgs = args.filter((v) => typeof v === 'number');
        const css = numericArgs.length ? genericColorToCss(numericArgs) : null;
        if (css) {
          fillColor = css;
        } else {
          addLimitation('Pattern/shading fills are approximated with a flat gray fill.');
          fillColor = 'rgb(200, 200, 200)';
        }
        break;
      }
      case OPS.setStrokeColorN: {
        const numericArgs = args.filter((v) => typeof v === 'number');
        const css = numericArgs.length ? genericColorToCss(numericArgs) : null;
        if (css) {
          strokeColor = css;
        } else {
          addLimitation('Pattern/shading strokes are approximated with a flat gray stroke.');
          strokeColor = 'rgb(200, 200, 200)';
        }
        break;
      }
      case OPS.setLineWidth:
        lineWidth = args[0];
        break;

      case OPS.constructPath: {
        const combinedCtm = compose(viewport.transform, ctm);
        pendingPath = pathToDeviceBox(args, combinedCtm);
        break;
      }

      case OPS.showText:
      case OPS.showSpacedText:
        textFillColors.push(fillColor);
        break;

      case OPS.paintImageXObject:
      case OPS.paintJpegXObject: {
        const objId = args[0];
        try {
          if (page.objs.has(objId)) {
            const imgObj = page.objs.get(objId);
            const dataUri = resolveImageDataUri(imgObj);
            const combinedCtm = compose(viewport.transform, ctm);
            const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => applyToPoint(combinedCtm, x, y));
            const box = boundingBoxOfPoints(corners);
            if (dataUri) {
              images.push({ dataUri, box });
            } else {
              addLimitation('One or more embedded images could not be decoded/embedded and were omitted.');
            }
          } else {
            addLimitation('One or more embedded images were unavailable and were omitted.');
          }
        } catch (err) {
          addLimitation('One or more embedded images could not be processed and were omitted.');
        }
        break;
      }

      case OPS.paintInlineImageXObject: {
        try {
          const imgObj = args[0];
          const dataUri = resolveImageDataUri(imgObj);
          const combinedCtm = compose(viewport.transform, ctm);
          const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => applyToPoint(combinedCtm, x, y));
          const box = boundingBoxOfPoints(corners);
          if (dataUri) {
            images.push({ dataUri, box });
          }
        } catch (err) {
          addLimitation('One or more inline images could not be processed and were omitted.');
        }
        break;
      }

      default:
        break;
    }

    // Consume a pending path once we hit a painting op, or discard it once
    // the path is closed without painting (e.g. clip-only paths). Ops like
    // `clip`/`eoClip` may legitimately appear between a path and its paint
    // op (e.g. `re W f`), so they must not discard the pending path.
    if (pendingPath) {
      if (PAINT_OPS.has(fn)) {
        const { box, aligned } = pendingPath;
        const width = box.maxX - box.minX;
        const height = box.maxY - box.minY;
        if (width >= 0.5 && height >= 0.5) {
          if (aligned) {
            shapes.push({
              x: box.minX,
              y: box.minY,
              width,
              height,
              fill: PAINT_FILL_OPS.has(fn) ? fillColor : null,
              border: PAINT_STROKE_OPS.has(fn) ? { color: strokeColor, width: Math.max(1, lineWidth) } : null,
            });
          } else {
            addLimitation('Rotated or curved vector shapes were approximated or omitted (not representable in plain CSS boxes).');
          }
        }
        pendingPath = null;
      } else if (fn === OPS.clip || fn === OPS.eoClip) {
        // keep pendingPath alive, a paint op may still follow
      } else if (fn !== OPS.constructPath) {
        // Any other op (endPath, save/restore, new drawing, etc.) means the
        // path was not painted (e.g. used only for clipping); discard it.
        pendingPath = null;
      }
    }
  }

  return { textFillColors, shapes, images, limitations };
}

module.exports = { extractPageContent };
