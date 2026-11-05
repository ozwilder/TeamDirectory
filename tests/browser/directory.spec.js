import { test as base, expect } from '@playwright/test';
import { copyFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { temporaryApp, sample } from '../helpers.js';

const test = base.extend({
  localApp: async ({}, use) => {
    const app = await temporaryApp();
    await use(app);
    await app.cleanup();
  },
});

test('admin CRUD, photos, persisted settings, and offline single-file search work end to end', async ({ page, context, localApp }, testInfo) => {
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await page.goto(localApp.url);
  await expect(page.getByText('Your people belong here.')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  const productArea = 'Identity & Email security, investigations, and integrations. '.repeat(3).slice(0, 160);
  const summary = 'Connecting email threats to identity investigations and helping colleagues understand ownership. '.repeat(7).slice(0, 660);
  await page.getByLabel('Full name').fill('Jordan Avery');
  await page.getByLabel('Job title').fill('Product Manager');
  await page.getByLabel('Product area', { exact: false }).fill(productArea);
  await page.getByLabel('What they cover').fill(summary);
  await page.getByLabel('Email address').fill('jordan@example.com');
  await page.getByLabel('Teams account').fill('jordan.teams@example.com');
  await page.getByLabel('Phone number').fill('+1 (206) 555-0123');
  await page.getByLabel('Location', { exact: false }).fill('Seattle, United States');
  await page.getByLabel('Time zone', { exact: false }).fill('America/Los_Angeles');
  await page.getByLabel('Search tags').fill('#identity, #email, incident response');
  await page.locator('#photo-file').setInputFiles({
    name: 'avatar.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY4kAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.locator('#photo-image')).toBeVisible();
  await page.getByRole('button', { name: 'Save person', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit Jordan Avery' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Edit Jordan Avery' }).click();
  await expect(page.getByLabel('Email address')).toHaveValue('jordan@example.com');
  await expect(page.getByLabel('Product area', { exact: false })).toHaveValue(productArea);
  await expect(page.getByLabel('What they cover')).toHaveValue(summary);
  await page.getByLabel('Job title').fill('Senior Product Manager');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Senior Product Manager', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Directory settings' }).click();
  await page.getByLabel('Directory name').fill('Connected team');
  await page.getByLabel('Page headline').fill('Find the people behind great work.');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your directory settings are saved.' })).toBeVisible();
  await page.getByRole('button', { name: /^People/u }).click();
  await page.screenshot({ path: testInfo.outputPath('admin-desktop.png'), fullPage: true });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export HTML' }).click();
  const download = await downloadPromise;
  const exportPath = testInfo.outputPath('standalone-directory.html');
  await copyFile(await download.path(), exportPath);
  const saved = await (await fetch(`${localApp.url}/api/directory`)).json();
  expect(saved.people[0].productArea).toBe(productArea);
  expect(saved.people[0].summary).toBe(summary);
  expect(saved.people[0].photo).toMatch(/^data:image\/jpeg;base64,/u);
  const html = await readFile(exportPath, 'utf8');
  expect(html).not.toContain(localApp.token);
  await context.setOffline(true);
  await page.goto(pathToFileURL(exportPath).href);
  await expect(page.getByRole('heading', { name: 'Find the people behind great work.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Jordan Avery' })).toBeVisible();
  await expect(page.locator('.avatar img')).toBeVisible();
  await expect(page.locator('.expertise-keywords')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Open Teams chat with Jordan Avery' })).toHaveAttribute('href', /users=jordan.teams%40example.com/u);
  await expect(page.getByRole('link', { name: 'Email Jordan Avery', exact: true })).toHaveAttribute('href', 'mailto:jordan%40example.com');
  await page.getByRole('searchbox').fill('#email, #identity');
  await expect(page.locator('.match-badge')).toHaveText('2 topics matched');
  await page.getByRole('searchbox').fill('not-a-tag');
  await expect(page.locator('.person-card')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No matching expertise. Yet.' })).toBeVisible();
  await page.getByRole('button', { name: 'Show everyone' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('directory-mobile.png'), fullPage: true });
  expect(browserErrors).toEqual([]);
});

test('sample directory ranks multiple topics and import errors do not discard saved people', async ({ page, localApp }, testInfo) => {
  await page.goto(localApp.url);
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Try sample people' }).click();
  await expect(page.locator('.admin-person')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('admin-sample.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('admin-mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.locator('#import-file').setInputFiles({
    name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"not":"a directory"}'),
  });
  await expect(page.locator('#error-banner')).toBeVisible();
  await expect(page.locator('.admin-person')).toHaveCount(6);
  await page.goto(`${localApp.url}/preview`);
  await expect(page.locator('.person-card')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('directory-desktop.png'), fullPage: true });
  await page.getByRole('searchbox').fill('#identity #email');
  await expect(page.locator('.person-card').first().getByRole('heading')).toHaveText('Theo Laurent');
  await expect(page.locator('.person-card').first().locator('.match-badge')).toHaveText('2 topics matched');
  await page.getByRole('searchbox').fill('AI');
  await expect(page.locator('.person-card')).toHaveCount(1);
  await expect(page.locator('.person-card').getByRole('heading')).toHaveText('Priya Shah');
});

test('deletion and photo rejection are explicit and persisted', async ({ page, localApp }) => {
  await page.goto(localApp.url);
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Try sample people' }).click();
  await page.getByRole('button', { name: 'Edit Alex Morgan' }).click();
  await page.locator('#photo-file').setInputFiles({
    name: 'unsafe.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  });
  await expect(page.locator('#person-error')).toContainText('Choose a PNG, JPEG, or WebP');
  await page.getByRole('button', { name: 'Delete person', exact: true }).click();
  await expect(page.locator('.admin-person')).toHaveCount(5);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Edit Alex Morgan' })).toHaveCount(0);
});

test('WorkIQ lists direct reports, disables existing people, searches outsiders, and imports selected profiles', async ({ page }, testInfo) => {
  const person = (id, name, email, extra = {}) => ({
    id, displayName: name, mail: email, userPrincipalName: email,
    jobTitle: 'Product Manager', department: 'Cloud Security', city: 'Seattle',
    businessPhones: ['+1 206 555 0100'], accountEnabled: true, ...extra,
  });
  const alex = person('alex-profile', 'Alex Morgan', 'alex.changed@example.com', { userPrincipalName: sample.people[0].email.toUpperCase() });
  const jordan = person('jordan-profile', 'Jordan Avery', 'jordan@example.com');
  const disabled = person('disabled-profile', 'Disabled Example', 'disabled@example.com', { accountEnabled: false });
  const taylor = person('taylor-pm', 'Taylor Reed', 'taylor.pm@example.com');
  const otherTaylor = person('taylor-support', 'Taylor Reed', 'taylor.support@example.com', { jobTitle: 'Support Engineer' });
  const profiles = [alex, jordan, disabled, taylor, otherTaylor];
  let completeProfiles;
  const app = await temporaryApp({
    runImport: async (paths) => {
      if (paths[0].startsWith('/me?')) return [{ id: 'manager', displayName: 'Manager Example' }];
      if (paths[0].includes('/directReports?')) return [{ value: [alex, jordan, disabled] }];
      if (paths[0].startsWith('/users?')) return [{ value: [taylor, otherTaylor] }];
      return new Promise((resolve) => {
        completeProfiles = () => resolve(paths.map((path) => profiles.find((profile) => path.startsWith(`/users/${profile.id}?`))));
      });
    },
  });
  try {
    await app.save(sample);
    await page.goto(app.url);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Import from WorkIQ', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Import from WorkIQ' });
    await expect(dialog.locator('textarea')).toHaveCount(0);
    await expect(dialog.locator('#cowork-status')).toContainText('3 direct reports loaded');
    await expect(dialog.getByRole('checkbox', { name: /^Select Alex Morgan/u })).toBeDisabled();
    await expect(dialog.getByRole('checkbox', { name: /^Select Disabled Example/u })).toBeDisabled();
    await expect(dialog.getByText('Already in Teamspace', { exact: true })).toBeVisible();
    await dialog.getByRole('checkbox', { name: /^Select Jordan Avery/u }).check();
    await dialog.getByLabel('Find anyone in your organization').fill('Taylor');
    await dialog.getByRole('button', { name: 'Search directory', exact: true }).click();
    await expect(dialog.locator('#cowork-status')).toContainText('2 search results');
    await dialog.getByRole('checkbox', { name: 'Select Taylor Reed (taylor.pm@example.com)', exact: true }).check();
    await expect(dialog.locator('#cowork-selection-count')).toContainText('2 selected');
    await dialog.getByRole('button', { name: 'Show my direct reports' }).click();
    await expect(dialog.getByRole('checkbox', { name: /^Select Jordan Avery/u })).toBeChecked();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('workiq-picker-mobile.png'), fullPage: true });
    await dialog.getByRole('button', { name: 'Review selected (2)', exact: true }).click();
    await expect(dialog.locator('#cowork-status')).toContainText('Fetching selected employee profiles');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Edit Alex Morgan' }).click();
    await page.getByLabel('Job title').fill('Updated while importing');
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.getByRole('button', { name: /Employee lookup running/u }).click();
    completeProfiles();
    await expect(dialog.locator('#cowork-status')).toContainText('2 new profiles ready');
    expect((await (await fetch(`${app.url}/api/directory`)).json()).people.length).toBe(6);
    const jordanCard = dialog.locator('.import-card').filter({ has: page.getByRole('heading', { name: 'Jordan Avery', exact: true }) });
    const taylorCard = dialog.locator('.import-card').filter({ has: page.getByRole('heading', { name: 'Taylor Reed', exact: true }) });
    await expect(jordanCard.getByLabel('Phone number', { exact: true })).toHaveValue('+1 206 555 0100');
    await expect(jordanCard.getByLabel('Location', { exact: true })).toHaveValue('Seattle');
    await jordanCard.getByLabel('Time zone', { exact: true }).fill('Unknown/Zone');
    await taylorCard.getByLabel('Time zone', { exact: true }).fill('America/Los_Angeles');
    await dialog.getByRole('button', { name: 'Import selected' }).click();
    await expect(dialog.locator('#cowork-error')).toContainText('Unknown time zone');
    await jordanCard.getByLabel('Time zone', { exact: true }).fill('America/Los_Angeles');
    await dialog.getByRole('button', { name: 'Import selected' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Jordan Avery' })).toBeVisible();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Import from WorkIQ', exact: true }).click();
    await expect(dialog.getByRole('checkbox', { name: /^Select Jordan Avery/u })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.reload();
    await expect(page.locator('.admin-person')).toHaveCount(8);
    const saved = await (await fetch(`${app.url}/api/directory`)).json();
    expect(saved.people.find((entry) => entry.fullName === 'Alex Morgan').title).toBe('Updated while importing');
    const imported = saved.people.find((entry) => entry.fullName === 'Taylor Reed');
    expect(imported.email).toBe('taylor.pm@example.com');
    expect(imported.workingDays).toEqual([]);
    expect(imported.tags).toEqual([]);
  } finally { await app.cleanup(); }
});

test('WorkIQ loading can be cancelled and failures are visible with a retry option', async ({ page }) => {
  let attempt = 0;
  const app = await temporaryApp({
    runImport: (_paths, { signal }) => {
      attempt++;
      if (attempt === 1) return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Cancelled.')), { once: true });
      });
      throw new Error('WorkIQ sign-in required.');
    },
  });
  try {
    await page.goto(app.url);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Import from WorkIQ', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Import from WorkIQ' });
    await expect(dialog.getByRole('button', { name: 'Cancel lookup' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel lookup' }).click();
    await expect(dialog.locator('#cowork-status')).toContainText('Lookup cancelled');
    await dialog.getByRole('button', { name: 'Refresh my reports' }).click();
    await expect(dialog.locator('#cowork-error')).toContainText('WorkIQ sign-in required.');
    expect((await (await fetch(`${app.url}/api/directory`)).json()).people).toEqual([]);
  } finally { await app.cleanup(); }
});
