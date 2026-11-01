import { test as base, expect } from '@playwright/test';
import { copyFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { temporaryApp } from '../helpers.js';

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
