// What Firebase runs: passes each /api/… request to the handler in index.js. (firebase.json points here.)
import { onRequest } from 'firebase-functions/https';
import handler from './index.js';

// maxInstances keeps a flood of requests from turning into a bill.
export const api = onRequest({ region: 'europe-west1', maxInstances: 3, memory: '512MiB', timeoutSeconds: 30, invoker: 'public' }, async (req, res) => {
  const hasBody = !['GET', 'HEAD'].includes(req.method) && req.rawBody?.length;
  const answer = await handler.fetch(new Request(`https://${req.headers.host}${req.originalUrl}`, { method: req.method, headers: req.headers, body: hasBody ? req.rawBody : undefined }));
  res.status(answer.status);
  answer.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await answer.arrayBuffer()));
});
