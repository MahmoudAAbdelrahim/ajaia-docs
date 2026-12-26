'use strict';
// Vercel entry point: every request is rewritten to this function (see vercel.json).
try {
  module.exports = require('../lib/app');
} catch (error) {
  console.error('BOOT_ERROR', error && error.stack ? error.stack : error);
  module.exports = (req, res) => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ boot_error: String((error && error.message) || error) }));
  };
}
