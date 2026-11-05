import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, readFile, readlink, symlink, unlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/u, '');
const launcher = join(root, 'Start Teamspace.command');
const installer = join(root, 'Install Desktop Launcher.command');

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'teamspace-launcher-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await mkdir(join(folder, 'Desktop'));
  await mkdir(join(folder, 'bin'));
  return folder;
}

test('desktop installer creates an idempotent shortcut and never replaces an existing file', { skip: process.platform !== 'darwin' }, async (t) => {
  const folder = await fixture(t);
  const env = { ...process.env, HOME: folder };
  await exec('/bin/bash', [installer], { env });
  const shortcut = join(folder, 'Desktop/Teamspace.command');
  assert.equal(await readlink(shortcut), launcher);
  assert.match((await exec('/bin/bash', [installer], { env })).stdout, /already installed/u);
  await unlink(shortcut);
  await writeFile(shortcut, 'An existing desktop file.');
  await assert.rejects(exec('/bin/bash', [installer], { env }), /different file already exists/u);
  assert.equal(await readFile(shortcut, 'utf8'), 'An existing desktop file.');
});

test('desktop shortcut resolves the project and opens an existing admin without starting another server', { skip: process.platform !== 'darwin' }, async (t) => {
  const folder = await fixture(t);
  const opened = join(folder, 'opened');
  const started = join(folder, 'started');
  await symlink(launcher, join(folder, 'Desktop/Teamspace.command'));
  await writeFile(join(folder, 'bin/curl'), '#!/bin/bash\nprintf \'<meta name="directory-token" content="test">\\n\'\n', { mode: 0o700 });
  await writeFile(join(folder, 'bin/open'), '#!/bin/bash\nprintf "%s" "$1" > "$TEST_OPENED"\n', { mode: 0o700 });
  await writeFile(join(folder, 'bin/node'), '#!/bin/bash\nprintf "unexpected server" > "$TEST_STARTED"\nexit 1\n', { mode: 0o700 });
  await exec('/bin/bash', [join(folder, 'Desktop/Teamspace.command')], {
    cwd: folder,
    env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}`, HOME: folder, PORT: '4317', TEST_OPENED: opened, TEST_STARTED: started },
  });
  assert.equal(await readFile(opened, 'utf8'), 'http://127.0.0.1:4317');
  await assert.rejects(readFile(started), { code: 'ENOENT' });
});

test('launcher starts in the checkout and waits for readiness before opening the browser', { skip: process.platform !== 'darwin' }, async (t) => {
  const folder = await fixture(t);
  const opened = join(folder, 'opened');
  const started = join(folder, 'started');
  await symlink(launcher, join(folder, 'Desktop/Teamspace.command'));
  await writeFile(join(folder, 'bin/curl'), '#!/bin/bash\n[[ -f "$TEST_STARTED" ]] || exit 1\nprintf \'<meta name="directory-token" content="test">\\n\'\n', { mode: 0o700 });
  await writeFile(join(folder, 'bin/open'), '#!/bin/bash\nprintf "%s" "$1" > "$TEST_OPENED"\n', { mode: 0o700 });
  await writeFile(join(folder, 'bin/node'), `#!/bin/bash
if [[ "$1" = "-e" ]]; then exit 0; fi
[[ "$1" = "server.js" ]] || exit 1
pwd > "$TEST_STARTED"
for ((i = 0; i < 100; i++)); do
  [[ -f "$TEST_OPENED" ]] && exit 0
  sleep 0.05
done
exit 1
`, { mode: 0o700 });
  await exec('/bin/bash', [join(folder, 'Desktop/Teamspace.command')], {
    cwd: folder, timeout: 10_000,
    env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}`, HOME: folder, PORT: '4318', TEST_OPENED: opened, TEST_STARTED: started },
  });
  assert.equal((await readFile(started, 'utf8')).trim(), root);
  assert.equal(await readFile(opened, 'utf8'), 'http://127.0.0.1:4318');
});
