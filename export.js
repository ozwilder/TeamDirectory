import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DirectoryStore } from './lib/store.js';
import { renderDirectory } from './lib/render.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const sample = process.argv.includes('--sample');
let directory;
if (sample) {
  directory = JSON.parse(await readFile(join(root, 'examples/sample-directory.json'), 'utf8'));
} else {
  const store = new DirectoryStore(process.env.DIRECTORY_FILE ? resolve(process.env.DIRECTORY_FILE) : join(root, 'data/directory.json'));
  await store.initialize();
  directory = await store.read();
}
const output = join(root, 'exports', sample ? 'sample-team-directory.html' : 'team-directory.html');
await mkdir(dirname(output), { recursive: true, mode: 0o700 });
await writeFile(output, await renderDirectory(directory), { mode: 0o600 });
console.log(`${sample ? 'Fictional sample' : 'Your directory'} exported to ${output}`);
