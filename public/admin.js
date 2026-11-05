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
const coworkDialog = $('#cowork-dialog');
let coworkJob = null;
let coworkRunning = false;
let coworkPolling = false;
let coworkRows = [];
let coworkReports = null;
let coworkSearchResults = null;
let coworkOwner = '';
const coworkSelected = new Map();
const coworkFields = [
  ['fullName', 'Full name', 100], ['email', 'Email address', 254],
  ['teamsEmail', 'Teams account', 254], ['phone', 'Phone number', 50],
  ['title', 'Job title', 100], ['productArea', 'Product area / department', 160],
  ['location', 'Location', 100], ['timezone', 'Time zone', 80],
];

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
  if (!response.ok) {
    const error = new Error(value.error || `The request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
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
    if (coworkReports !== null || coworkSearchResults !== null) renderCoworkPicker();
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

function closeAddMenu() {
  $('#add-menu').hidden = true;
  $('#add-options').setAttribute('aria-expanded', 'false');
}

$('#add-options').addEventListener('click', () => {
  const open = $('#add-menu').hidden;
  $('#add-menu').hidden = !open;
  $('#add-options').setAttribute('aria-expanded', String(open));
  if (open) $('#add-person').focus();
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.add-options')) closeAddMenu();
});
$('#add-menu').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { closeAddMenu(); $('#add-options').focus(); }
});
$('#add-person').addEventListener('click', () => { closeAddMenu(); openPerson(); });
$('#import-cowork').addEventListener('click', () => {
  closeAddMenu();
  void openCowork();
});
$('#import-progress').addEventListener('click', () => { void openCowork(); });
async function openCowork() {
  coworkDialog.showModal();
  if (coworkRunning) { if (coworkJob && !coworkPolling) void pollCowork(); return; }
  if (coworkReports !== null || coworkSearchResults !== null || !$('#cowork-review').hidden) {
    renderCoworkPicker(); return;
  }
  coworkControls(true);
  try {
    const current = await fetchJson('/api/workiq', { headers: { 'X-Directory-Token': token } });
    if (current.status === 'running') {
      coworkJob = current.id;
      coworkControls(true);
      $('#cowork-status').textContent = 'Resuming the background employee lookup…';
      void pollCowork();
    } else {
      coworkControls(false);
      void startCowork({ action: 'reports' });
    }
  } catch (error) { coworkControls(false); coworkError(error.message); }
}
$('#close-cowork').addEventListener('click', () => { coworkDialog.close(); });
$('#hide-cowork').addEventListener('click', () => { coworkDialog.close(); });

function coworkError(message) {
  $('#cowork-error').textContent = message;
  $('#cowork-error').hidden = false;
}

function coworkControls(running) {
  coworkRunning = running;
  $('#cowork-picker').disabled = running;
  $('#start-cowork').disabled = running || coworkSelected.size === 0;
  $('#back-cowork').disabled = running;
  $('#cancel-cowork').hidden = !running;
  $('#cancel-cowork').disabled = !coworkJob;
  $('#import-progress').hidden = !coworkJob && !running;
  $('#import-progress').textContent = running ? 'Employee lookup running… View import' : 'View employee import';
}

function coveredByDirectory(profile) {
  const accounts = new Set([profile.email, profile.teamsEmail].filter(Boolean).map((value) => value.toLowerCase()));
  return directory.people.some((person) => [person.email, person.teamsEmail].some((value) => value && accounts.has(value.toLowerCase())));
}

function renderCoworkPicker() {
  for (const [id, person] of coworkSelected) {
    if (coveredByDirectory(person)) coworkSelected.delete(id);
  }
  const people = coworkSearchResults ?? coworkReports ?? [];
  const list = $('#cowork-list');
  list.replaceChildren();
  $('#cowork-list-title').textContent = coworkSearchResults === null ? 'My direct reports' : 'Search results';
  $('#show-reports').hidden = coworkSearchResults === null;
  $('#cowork-owner').textContent = coworkSearchResults === null && coworkOwner ? `Reporting to ${coworkOwner}` : '';
  if (!people.length && !coworkRunning) {
    list.append(element('p', 'field-hint', coworkSearchResults === null
      ? 'No direct reports were returned. Search the directory to find a colleague.'
      : 'No matching people. Try another name or work email.'));
  }
  for (const person of [...people].sort((a, b) => a.fullName.localeCompare(b.fullName))) {
    const reason = coveredByDirectory(person) ? 'Already in Teamspace' : person.unavailable;
    const row = element('label', `employee-row${reason ? ' is-covered' : ''}`);
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', `Select ${person.fullName || person.email || person.id} (${person.email || person.id})`);
    checkbox.disabled = Boolean(reason);
    checkbox.checked = !reason && coworkSelected.has(person.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked && coworkSelected.size >= 50) {
        checkbox.checked = false; coworkError('Select up to 50 employees per import.'); return;
      }
      if (checkbox.checked) coworkSelected.set(person.id, person);
      else coworkSelected.delete(person.id);
      renderCoworkSelection();
    });
    const info = element('span', 'employee-row-info');
    info.append(element('strong', '', person.fullName || 'Unnamed directory profile'),
      element('small', '', [person.title, person.productArea].filter(Boolean).join(' · ')),
      element('small', '', [person.email, person.location].filter(Boolean).join(' · ')));
    row.append(checkbox, element('span', 'person-avatar', initials(person.fullName)), info);
    if (reason) row.append(element('span', 'employee-row-status', reason));
    list.append(row);
  }
  renderCoworkSelection();
}

function renderCoworkSelection() {
  $('#cowork-selection-count').textContent = `${coworkSelected.size} selected · 50 maximum`;
  $('#start-cowork').textContent = coworkSelected.size ? `Review selected (${coworkSelected.size})` : 'Review selected';
  $('#start-cowork').disabled = coworkRunning || !coworkSelected.size;
  $('#cowork-selection').replaceChildren(...[...coworkSelected.values()].map((person) => {
    const remove = element('button', 'button button-light', `${person.fullName} ×`);
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${person.fullName} from selection`);
    remove.addEventListener('click', () => { coworkSelected.delete(person.id); renderCoworkPicker(); });
    return remove;
  }));
}

