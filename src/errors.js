'use strict';

class PdfToHtmlError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

class InvalidInputError extends PdfToHtmlError {}
class PdfLoadError extends PdfToHtmlError {}
class EncryptedPdfError extends PdfToHtmlError {}
class EmptyPdfError extends PdfToHtmlError {}
class OutputWriteError extends PdfToHtmlError {}

module.exports = {
  PdfToHtmlError,
  InvalidInputError,
  PdfLoadError,
  EncryptedPdfError,
  EmptyPdfError,
  OutputWriteError,
};
