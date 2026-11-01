import { initials, normalize, parseTopics } from '/search.js';

const $ = (selector) => document.querySelector(selector);
const form = $('#person-form');
const dialog = $('#person-dialog');
const settingsForm = $('#settings-form');
const token = $('meta[name="directory-token"]').content;
let directory;
let editingId = null;
let selectedPhoto = '';
let photoLoading = false;
let busy = false;
let personBaseline = '';
let settingsBaseline = '';
let toastTimer;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(node.namespaceURI, 'use');
  use.setAttribute('href', `#i-${name}`);
  node.append(use);
  return node;
}

function notify(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4200);
}

function showError(message) {
  $('#error-text').textContent = message;
  $('#error-banner').hidden = false;
}

function saveState(message, className = '') {
  const state = $('#save-state');
  state.className = `save-state ${className}`;
  state.replaceChildren(element('span'), document.createTextNode(message));
}

async function fetchJson(path, options) {
  const response = await fetch(path, options);
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || `The request failed (${response.status}).`);
  return value;
}

async function saveDirectory(next) {
  if (busy) throw new Error('Another save is in progress. Please wait.');
  busy = true;
  document.querySelectorAll('[data-write]').forEach((button) => { button.disabled = true; });
  saveState('Saving your changes…', 'is-saving');
  $('#error-banner').hidden = true;
  try {
    directory = await fetchJson('/api/directory', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Directory-Token': token },
      body: JSON.stringify({ ...next, revision: directory.revision }),
    });
    renderPeople();
    saveState('Saved on this computer');
    return directory;
  } catch (error) {
    saveState('Changes not saved', 'is-error');
    throw error;
  } finally {
    busy = false;
    document.querySelectorAll('[data-write]').forEach((button) => { button.disabled = false; });
    $('#save-person').disabled = photoLoading;
  }
}

function renderPeople() {
  $('#people-count').textContent = String(directory.people.length);
  $('#sidebar-count').textContent = String(directory.people.length);
  const query = normalize($('#admin-search').value);
  const people = [...directory.people].sort((a, b) => a.fullName.localeCompare(b.fullName))
    .filter((person) => !query || normalize([person.fullName, person.title, person.productArea, ...person.tags].join(' ')).includes(query));
  const grid = $('#admin-people');
  grid.replaceChildren();
  for (const person of people) {
    const button = element('button', 'admin-person');
    button.type = 'button';
    button.setAttribute('aria-label', `Edit ${person.fullName}`);
    const avatar = element('span', 'person-avatar');
    if (person.photo) {
      const image = element('img');
      image.src = person.photo;
      image.alt = '';
      avatar.append(image);
    } else avatar.textContent = initials(person.fullName);
    const info = element('span', 'person-info');
    info.append(element('h3', '', person.fullName), element('p', '', person.title),
      element('span', 'area-tag', person.productArea),
      element('p', 'person-meta', `${person.location} · ${person.tags.length} expertise tags`));
    const edit = element('span', 'edit-indicator');
    edit.append(icon('edit'));
    button.append(avatar, info, edit);
    button.addEventListener('click', () => openPerson(person));
    grid.append(button);
  }
  $('#admin-empty').hidden = directory.people.length > 0;
  $('#admin-no-results').hidden = !directory.people.length || people.length > 0;
}

function personSnapshot() {
  return JSON.stringify({ fields: [...new FormData(form).entries()], photo: selectedPhoto });
}

function renderPhoto() {
  $('#photo-image').hidden = !selectedPhoto;
  $('#photo-initials').hidden = !!selectedPhoto;
  if (selectedPhoto) $('#photo-image').src = selectedPhoto;
  else $('#photo-image').removeAttribute('src');
  $('#photo-initials').textContent = initials(form.elements.fullName.value) || '+';
  $('#remove-photo').hidden = !selectedPhoto;
}

function renderTags() {
  const tags = parseTopics(form.elements.tags.value.replaceAll('\n', ','));
  $('#tag-preview').replaceChildren(...tags.map((tag) => element('span', '', tag)));
}

