// Vercel serverless entry: every /api/* request is sent here (see vercel.json) and handled by the
// same Express app the normal server uses. The server is compiled to server/dist during the build.
export { default } from '../server/dist/vercel.js';
