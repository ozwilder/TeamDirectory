import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkiqDirectory, profileFromUser, parseWorkiqOutput, copilotArguments, nextDirectoryPage, runCopilot } from '../lib/workiq.js';
import { temporaryApp } from './helpers.js';

const user = {
  id: 'fictional-profile', displayName: 'Jordan Avery', mail: 'jordan@example.com',
  userPrincipalName: 'jordan.teams@example.com', jobTitle: 'Product Manager',
  department: 'Cloud Security', businessPhones: ['+1 206 555 0100'],
  city: 'Seattle', country: 'United States', officeLocation: 'Campus 1', accountEnabled: true,
};

function events(paths, results, options = {}) {
  return [
    { type: 'tool.execution_start', data: { toolCallId: 'call-1', mcpServerName: 'workiq', mcpToolName: 'fetch', arguments: { entityUrls: paths } } },
    { type: 'tool.execution_complete', data: { toolCallId: 'call-1', success: true, result: { structuredContent: { results } }, ...options } },
    { type: 'assistant.message', data: { content: '{"value":[{"displayName":"Invented person"}]}' } },
  ].map((event) => JSON.stringify(event)).join('\n');
}

async function settled(directory) {
  await new Promise((resolve) => setImmediate(resolve));
  assert.notEqual(directory.job.status, 'running');
  return directory.job;
}

test('silent CLI pins WorkIQ and returns actual tool data rather than model-written profiles', () => {
  const paths = ['/users/fictional-profile?$select=id,displayName'];
  const args = copilotArguments(paths);
  assert.ok(args.includes('--silent'));
  const config = JSON.parse(args[args.indexOf('--additional-mcp-config') + 1]);
  assert.equal(config.mcpServers.workiq.url, 'https://workiq.svc.cloud.microsoft/mcp');
  assert.deepEqual(args.slice(args.indexOf('--available-tools') + 1, args.indexOf('--allow-tool')), ['workiq-fetch']);
  const output = events(paths, [{ statusCode: 200, data: user }]);
  assert.deepEqual(parseWorkiqOutput(output, paths), [user]);
  assert.throws(() => parseWorkiqOutput('{"type":"assistant.message","data":{"content":"{\\"value\\":[]}"}}', paths), /verified WorkIQ tool response/u);
  assert.throws(() => parseWorkiqOutput(output, ['/me?$select=id']), /exact requested directory read/u);
  assert.throws(() => parseWorkiqOutput(events(paths, [], { success: false, error: { message: 'MCP tool catalog changed before tool invocation' } }), paths), /tool catalog changed/u);
  assert.throws(() => parseWorkiqOutput(events(paths, [{ statusCode: 403, data: {} }]), paths), /\(403\)/u);
});

test('profiles map work contacts and preserve unknown details instead of inferring them', () => {
  const profile = profileFromUser(user);
  assert.equal(profile.email, 'jordan@example.com');
  assert.equal(profile.teamsEmail, 'jordan.teams@example.com');
  assert.equal(profile.phone, '+1 206 555 0100');
  assert.equal(profile.location, 'Seattle, United States');
  assert.equal(profile.timezone, '');
  assert.equal(profile.source, '/users/fictional-profile');
  assert.equal(profileFromUser({ ...user, businessPhones: [] }).phone, '');
  assert.equal(profileFromUser({ ...user, accountEnabled: false }).unavailable, 'Account disabled');
  const missing = profileFromUser({ id: 'missing', displayName: null, mail: null });
  assert.match(missing.unavailable, /no usable name or email/u);
  const overlong = profileFromUser({ ...user, jobTitle: 'x'.repeat(101) });
  assert.equal(overlong.title, '');
  assert.match(overlong.issue, /complete it during review/u);
});

