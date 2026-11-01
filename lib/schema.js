import { normalize } from './search.js';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MAX_BODY_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 512 * 1024;

export class ValidationError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.name = 'ValidationError';
    this.fields = fields;
  }
}

function record(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${path} must be an object.`);
  }
}

function text(value, path, max, required = false) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) {
    throw new ValidationError(`${path} must be text with at most ${max} characters.`, { [path]: 'Invalid text.' });
  }
  const result = value.trim();
  if (required && !result) throw new ValidationError(`${path} is required.`, { [path]: 'Required.' });
  return result;
}

function email(value, path, required) {
  const result = text(value, path, 254, required);
  if (result && !/^[^\s@<>"&?:/\\,;#%]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/iu.test(result)) {
    throw new ValidationError(`${path} must be a valid email address.`, { [path]: 'Enter a valid email address.' });
  }
  return result;
}

function photo(value, path) {
  const result = text(value, path, Math.ceil(MAX_PHOTO_BYTES * 4 / 3) + 100);
  if (!result) return '';
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/u.exec(result);
  if (!match || match[2].length % 4 !== 0) throw new ValidationError(`${path} must be an embedded PNG, JPEG, or WebP.`);
  const bytes = Buffer.from(match[2], 'base64');
  const valid = (match[1] === 'png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (match[1] === 'jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    || (match[1] === 'webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP');
  if (!valid || bytes.length > MAX_PHOTO_BYTES) throw new ValidationError(`${path} is invalid or larger than 512 KB.`);
  return result;
}

export function validateDirectory(value) {
  record(value, 'Directory');
  if (value.schemaVersion !== 1) throw new ValidationError('This file uses an unsupported directory format.');
  if (!Number.isSafeInteger(value.revision) || value.revision < 0) throw new ValidationError('Invalid directory revision.');
  if (!Array.isArray(value.people) || value.people.length > 500) {
    throw new ValidationError('A directory must contain an employee list with at most 500 people.');
  }
  record(value.settings, 'Settings');
  const settings = {
    name: text(value.settings.name, 'Directory name', 70, true),
    title: text(value.settings.title, 'Page headline', 90, true),
    subtitle: text(value.settings.subtitle, 'Page description', 220),
  };
  const ids = new Set();
  const emails = new Set();
  const people = value.people.map((input, index) => {
    const label = `Person ${index + 1}`;
    record(input, label);
    const id = text(input.id, `${label} ID`, 80, true);
    if (!/^[a-z0-9_-]+$/iu.test(id) || ids.has(id)) throw new ValidationError('Every person must have a unique, valid ID.');
    ids.add(id);
    const person = {
      id,
      fullName: text(input.fullName, 'Full name', 100, true),
      title: text(input.title, 'Job title', 100, true),
      productArea: text(input.productArea, 'Product area', 160, true),
      summary: text(input.summary, 'Coverage summary', 660),
      email: email(input.email, 'Email', true),
      teamsEmail: email(input.teamsEmail, 'Teams account', false),
      phone: text(input.phone, 'Phone', 50),
      location: text(input.location, 'Location', 100, true),
      timezone: text(input.timezone, 'Time zone', 80, true),
      photo: photo(input.photo, `${label} photo`),
    };
    if (emails.has(person.email.toLowerCase())) throw new ValidationError(`The email ${person.email} is used more than once.`);
    emails.add(person.email.toLowerCase());
    if (person.phone && !/^\+?[\d() .-]+(?:\s*(?:x|ext\.?)\s*\d+)?$/iu.test(person.phone)) {
      throw new ValidationError('Phone must contain a phone number, optionally followed by an extension.');
    }
    try { new Intl.DateTimeFormat('en', { timeZone: person.timezone }).format(); }
    catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new ValidationError(`Unknown time zone: ${person.timezone}.`);
    }
    if (!Array.isArray(input.workingDays) || input.workingDays.some((day) => !DAYS.includes(day))) {
      throw new ValidationError('Working days must use Mon, Tue, Wed, Thu, Fri, Sat, or Sun.');
    }
    person.workingDays = DAYS.filter((day) => input.workingDays.includes(day));
    if (!Array.isArray(input.tags) || input.tags.length > 50) throw new ValidationError('Use at most 50 expertise tags per person.');
    const keys = new Set();
    person.tags = input.tags.map((tag) => text(tag, 'Expertise tag', 64, true)).filter((tag) => {
      const key = normalize(tag);
      if (!key) throw new ValidationError('Expertise tags must contain letters or numbers.');
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
    return person;
  });
  if (typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))) {
    throw new ValidationError('The directory needs a valid last-updated timestamp.');
  }
  return { schemaVersion: 1, revision: value.revision, updatedAt: value.updatedAt, settings, people };
}

export function emptyDirectory() {
  return {
    schemaVersion: 1, revision: 0, updatedAt: new Date().toISOString(),
    settings: {
      name: 'Teamspace',
      title: 'Great work starts with the right person.',
      subtitle: 'Explore the people behind the work. Find an expert, discover a connection, and start a conversation.',
    },
    people: [],
  };
}
