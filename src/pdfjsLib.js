'use strict';

/**
 * pdfjs-dist v6+ ships ESM-only builds (.mjs), while this project uses
 * CommonJS. Node's CJS loader can still consume ESM modules via a dynamic
 * `import()`, so we lazily load the legacy Node-targeted build once and
 * cache the resulting module namespace for reuse across the app.
 */

const { pathToFileURL } = require('url');

let pdfjsLibPromise = null;

async function getPdfjsLib() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjsLib) => {
      try {
        // Node's ESM loader requires a proper file:// URL (not a bare
        // Windows path like "C:\...") when resolving the worker script.
        const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
        pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
      } catch (err) {
        // If the worker file cannot be resolved, pdfjs will fall back to
        // running synchronously in the main thread in Node environments.
      }
      return pdfjsLib;
    });
  }
  return pdfjsLibPromise;
}

module.exports = { getPdfjsLib };