function openPerson(person) {
  editingId = person?.id || null;
  selectedPhoto = person?.photo || '';
  form.reset();
  const defaults = person || {
    fullName: '', title: '', productArea: '', summary: '', email: '', teamsEmail: '', phone: '',
    location: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], tags: [],
  };
  for (const key of ['fullName', 'title', 'productArea', 'summary', 'email', 'teamsEmail', 'phone', 'location', 'timezone']) {
    form.elements[key].value = defaults[key];
  }
  form.elements.tags.value = defaults.tags.join(', ');
  form.querySelectorAll('[name="workingDays"]').forEach((checkbox) => { checkbox.checked = defaults.workingDays.includes(checkbox.value); });
  $('#person-dialog-title').textContent = person ? 'A familiar face. A fresh update.' : 'Add a team member';
  $('#save-person').textContent = person ? 'Save changes' : 'Save person';
  $('#delete-person').hidden = !person;
  $('#person-error').hidden = true;
  $('#photo-file').value = '';
  renderPhoto(); renderTags();
  personBaseline = personSnapshot();
  dialog.showModal();
  form.elements.fullName.focus();
}

function closePerson() {
  if (busy) return;
  if (photoLoading) { notify('Your photo is still being prepared. Please wait.'); return; }
  if (personSnapshot() !== personBaseline && !confirm('Discard these unsaved employee changes?')) return;
  dialog.close();
}

function populateSettings() {
  for (const key of ['name', 'title', 'subtitle']) settingsForm.elements[key].value = directory.settings[key];
  settingsBaseline = JSON.stringify([...new FormData(settingsForm)]);
}

function showView(name) {
  if (name === 'people' && JSON.stringify([...new FormData(settingsForm)]) !== settingsBaseline) {
    if (!confirm('Discard your unsaved directory settings?')) return;
    populateSettings();
  }
  $('#people-view').hidden = name !== 'people';
  $('#settings-view').hidden = name !== 'settings';
  for (const view of ['people', 'settings']) {
    const button = $(`#nav-${view}`);
    button.classList.toggle('is-active', name === view);
    if (name === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('#breadcrumb-current').textContent = name === 'people' ? 'People' : 'Directory settings';
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function uploadPhoto(file) {
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, or WebP photo smaller than 8 MB.');
  }
  photoLoading = true;
  $('#save-person').disabled = true;
  try {
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The photo could not be read. Please choose it again.'));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = source;
    try { await image.decode(); }
    catch { throw new Error('This image could not be decoded. Choose a valid PNG, JPEG, or WebP.'); }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not prepare your photo. Try another browser.');
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('The photo has no usable image dimensions.');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, 512, 512);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 512, 512);
    selectedPhoto = canvas.toDataURL('image/jpeg', 0.86);
    renderPhoto();
    $('#person-error').hidden = true;
  } finally {
    photoLoading = false;
    $('#save-person').disabled = busy;
  }
}

$('#add-person').addEventListener('click', () => openPerson());
$('#empty-add').addEventListener('click', () => openPerson());
$('#close-person').addEventListener('click', closePerson);
$('#cancel-person').addEventListener('click', closePerson);
dialog.addEventListener('cancel', (event) => { event.preventDefault(); closePerson(); });
$('#nav-people').addEventListener('click', () => showView('people'));
$('#nav-settings').addEventListener('click', () => showView('settings'));
$('#admin-search').addEventListener('input', renderPeople);
$('#dismiss-error').addEventListener('click', () => { $('#error-banner').hidden = true; });
form.elements.fullName.addEventListener('input', renderPhoto);
form.elements.tags.addEventListener('input', renderTags);
$('#remove-photo').addEventListener('click', () => {
  selectedPhoto = ''; $('#photo-file').value = ''; renderPhoto();
});
$('#photo-file').addEventListener('change', async (event) => {
  try { await uploadPhoto(event.target.files[0]); }
  catch (error) { $('#person-error').textContent = error.message; $('#person-error').hidden = false; }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (photoLoading) { notify('Wait for the photo to finish preparing.'); return; }
  const fields = new FormData(form);
  const person = {
    id: editingId || crypto.randomUUID(),
    ...Object.fromEntries(['fullName', 'title', 'productArea', 'summary', 'email', 'teamsEmail', 'phone', 'location', 'timezone'].map((key) => [key, fields.get(key).trim()])),
    workingDays: fields.getAll('workingDays'),
    tags: parseTopics(fields.get('tags').replaceAll('\n', ',')),
    photo: selectedPhoto,
  };
  const people = editingId ? directory.people.map((item) => item.id === editingId ? person : item) : [...directory.people, person];
  try {
    await saveDirectory({ ...directory, people });
    dialog.close(); notify(`${person.fullName} is saved. Export a fresh HTML to share the update.`);
  } catch (error) {
    $('#person-error').textContent = error.message; $('#person-error').hidden = false;
  }
});

