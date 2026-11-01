import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DirectoryStore } from '../lib/store.js';
import { sample, temporaryApp } from './helpers.js';

test('validation failures do not poison subsequent saves and a new store reads persisted data', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  const store = new DirectoryStore(join(app.folder, 'directory.json'));
  await assert.rejects(store.update({ ...sample, schemaVersion: 2 }));
  const saved = await store.update(sample);
  const reopened = new DirectoryStore(store.file);
  await reopened.initialize();
  assert.deepEqual(await reopened.read(), saved);
});

test('initialization does not overwrite a corrupted existing file', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  const store = new DirectoryStore(join(app.folder, 'directory.json'));
  await writeFile(store.file, '{not valid JSON');
  await assert.rejects(store.initialize(), SyntaxError);
});