function coworkReview(show) {
  $('#cowork-picker').hidden = show;
  $('#cowork-review').hidden = !show;
  $('#back-cowork').hidden = !show;
  $('#start-cowork').hidden = show;
  if (!show) $('#save-cowork').hidden = true;
}

function renderCoworkResults(job) {
  coworkReview(true);
  const container = $('#cowork-results');
  container.replaceChildren();
  coworkRows = [];
  for (const warning of job.warnings) container.append(element('p', 'import-issue', warning));
  const emails = new Set();
  let matched = 0;
  for (const result of job.results) {
    const card = element('section', 'import-card');
    card.append(element('h3', '', result.request));
    if (!result.person) {
      card.append(element('p', 'import-issue', result.issue));
      container.append(card);
      continue;
    }
    const duplicate = coveredByDirectory(result.person) || emails.has(result.person.email.toLowerCase());
    emails.add(result.person.email.toLowerCase());
    if (duplicate) {
      card.append(element('p', 'import-issue', 'Skipped: this email already exists in the directory or this import. Existing people are never overwritten.'));
      container.append(card);
      continue;
    }
    matched++;
    const checkbox = element('input');
    checkbox.type = 'checkbox'; checkbox.checked = true;
    const label = element('label', 'import-select');
    label.append(checkbox, document.createTextNode(`Import ${result.person.fullName}`));
    card.append(label, element('p', 'import-source', `Directory source: ${result.source}`));
    if (result.issue) card.append(element('p', 'import-issue', result.issue));
    const grid = element('div', 'field-grid');
    const inputs = {};
    for (const [key, caption, max] of coworkFields) {
      const fieldLabel = element('label', '', caption);
      const input = element('input');
      input.value = result.person[key]; input.maxLength = max;
      input.type = key === 'email' || key === 'teamsEmail' ? 'email' : key === 'phone' ? 'tel' : 'text';
      input.required = !['teamsEmail', 'phone'].includes(key);
      if (key === 'timezone') input.setAttribute('list', 'timezones');
      inputs[key] = input;
      fieldLabel.append(input);
      grid.append(fieldLabel);
    }
    checkbox.addEventListener('change', () => {
      Object.values(inputs).forEach((input) => { input.disabled = !checkbox.checked; });
    });
    card.append(grid);
    card.append(element('p', 'field-hint', 'Blank details were not available. Complete required fields or deselect this person. Working days, photos, and expertise tags are not inferred; add them later in the employee editor.'));
    coworkRows.push({ checkbox, inputs });
    container.append(card);
  }
  $('#save-cowork').hidden = matched === 0;
  $('#cowork-status').textContent = `${matched} new profile${matched === 1 ? '' : 's'} ready for review. Nothing has been saved.`;
}

