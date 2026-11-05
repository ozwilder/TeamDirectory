import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server.js';

export const sample = JSON.parse(await readFile(new URL('../examples/sample-directory.json', import.meta.url), 'utf8'));

export async function temporaryApp(options = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'teamspace-test-'));
  const server = await createApp({ ...options, dataFile: join(folder, 'directory.json') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const html = await (await fetch(url)).text();
  const token = /name="directory-token" content="([^"]+)"/u.exec(html)[1];
  return {
    server, folder, url, token,
    save: (data, headers = {}) => fetch(`${url}/api/directory`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: url, 'X-Directory-Token': token, ...headers },
      body: JSON.stringify(data),
    }),
    cleanup: async () => {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await rm(folder, { recursive: true, force: true });
    },
  };
}