$('#delete-person').addEventListener('click', async () => {
  const person = directory.people.find((item) => item.id === editingId);
  if (!person || !confirm(`Delete ${person.fullName} from this directory? Already-shared HTML files will not change.`)) return;
  try {
    await saveDirectory({ ...directory, people: directory.people.filter((item) => item.id !== editingId) });
    dialog.close(); notify(`${person.fullName} was removed from the local directory.`);
  } catch (error) {
    $('#person-error').textContent = error.message; $('#person-error').hidden = false;
  }
});

settingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const settings = Object.fromEntries(new FormData(settingsForm));
    await saveDirectory({ ...directory, settings });
    populateSettings(); notify('Your directory settings are saved.');
  } catch (error) { showError(error.message); }
});

$('#export-html').addEventListener('click', async () => {
  const button = $('#export-html');
  button.disabled = true;
  try {
    const response = await fetch('/export.html');
    if (!response.ok) {
      const body = await response.json();
      throw new Error(body.error || 'Your directory could not be exported.');
    }
    const filename = /filename="([^"]+)"/u.exec(response.headers.get('Content-Disposition') || '')?.[1] || 'team-directory.html';
    download(await response.blob(), filename);
    notify('HTML exported. Share the file; recipients can open it in their browser.');
  } catch (error) { showError(error.message); }
  finally { button.disabled = false; }
});

$('#backup-json').addEventListener('click', () => {
  download(new Blob([JSON.stringify(directory, null, 2) + '\n'], { type: 'application/json' }), 'teamspace-directory-backup.json');
  notify('JSON backup downloaded. Keep it private; it includes all directory data.');
});
$('#import-json').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('Import files must be smaller than 20 MB.');
    let incoming;
    try { incoming = JSON.parse(await file.text()); }
    catch { throw new Error('This file is not valid JSON. Choose a Teamspace JSON backup.'); }
    if (!confirm('Replace the local directory with this JSON file? Download a backup first if you want to keep the current version.')) return;
    await saveDirectory(incoming);
    populateSettings(); notify('Directory imported and saved on this computer.');
  } catch (error) { showError(error.message); }
  finally { event.target.value = ''; }
});
$('#load-sample').addEventListener('click', async () => {
  if (!confirm('Load six fictional sample people? These are examples, not your real colleagues.')) return;
  try {
    const sample = await fetchJson('/api/sample');
    await saveDirectory(sample);
    populateSettings(); notify('Fictional sample directory loaded. Edit or delete the sample people before sharing.');
  } catch (error) { showError(error.message); }
});

window.addEventListener('beforeunload', (event) => {
  if ((dialog.open && personSnapshot() !== personBaseline)
    || (directory && JSON.stringify([...new FormData(settingsForm)]) !== settingsBaseline)) {
    event.preventDefault();
    event.returnValue = '';
  }
});

for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
  const label = element('label');
  const input = element('input');
  input.type = 'checkbox'; input.name = 'workingDays'; input.value = day;
  label.append(input, element('span', '', day));
  $('#weekday-picker').append(label);
}
for (const zone of ['UTC', ...Intl.supportedValuesOf('timeZone')]) {
  const option = element('option');
  option.value = zone;
  $('#timezones').append(option);
}
try {
  document.querySelectorAll('[data-write]').forEach((button) => { button.disabled = true; });
  directory = await fetchJson('/api/directory');
  renderPeople(); populateSettings();
  document.querySelectorAll('button[disabled]').forEach((button) => { button.disabled = false; });
  $('#admin-search').disabled = false;
  saveState('Saved on this computer');
} catch (error) {
  showError(`${error.message} Reload the page to try again.`);
  saveState('Directory unavailable', 'is-error');
}
