'use strict';

const { PNG } = require('pngjs');

/**
 * Encodes a raw pdfjs-decoded raster image (RGB/RGBA/Grayscale pixel buffer)
 * into a base64 PNG data URI using pngjs (pure JS, no native deps).
 *
 * @param {Uint8ClampedArray|Uint8Array} data raw pixel buffer
 * @param {number} width
 * @param {number} height
 * @returns {string|null} data:image/png;base64,... or null if it could not be encoded
 */
function encodeRasterToPngDataUri(data, width, height) {
  if (!data || !width || !height) return null;

  const pixelCount = width * height;
  const bytesPerPixel = data.length / pixelCount;

  const png = new PNG({ width, height });

  if (Math.abs(bytesPerPixel - 4) < 0.01) {
    // RGBA
    data.forEach((v, i) => {
      png.data[i] = v;
    });
  } else if (Math.abs(bytesPerPixel - 3) < 0.01) {
    // RGB -> RGBA
    for (let i = 0, j = 0; i < pixelCount; i++, j += 3) {
      const o = i * 4;
      png.data[o] = data[j];
      png.data[o + 1] = data[j + 1];
      png.data[o + 2] = data[j + 2];
      png.data[o + 3] = 255;
    }
  } else if (Math.abs(bytesPerPixel - 1) < 0.01) {
    // Grayscale -> RGBA
    for (let i = 0; i < pixelCount; i++) {
      const o = i * 4;
      const v = data[i];
      png.data[o] = v;
      png.data[o + 1] = v;
      png.data[o + 2] = v;
      png.data[o + 3] = 255;
    }
  } else {
    // Unrecognized pixel layout (e.g. 1bpp packed, CMYK) - not supported.
    return null;
  }

  const buffer = PNG.sync.write(png);
  return `data:image/png;base64,${buffer.toString('base64')}`;
}

/**
 * Resolves a pdfjs image object (from page.objs / page.commonObjs, or an
 * inline image data object) into a base64 PNG data URI.
 */
function resolveImageDataUri(imageObj) {
  if (!imageObj) return null;

  // Some pdfjs versions store JPEG images with pre-decoded bitmap data
  // (ImageBitmap) instead of raw pixel arrays; skip those gracefully.
  if (imageObj.bitmap) {
    return null;
  }

  const data = imageObj.data;
  const width = imageObj.width;
  const height = imageObj.height;

  if (!data || !width || !height) return null;

  return encodeRasterToPngDataUri(data, width, height);
}

module.exports = { resolveImageDataUri, encodeRasterToPngDataUri };
