#!/usr/bin/env node
'use strict';

const path = require('path');
const fs = require('fs');
const { Command } = require('commander');

const { loadPdf, getPageInfo } = require('./src/pdfLoader');
const { extractPageContent } = require('./src/contentExtractor');
const { extractPageText } = require('./src/textExtractor');
const { buildDocumentHtml } = require('./src/htmlBuilder');
const { resetFontLimitations, getFontLimitations } = require('./src/fontMapper');
const {
  PdfToHtmlError,
  InvalidInputError,
  OutputWriteError,
} = require('./src/errors');

const program = new Command();
program
  .name('pdf-to-html')
  .description(
    "Converts a PDF into a self-contained HTML file using only HTML/CSS " +
      '(no SVG, no rasterized page images). Text, simple vector shapes ' +
      '(rectangles/lines/borders/backgrounds) and embedded raster images ' +
      '(logos/photos) are reconstructed as positioned HTML elements.'
  )
  .argument('<input.pdf>', 'path to the source PDF file')
  .argument('<output.html>', 'path to write the generated HTML file')
  .parse(process.argv);

const [inputArg, outputArg] = program.args;

async function convert(inputPath, outputPath) {
  const resolvedInput = path.resolve(inputPath);
  const resolvedOutput = path.resolve(outputPath);

  if (path.extname(resolvedInput).toLowerCase() !== '.pdf') {
    throw new InvalidInputError(`Input file must have a .pdf extension: ${resolvedInput}`);
  }

  const outputDir = path.dirname(resolvedOutput);
  if (!fs.existsSync(outputDir)) {
    throw new OutputWriteError(`Output directory does not exist: ${outputDir}`);
  }

  resetFontLimitations();

  const doc = await loadPdf(resolvedInput);
  const pages = [];
  const limitationsSet = new Set();

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const { page, viewport, width, height } = await getPageInfo(doc, pageNumber);

    let content;
    try {
      content = await extractPageContent(page, viewport);
    } catch (err) {
      limitationsSet.add(`Page ${pageNumber}: failed to fully extract vector graphics/images (${err.message}).`);
      content = { textFillColors: [], shapes: [], images: [], limitations: [] };
    }

    let textRuns;
    try {
      textRuns = await extractPageText(page, viewport, content.textFillColors);
    } catch (err) {
      limitationsSet.add(`Page ${pageNumber}: failed to fully extract text (${err.message}).`);
      textRuns = [];
    }

    for (const l of content.limitations) limitationsSet.add(l);

    pages.push({ width, height, shapes: content.shapes, images: content.images, textRuns });
  }

  for (const l of getFontLimitations()) limitationsSet.add(l);

  const title = path.basename(resolvedInput, '.pdf');
  const html = buildDocumentHtml(pages, { title, limitations: Array.from(limitationsSet) });

  try {
    fs.writeFileSync(resolvedOutput, html, 'utf8');
  } catch (err) {
    throw new OutputWriteError(`Failed to write output file: ${err.message}`);
  }

  return { pageCount: doc.numPages, outputPath: resolvedOutput, limitations: Array.from(limitationsSet) };
}

async function main() {
  if (!inputArg || !outputArg) {
    program.help({ error: true });
    return;
  }

  try {
    const result = await convert(inputArg, outputArg);
    const stats = fs.statSync(result.outputPath);
    console.log(`Converted ${result.pageCount} page(s) -> ${result.outputPath} (${stats.size} bytes)`);
    if (result.limitations.length) {
      console.log('\nKnown limitations for this conversion:');
      for (const l of result.limitations) console.log(`  - ${l}`);
    }
  } catch (err) {
    if (err instanceof PdfToHtmlError) {
      console.error(`Error: ${err.message}`);
    } else {
      console.error('Unexpected error during conversion:');
      console.error(err);
    }
    process.exitCode = 1;
  }
}

main();
