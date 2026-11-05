import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { DirectoryStore, ConflictError } from './lib/store.js';
import { MAX_BODY_BYTES, ValidationError } from './lib/schema.js';
import { renderDirectory } from './lib/render.js';
import { WorkiqDirectory } from './lib/workiq.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const assets = new Map([
  ['/admin.css', ['public/admin.css', 'text/css; charset=utf-8']],
  ['/admin.js', ['public/admin.js', 'text/javascript; charset=utf-8']],
  ['/search.js', ['lib/search.js', 'text/javascript; charset=utf-8']],
]);

export async function createApp({ dataFile = join(root, 'data/directory.json'), runImport } = {}) {
  const store = new DirectoryStore(dataFile);
  const imports = new WorkiqDirectory(runImport);
  await store.initialize();
  const token = randomBytes(32).toString('hex');
  const adminTemplate = await readFile(join(root, 'public/admin.html'), 'utf8');
  const server = http.createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    const origin = `http://${request.headers.host}`;
    const expectedHosts = [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      response.writeHead(status, { 'Content-Type': type });
      response.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    if (!expectedHosts.includes(request.headers.host)) {
      send(403, { error: 'Only local requests are allowed.' }); return;
    }
    let path;
    try { path = new URL(request.url, origin).pathname; }
    catch { send(400, { error: 'Invalid request URL.' }); return; }
    try {
      const importRequest = path === '/api/workiq';
      const writeRequest = request.method === 'PUT' && path === '/api/directory';
      if (importRequest || writeRequest) {
        const supplied = Buffer.from(String(request.headers['x-directory-token'] || ''));
        const wanted = Buffer.from(token);
        if ((request.method !== 'GET' && request.headers.origin !== origin)
          || supplied.length !== wanted.length || !timingSafeEqual(supplied, wanted)) {
          send(403, { error: 'The request could not be verified. Reload the admin page.' }); return;
        }
      }
      let input;
      if (writeRequest || (importRequest && request.method === 'POST')) {
        if (request.headers['content-type'] !== 'application/json') {
          send(415, { error: 'Requests must use application/json.' }); return;
        }
        let size = 0;
        const chunks = [];
        const limit = importRequest ? 32_000 : MAX_BODY_BYTES;
        for await (const chunk of request) {
          size += chunk.length;
          if (size > limit) {
            send(413, { error: importRequest ? 'The WorkIQ request is too large (50 selections maximum).' : 'This directory is too large. Use smaller photos or fewer people (20 MB maximum).' }); return;
          }
          chunks.push(chunk);
        }
        try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { send(400, { error: 'The request is not valid JSON.' }); return; }
      }
      if (request.method === 'GET' && path === '/') {
        send(200, adminTemplate.replace('__CSRF_TOKEN__', token), 'text/html; charset=utf-8');
      } else if (request.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        send(200, await readFile(join(root, file), 'utf8'), type);
      } else if (request.method === 'GET' && path === '/api/directory') {
        send(200, await store.read());
      } else if (request.method === 'GET' && path === '/api/sample') {
        send(200, await readFile(join(root, 'examples/sample-directory.json'), 'utf8'));
      } else if (importRequest && request.method === 'POST') {
        send(202, imports.start(input));
      } else if (importRequest && request.method === 'GET') {
        const id = new URL(request.url, origin).searchParams.get('id');
        if (!id) send(200, imports.job || { status: 'idle' });
        else if (id !== imports.job?.id) send(404, { error: 'This lookup expired or could not be found. Start a new import.' });
        else send(200, imports.job);
      } else if (importRequest && request.method === 'DELETE') {
        const id = new URL(request.url, origin).searchParams.get('id');
        if (!id || id !== imports.job?.id) send(404, { error: 'This lookup could not be found.' });
        else { imports.cancel(); send(200, { id, status: imports.job.status }); }
      } else if (request.method === 'PUT' && path === '/api/directory') {
        send(200, await store.update(input));
      } else if (request.method === 'GET' && (path === '/preview' || path === '/export.html')) {
        const data = await store.read();
        if (path === '/export.html') {
          const safeName = data.settings.name.normalize('NFKD').replace(/[^a-z0-9]+/giu, '-').replace(/^-|-$/gu, '').slice(0, 60) || 'team';
          response.setHeader('Content-Disposition', `attachment; filename="${safeName.toLowerCase()}-directory.html"`);
        }
        response.removeHeader('Content-Security-Policy');
        send(200, await renderDirectory(data), 'text/html; charset=utf-8');
      } else {
        send(404, { error: 'This page could not be found.' });
      }
    } catch (error) {
      if (error instanceof ValidationError) send(422, { error: error.message, fields: error.fields });
      else if (error instanceof ConflictError) send(409, { error: error.message });
      else {
        console.error('Directory request failed:', error);
        send(500, { error: 'The local directory could not be read or saved. Check the terminal for details.' });
      }
    }
  });
  server.on('close', () => imports.close());
  server.requestTimeout = 30_000;
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4317);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.');
  const server = await createApp({ dataFile: process.env.DIRECTORY_FILE ? resolve(process.env.DIRECTORY_FILE) : undefined });
  server.on('error', (error) => {
    console.error(`Unable to start Teamspace: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`\n  Teamspace admin → http://127.0.0.1:${server.address().port}\n  Your directory stays on this computer. Press Ctrl+C to stop.\n`);
  });
}