test('direct reports page completely and selected profiles are read again using directory IDs', async (t) => {
  const paths = [];
  const directory = new WorkiqDirectory(async (requests) => {
    paths.push(...requests);
    if (requests[0].startsWith('/me?')) return [{ id: 'manager', displayName: 'Manager Example' }];
    if (requests[0].includes('directReports')) {
      if (requests[0].includes('$skiptoken')) return [{ value: [{ ...user, id: 'second-profile', displayName: 'Second Person' }] }];
      return [{ value: [user], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/users/manager/directReports?$skiptoken=page-2' }];
    }
    return [{ ...user, jobTitle: 'Updated profile title' }];
  });
  t.after(() => directory.close());
  directory.start({ action: 'reports' });
  const reports = await settled(directory);
  assert.equal(reports.status, 'ready');
  assert.equal(reports.people.length, 2);
  assert.ok(paths.some((path) => path.includes('$skiptoken=page-2')));
  directory.start({ action: 'profiles', ids: [user.id] });
  const profiles = await settled(directory);
  assert.equal(profiles.results[0].person.title, 'Updated profile title');
  assert.throws(() => directory.start({ action: 'profiles', ids: ['not-returned-by-workiq'] }), /Select up to 50/u);
  assert.throws(() => nextDirectoryPage('https://untrusted.example/users/manager/directReports?$skiptoken=x', '/users/manager/directReports'), /unexpected/u);
  assert.throws(() => nextDirectoryPage('/users/another-manager/directReports?$skiptoken=x', '/users/manager/directReports'), /unexpected/u);
});

test('organization search escapes input, keeps ambiguous profiles separate, and reports more matches', async (t) => {
  let requested;
  const directory = new WorkiqDirectory(async (paths) => {
    requested = paths[0];
    return [{ value: [user, { ...user, id: 'other-person', mail: 'another@example.com' }], '@odata.nextLink': 'more-results' }];
  });
  t.after(() => directory.close());
  directory.start({ action: 'search', query: "O'Brien" });
  const job = await settled(directory);
  assert.equal(job.people.length, 2);
  assert.equal(job.hasMore, true);
  assert.ok(new URL(requested, 'http://localhost').searchParams.get('$filter').includes("startsWith(displayName,'O''Brien')"));
  assert.throws(() => directory.start({ action: 'search', query: 'x' }), /two characters/u);
});

test('jobs reject concurrent work, expose failures, and discard results after cancellation', async (t) => {
  let release;
  let signal;
  const directory = new WorkiqDirectory((_paths, options) => {
    signal = options.signal;
    return new Promise((resolve) => { release = () => resolve([{ id: 'manager' }]); });
  });
  t.after(() => directory.close());
  directory.start({ action: 'reports' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.throws(() => directory.start({ action: 'reports' }), /already running/u);
  directory.cancel();
  assert.equal(signal.aborted, true);
  release();
  assert.equal((await settled(directory)).status, 'cancelled');
  directory.fetchProfiles = async () => { throw new Error('WorkIQ sign-in required.'); };
  directory.start({ action: 'reports' });
  assert.equal((await settled(directory)).error, 'WorkIQ sign-in required.');
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runCopilot(['/me?$select=id'], { signal: controller.signal }), /cancelled/u);
});

test('directory API requires origin/token, supports recovery, and never saves retrieved employees', async (t) => {
  const app = await temporaryApp({
    runImport: async (paths) => paths.map((path) => path.startsWith('/me?') ? { id: 'manager' } : { value: [user] }),
  });
  t.after(app.cleanup);
  const headers = { Origin: app.url, 'X-Directory-Token': app.token, 'Content-Type': 'application/json' };
  const start = (input, overrides = {}) => fetch(`${app.url}/api/workiq`, {
    method: 'POST', headers: { ...headers, ...overrides }, body: JSON.stringify(input),
  });
  assert.equal((await start({ action: 'reports' }, { Origin: 'https://untrusted.example' })).status, 403);
  assert.equal((await start({ action: 'reports' }, { 'X-Directory-Token': '' })).status, 403);
  assert.equal((await start({ action: 'reports' }, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await start({ action: 'shell' })).status, 422);
  assert.equal((await fetch(`${app.url}/api/workiq`)).status, 403);
  const response = await start({ action: 'reports' });
  assert.equal(response.status, 202);
  const job = await response.json();
  await new Promise((resolve) => setImmediate(resolve));
  const recovered = await (await fetch(`${app.url}/api/workiq`, { headers })).json();
  assert.equal(recovered.id, job.id);
  assert.equal(recovered.status, 'ready');
  assert.equal(recovered.people[0].fullName, 'Jordan Avery');
  assert.equal((await (await fetch(`${app.url}/api/directory`)).json()).people.length, 0);
  assert.equal((await fetch(`${app.url}/api/workiq?id=missing`, { headers })).status, 404);
});
