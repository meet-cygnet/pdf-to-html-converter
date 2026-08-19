'use strict';

const fs = require('fs');
const { getPdfjsLib } = require('./pdfjsLib');
const {
  InvalidInputError,
  PdfLoadError,
  EncryptedPdfError,
  EmptyPdfError,
} = require('./errors');

/**
 * Loads a PDF file from disk via pdfjs-dist and returns the parsed document.
 * @param {string} pdfPath absolute or relative path to the .pdf file
 * @returns {Promise<import('pdfjs-dist').PDFDocumentProxy>}
 */
async function loadPdf(pdfPath) {
  if (!fs.existsSync(pdfPath)) {
    throw new InvalidInputError(`Input file not found: ${pdfPath}`);
  }

  let data;
  try {
    data = new Uint8Array(fs.readFileSync(pdfPath));
  } catch (err) {
    throw new InvalidInputError(`Unable to read input file: ${err.message}`);
  }

  if (data.length < 5 || Buffer.from(data.slice(0, 5)).toString('ascii') !== '%PDF-') {
    throw new InvalidInputError(`Input file does not look like a valid PDF: ${pdfPath}`);
  }

  const pdfjsLib = await getPdfjsLib();

  let doc;
  try {
    doc = await pdfjsLib.getDocument({
      data,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    }).promise;
  } catch (err) {
    if (err && err.name === 'PasswordException') {
      throw new EncryptedPdfError(
        'The PDF is password-protected/encrypted and cannot be converted.'
      );
    }
    throw new PdfLoadError(`Failed to parse PDF: ${err.message}`);
  }

  if (!doc.numPages || doc.numPages === 0) {
    throw new EmptyPdfError('The PDF has no pages.');
  }

  return doc;
}

/**
 * Loads a single page and its scale-1 viewport (CSS pixel dimensions).
 */
async function getPageInfo(doc, pageNumber) {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  return { page, viewport, width: viewport.width, height: viewport.height };
}

module.exports = { loadPdf, getPageInfo };
