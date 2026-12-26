'use strict';
// Local development server. On Vercel the same Express app runs as a single function
// (api/index.js); this file only adds listening on a port.
const app = require('./lib/app');

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`Ajaia Docs running on http://localhost:${port}`);
});
