import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { renderDirectory } from '../lib/render.js';
import { sample } from './helpers.js';

test('standalone export is self-contained and its inline code matches its CSP hashes', async () => {
  const html = await renderDirectory(sample);
  const script = /<script>([\s\S]*?)<\/script>/u.exec(html)[1];
  const css = /<style>([\s\S]*?)<\/style>/u.exec(html)[1];
  for (const source of [script, css]) {
    assert.ok(html.includes(`sha256-${createHash('sha256').update(source).digest('base64')}`));
  }
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=|@import|@font-face/u);
  assert.doesNotThrow(() => new Function(script));
});

test('HTML-looking directory data stays data, including script-closing sequences', async () => {
  const data = structuredClone(sample);
  data.settings.name = '</title><script>alert("bad")</script>';
  data.people[0].summary = '</script><img src=x onerror=alert(1)>';
  const html = await renderDirectory(data);
  assert.equal((html.match(/<script/gu) || []).length, 2);
  assert.ok(html.includes('&lt;/title&gt;'));
  const json = /type="application\/json">([\s\S]*?)<\/script>/u.exec(html)[1];
  assert.equal(JSON.parse(json).people[0].summary, data.people[0].summary);
  assert.doesNotMatch(json, /</u);
});
