import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sample, temporaryApp } from './helpers.js';

test('admin saves validated data to a local file and exports the saved snapshot', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  const response = await app.save(sample);
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.equal(saved.revision, 1);
  assert.equal(JSON.parse(await readFile(join(app.folder, 'directory.json'), 'utf8')).people.length, 6);
  const exported = await fetch(`${app.url}/export.html`);
  assert.match(exported.headers.get('Content-Disposition'), /attachment; filename="/u);
  const html = await exported.text();
  assert.match(html, /Alex Morgan/u);
  assert.doesNotMatch(html, new RegExp(app.token, 'u'));
  assert.equal((await fetch(`${app.url}/unknown-file`)).status, 404);
});

test('bad data and conflicting writes preserve the last good local file', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  const invalid = structuredClone(sample);
  invalid.people[0].email = 'not an email';
  assert.equal((await app.save(invalid)).status, 422);
  assert.equal((await (await fetch(`${app.url}/api/directory`)).json()).people.length, 0);
  const responses = await Promise.all([app.save(sample), app.save(sample)]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  const saved = await (await fetch(`${app.url}/api/directory`)).json();
  assert.equal(saved.revision, 1);
});

test('save requests need the same origin, the session token, and JSON content type', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  assert.equal((await app.save(sample, { Origin: 'https://untrusted.example' })).status, 403);
  assert.equal((await app.save(sample, { 'X-Directory-Token': 'wrong' })).status, 403);
  assert.equal((await app.save(sample, { 'Content-Type': 'text/plain' })).status, 415);
  const malformed = await fetch(`${app.url}/api/directory`, {
    method: 'PUT', headers: { Origin: app.url, 'X-Directory-Token': app.token, 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
});

test('host validation rejects DNS-rebinding hostnames', async (t) => {
  const app = await temporaryApp(); t.after(app.cleanup);
  const status = await new Promise((resolve, reject) => {
    http.get(app.url, { headers: { Host: 'attacker.example' } }, (response) => {
      response.resume(); resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(status, 403);
});