async function pollCowork() {
  if (coworkPolling || !coworkJob) return;
  coworkPolling = true;
  const id = coworkJob;
  try {
    while (coworkRunning && coworkJob === id) {
      const job = await fetchJson(`/api/workiq?id=${encodeURIComponent(id)}`, { headers: { 'X-Directory-Token': token } });
      if (!coworkRunning || coworkJob !== id) return;
      if (job.status !== 'running') {
        coworkControls(false);
        if (job.status === 'ready') {
          if (job.action === 'profiles') {
            renderCoworkResults(job);
            notify('Employee profiles loaded. Review the import before saving.');
          } else {
            coworkReview(false);
            if (job.action === 'reports') {
              coworkReports = job.people; coworkSearchResults = null; coworkOwner = job.owner;
            } else coworkSearchResults = job.people;
            renderCoworkPicker();
            $('#cowork-status').textContent = job.action === 'reports'
              ? `${job.people.length} direct report${job.people.length === 1 ? '' : 's'} loaded. Select employees to import.`
              : `${job.people.length} search result${job.people.length === 1 ? '' : 's'}.${job.hasMore ? ' More matches exist; refine your search.' : ''} Select the right profile by title, department, and email.`;
          }
        } else {
          $('#cowork-status').textContent = job.status === 'cancelled' ? 'Lookup cancelled. Nothing was saved.' : 'Lookup failed. Nothing was saved.';
          if (job.error) coworkError(job.error);
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  } catch (error) {
    if (error.status === 404) {
      coworkJob = null;
      coworkControls(false);
      $('#cowork-status').textContent = 'Lookup expired. Nothing was saved.';
    }
    coworkError(error.status === 404 ? error.message : `${error.message} Reopen this import to check the background lookup.`);
  } finally {
    coworkPolling = false;
    if (coworkRunning && coworkJob !== id) void pollCowork();
  }
}

async function startCowork(input) {
  if (coworkRunning) return;
  $('#cowork-error').hidden = true;
  if (input.action === 'profiles') {
    $('#cowork-results').replaceChildren(); coworkRows = [];
  }
  coworkReview(false);
  coworkJob = null;
  coworkControls(true);
  $('#cowork-status').textContent = input.action === 'reports'
    ? 'Loading all your direct reports from WorkIQ… You can close this dialog while it runs.'
    : input.action === 'search' ? 'Searching your organization… You can close this dialog while it runs.'
      : 'Fetching selected employee profiles… You can close this dialog while it runs.';
  try {
    const job = await fetchJson('/api/workiq', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Directory-Token': token },
      body: JSON.stringify(input),
    });
    coworkJob = job.id;
    coworkControls(true);
    void pollCowork();
  } catch (error) {
    coworkControls(false);
    $('#cowork-status').textContent = 'Lookup could not start.';
    coworkError(error.message);
  }
}

$('#cowork-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!$('#cowork-review').hidden || coworkRunning) return;
  if (!$('#cowork-search').value.trim() || !$('#cowork-search').reportValidity()) {
    coworkError('Enter at least two characters of a name or work email.'); return;
  }
  void startCowork({ action: 'search', query: $('#cowork-search').value });
});
$('#refresh-cowork').addEventListener('click', () => { void startCowork({ action: 'reports' }); });
$('#show-reports').addEventListener('click', () => {
  if (coworkReports === null) { void startCowork({ action: 'reports' }); return; }
  coworkSearchResults = null; $('#cowork-search').value = ''; renderCoworkPicker();
  $('#cowork-status').textContent = 'Showing your direct reports. Selections from search are kept.';
});
$('#select-cowork').addEventListener('click', () => {
  const people = coworkSearchResults ?? coworkReports ?? [];
  let omitted = false;
  for (const person of people) {
    if (coveredByDirectory(person) || person.unavailable || coworkSelected.has(person.id)) continue;
    if (coworkSelected.size >= 50) { omitted = true; continue; }
    coworkSelected.set(person.id, person);
  }
  renderCoworkPicker();
  if (omitted) {
    coworkError('The 50-person selection limit was reached. Import another batch for the remaining employees.');
  }
});
$('#clear-cowork').addEventListener('click', () => { coworkSelected.clear(); renderCoworkPicker(); });
$('#back-cowork').addEventListener('click', () => {
  if (coworkRows.length && !confirm('Discard unsaved profile edits and return to employee selection?')) return;
  coworkRows = [];
  coworkReview(false); renderCoworkPicker();
  $('#cowork-status').textContent = 'Select employees to import.';
  if (coworkReports === null && coworkSearchResults === null) void startCowork({ action: 'reports' });
});
$('#start-cowork').addEventListener('click', () => {
  if (!coworkSelected.size) { coworkError('Select at least one employee.'); return; }
  void startCowork({ action: 'profiles', ids: [...coworkSelected.keys()] });
});

$('#cancel-cowork').addEventListener('click', async () => {
  if (!coworkJob) return;
  try {
    await fetchJson(`/api/workiq?id=${encodeURIComponent(coworkJob)}`, {
      method: 'DELETE', headers: { 'X-Directory-Token': token },
    });
    coworkControls(false);
    $('#cowork-status').textContent = 'Lookup cancelled. Nothing was saved.';
  } catch (error) { coworkError(error.message); }
});

$('#save-cowork').addEventListener('click', async () => {
  if (busy) return;
  $('#cowork-error').hidden = true;
  const selected = coworkRows.filter((row) => row.checkbox.checked);
  if (!selected.length) { coworkError('Select at least one new employee to import.'); return; }
  for (const row of selected) {
    for (const input of Object.values(row.inputs)) {
      if (!input.reportValidity()) return;
    }
  }
  const people = selected.map(({ inputs }) => ({
    id: crypto.randomUUID(),
    ...Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()])),
    summary: '', workingDays: [], tags: [], photo: '',
  }));
  try {
    await saveDirectory({ ...directory, people: [...directory.people, ...people] });
    coworkDialog.close();
    coworkJob = null; coworkRows = []; coworkSelected.clear();
    $('#cowork-results').replaceChildren();
    $('#save-cowork').hidden = true;
    $('#cowork-status').textContent = '';
    coworkReview(false); renderCoworkPicker();
    coworkControls(false);
    notify(`${people.length} employees imported and saved locally. Export a fresh HTML to share them.`);
  } catch (error) { coworkError(error.message); }
});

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
  if (coworkRunning || coworkRows.length || coworkSelected.size || (dialog.open && personSnapshot() !== personBaseline)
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
