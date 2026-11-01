import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDirectory } from '../lib/schema.js';
import { sample } from './helpers.js';

test('the documented sample satisfies the directory format', () => {
  assert.equal(validateDirectory(sample).people.length, 6);
});

test('expanded product area and coverage summary limits accept the boundary and reject overflow', () => {
  for (const [field, label, limit] of [
    ['productArea', 'Product area', 160],
    ['summary', 'Coverage summary', 660],
  ]) {
    const data = structuredClone(sample);
    data.people[0][field] = 'x'.repeat(limit);
    assert.equal(validateDirectory(data).people[0][field], data.people[0][field]);
    data.people[0][field] += 'x';
    assert.throws(() => validateDirectory(data), new RegExp(`${label} must be text with at most ${limit} characters`, 'u'));
  }
});

test('unknown time zones and invalid contact-link email addresses are rejected', () => {
  for (const [field, value] of [['timezone', 'Moon/Sea'], ['email', 'a@example.com?bcc=other@example.com'], ['teamsEmail', 'javascript:alert(1)']]) {
    const data = structuredClone(sample);
    data.people[0][field] = value;
    assert.throws(() => validateDirectory(data));
  }
});

test('only embedded, size-limited raster images with matching headers are accepted', () => {
  for (const value of ['https://tracker.example.com/photo.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,aGVsbG8=']) {
    const data = structuredClone(sample);
    data.people[0].photo = value;
    assert.throws(() => validateDirectory(data));
  }
  const data = structuredClone(sample);
  data.people[0].photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY4kAAAAASUVORK5CYII=';
  assert.equal(validateDirectory(data).people[0].photo, data.people[0].photo);
});

test('duplicate IDs and email addresses cannot overwrite a colleague', () => {
  for (const field of ['id', 'email']) {
    const data = structuredClone(sample);
    data.people[1][field] = data.people[0][field];
    assert.throws(() => validateDirectory(data), /unique|more than once/u);
  }
});

test('tags deduplicate by normalized meaning and working days get a stable order', () => {
  const data = structuredClone(sample);
  data.people[0].tags = ['Identity', 'identity', 'Sécurité', 'securite'];
  data.people[0].workingDays = ['Sun', 'Mon', 'Mon'];
  const validated = validateDirectory(data).people[0];
  assert.deepEqual(validated.tags, ['Identity', 'Sécurité']);
  assert.deepEqual(validated.workingDays, ['Mon', 'Sun']);
});

test('missing fields and wrong import versions are reported rather than defaulted', () => {
  for (const change of [
    (data) => { data.schemaVersion = 99; },
    (data) => { delete data.people[0].fullName; },
    (data) => { data.people[0].workingDays = ['Monday']; },
    (data) => { data.people[0].tags = ['###']; },
  ]) {
    const data = structuredClone(sample);
    change(data);
    assert.throws(() => validateDirectory(data));
  }
});
