import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateDirectory } from './schema.js';
import { normalize, parseTopics, rankPeople, initials, teamsUrl, localClock } from './search.js';
import { mountDirectory } from '../public/viewer.js';

const cssFile = new URL('../public/directory.css', import.meta.url);
const escape = (value) => value.replace(/[&<>"']/gu, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export async function renderDirectory(input) {
  const data = validateDirectory(input);
  const css = await readFile(cssFile, 'utf8');
  const functions = [normalize, parseTopics, rankPeople, initials, teamsUrl, localClock, mountDirectory];
  const script = `(() => {\n${functions.map((fn) => fn.toString()).join('\n')}\nmountDirectory();\n})();`;
  const hash = (value) => createHash('sha256').update(value).digest('base64');
  const json = JSON.stringify(data).replace(/</gu, '\\u003c').replace(/&/gu, '\\u0026')
    .replace(/\u2028/gu, '\\u2028').replace(/\u2029/gu, '\\u2029');
  const csp = `default-src 'none'; script-src 'sha256-${hash(script)}'; style-src 'sha256-${hash(css)}'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<meta name="description" content="${escape(data.settings.subtitle)}">
<title>${escape(data.settings.name)} · People & expertise</title>
<style>${css}</style></head><body>
<noscript><div class="noscript">Enable JavaScript in your browser to use this searchable directory. Open the downloaded HTML in a browser, not an attachment preview.</div></noscript>
<div id="directory"></div>
<script id="directory-data" type="application/json">${json}</script>
<script>${script}</script></body></html>`;
}
