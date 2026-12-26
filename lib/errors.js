'use strict';

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields || null;
  }
}

const badRequest = (message, fields) => new HttpError(400, message, fields);
const unauthorized = (message = 'You need to sign in first.') => new HttpError(401, message);
const forbidden = (message = 'You do not have access to this document.') => new HttpError(403, message);
const notFound = (message = 'Not found.') => new HttpError(404, message);
const conflict = (message) => new HttpError(409, message);

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict };
