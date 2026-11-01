import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTopics, rankPeople, teamsUrl, localClock } from '../lib/search.js';
import { sample } from './helpers.js';

test('commas and hashtags separate topics while phrases and Unicode are preserved', () => {
  assert.deepEqual(parseTopics(' #Cloud security, #identity##EMAIL, identity, Émail '), ['Cloud security', 'identity', 'EMAIL']);
  assert.deepEqual(parseTopics(' ### , '), []);
});

test('any-topic search ranks topic coverage first, then exact-match relevance', () => {
  const people = [
    { id: 'a', fullName: 'A', tags: ['identity'] },
    { id: 'b', fullName: 'B', tags: ['identity', 'email'] },
    { id: 'c', fullName: 'C', tags: ['identity protection'] },
  ];
  const result = rankPeople(people, parseTopics('#identity #email'));
  assert.deepEqual(result.map(({ person }) => person.id), ['b', 'a', 'c']);
  assert.equal(result[0].matches, 2);
});

test('unknown topics are empty and visible profile text is not a substitute for tags', () => {
  const person = { id: 'a', fullName: 'Cloud Security', productArea: 'Cloud security', tags: ['email'] };
  assert.deepEqual(rankPeople([person], ['cloud security']), []);
  assert.deepEqual(rankPeople(sample.people, ['not-a-real-topic']), []);
});

test('word and phrase prefixes are useful without matching AI inside email', () => {
  assert.equal(rankPeople([{ id: 'a', fullName: 'A', tags: ['email'] }], ['ai']).length, 0);
  assert.equal(rankPeople([{ id: 'a', fullName: 'A', tags: ['cloud security'] }], ['cloud sec']).length, 1);
  assert.equal(rankPeople([{ id: 'a', fullName: 'A', tags: ['phishing'] }], ['phish']).length, 1);
  assert.equal(rankPeople([{ id: 'a', fullName: 'A', tags: ['sécurité'] }], ['securite']).length, 1);
});

test('Teams uses an optional different account and safely encodes the recipient', () => {
  const person = { email: 'alex@example.com', teamsEmail: 'alex+teams@example.com' };
  assert.equal(new URL(teamsUrl(person)).searchParams.get('users'), person.teamsEmail);
  assert.equal(new URL(teamsUrl({ ...person, teamsEmail: '' })).searchParams.get('users'), person.email);
});

test('local clock uses the employee time zone and adjusts daylight-saving offsets', () => {
  assert.equal(localClock('Asia/Kolkata', new Date('2026-01-01T12:00:00Z')), '17:30 · UTC+5:30');
  assert.match(localClock('Europe/London', new Date('2026-07-01T12:00:00Z')), /13:00 · UTC\+1/u);
});
