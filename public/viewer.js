export function mountDirectory() {
  const data = JSON.parse(document.getElementById('directory-data').textContent);
  const root = document.getElementById('directory');
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const paths = {
    people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    search: 'm21 21-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6',
    chat: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z',
    pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    clock: 'M12 8v4l3 2M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0Z',
    phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.79a2 2 0 0 1-.45 2.11L8.07 9.89a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.89.33 1.83.56 2.79.69A2 2 0 0 1 22 16.92Z',
    arrow: 'M7 17 17 7M7 7h10v10',
    close: 'm6 6 12 12M6 18 18 6',
    shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-4-10 3 3 5-6',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.65', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
      svg.setAttribute(key, value);
    }
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function contact(href, label, name, className) {
    const link = el('a', className);
    link.href = href;
    link.append(icon(name), el('span', '', label));
    return link;
  }
  const top = el('header', 'topbar');
  const topInner = el('div', 'topbar-inner');
  const brand = el('a', 'brand');
  brand.href = '#';
  const mark = el('span', 'brand-mark');
  mark.append(icon('people'));
  brand.append(mark, el('span', '', data.settings.name));
  const privacy = el('span', 'privacy-label', 'Our people. Our expertise.');
  privacy.prepend(icon('shield'));
  topInner.append(brand, privacy);
  top.append(topInner);
  const main = el('main', 'page');
  const hero = el('section', 'hero');
  const heroText = el('div', 'hero-copy');
  heroText.append(el('div', 'eyebrow', 'A DIRECTORY BUILT FOR CONNECTION'),
    el('h1', '', data.settings.title), el('p', 'hero-description', data.settings.subtitle));
  const stats = el('div', 'hero-stats');
  const areas = new Set(data.people.map((person) => normalize(person.productArea))).size;
  for (const [number, label] of [[data.people.length, 'people to know'], [areas, 'areas of expertise']]) {
    const stat = el('div', 'hero-stat');
    stat.append(el('span', 'stat-number', String(number).padStart(2, '0')), el('span', 'stat-label', label));
    stats.append(stat);
  }
  hero.append(heroText, stats);
  const searchSection = el('section', 'search-section');
  searchSection.setAttribute('aria-label', 'Find people by expertise');
  const searchBox = el('div', 'search-box');
  searchBox.append(icon('search'));
  const input = el('input');
  input.type = 'search';
  input.id = 'topic-search';
  input.placeholder = 'Who can help with… #identity, #cloud security';
  input.setAttribute('aria-label', 'Search expertise topics');
  input.setAttribute('aria-describedby', 'search-help');
  input.maxLength = 300;
  input.autocomplete = 'off';
  const clear = el('button', 'clear-search');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear search');
  clear.append(icon('close'));
  clear.hidden = true;
  const shortcut = el('kbd', 'shortcut', '/');
  searchBox.append(input, clear, shortcut);
  const help = el('p', 'search-help', 'Search hidden expertise tags. Separate topics with a comma or #. More matching topics appear first.');
  help.id = 'search-help';
  const topicChips = el('div', 'topic-chips');
  searchSection.append(searchBox, help, topicChips);
  const resultsHeader = el('div', 'results-header');
  resultsHeader.append(el('h2', '', 'People & expertise'));
  const resultCount = el('span', 'results-count');
  resultCount.setAttribute('role', 'status');
  resultCount.setAttribute('aria-live', 'polite');
  resultsHeader.append(resultCount);
  const grid = el('div', 'people-grid');
  const empty = el('section', 'empty-state');
  empty.hidden = true;
  const emptyIcon = el('span', 'empty-icon');
  emptyIcon.append(icon('search'));
  const emptyTitle = el('h3');
  const emptyBody = el('p');
  const reset = el('button', 'reset-button', 'Show everyone');
  reset.type = 'button';
  empty.append(emptyIcon, emptyTitle, emptyBody, reset);
  main.append(hero, searchSection, resultsHeader, grid, empty);
  const footer = el('footer', 'page-footer');
  const updated = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(data.updatedAt));
  footer.append(el('span', '', `${data.settings.name} · Updated ${updated}`),
    el('span', '', 'A shared snapshot. Contact details and search tags are included in this file.'));
  main.append(footer);
  root.append(top, main);

  function card(entry, filtered) {
    const person = entry.person;
    const article = el('article', 'person-card');
    article.dataset.personId = person.id;
    const cardTop = el('div', 'card-top');
    const hash = Array.from(person.id).reduce((sum, char) => sum + char.codePointAt(0), 0) % 6;
    const avatar = el('div', `avatar tone-${hash}`);
    if (person.photo) {
      const image = el('img');
      image.src = person.photo;
      image.alt = '';
      image.loading = 'lazy';
      avatar.append(image);
    } else {
      avatar.textContent = initials(person.fullName);
      avatar.setAttribute('aria-hidden', 'true');
    }
    const area = el('span', 'area-chip', person.productArea);
    area.title = person.productArea;
    cardTop.append(avatar, area);
    const identity = el('div', 'card-identity');
    identity.append(el('h3', '', person.fullName), el('p', 'job-title', person.title));
    const summary = el('p', 'coverage-summary', person.summary || `Your contact for ${person.productArea}.`);
    const metadata = el('div', 'card-metadata');
    const place = el('div', 'metadata-row');
    place.append(icon('pin'), el('span', '', person.location));
    const timeRow = el('div', 'metadata-row');
    const time = el('span', 'local-clock', localClock(person.timezone));
    time.dataset.timezone = person.timezone;
    const zone = el('span', 'timezone-name', person.timezone.replaceAll('_', ' '));
    timeRow.append(icon('clock'), time);
    metadata.append(place, timeRow, zone);
    const schedule = el('div', 'work-schedule');
    schedule.append(el('span', 'schedule-label', 'WORKING DAYS'));
    const dayRow = el('div', 'day-row');
    dayRow.setAttribute('aria-label', person.workingDays.length ? `Works ${person.workingDays.join(', ')}` : 'Working days not specified');
    days.forEach((day, index) => {
      const active = person.workingDays.includes(day);
      const pill = el('span', `day-pill${active ? ' is-working' : ''}`, day);
      pill.title = `${dayNames[index]}: ${active ? 'working day' : 'not scheduled'}`;
      dayRow.append(pill);
    });
    schedule.append(dayRow);
    const details = el('div', 'contact-details');
    const email = contact(`mailto:${encodeURIComponent(person.email)}`, person.email, 'mail', 'email-detail');
    email.title = `Email ${person.fullName}`;
    details.append(email);
    if (person.phone) {
      const phone = contact(`tel:${person.phone.replace(/\s*(?:ext\.?|x)\s*/iu, ';ext=').replace(/[()\s.-]/gu, '')}`, person.phone, 'phone', 'phone-detail');
      details.append(phone);
    } else {
      const phone = el('span', 'phone-detail muted', 'Phone not listed');
      phone.prepend(icon('phone'));
      details.append(phone);
    }
    const actions = el('div', 'card-actions');
    const emailAction = contact(`mailto:${encodeURIComponent(person.email)}`, 'Email', 'mail', 'contact-button email-button');
    emailAction.setAttribute('aria-label', `Email ${person.fullName}`);
    const teamsAction = contact(teamsUrl(person), 'Teams chat', 'chat', 'contact-button teams-button');
    teamsAction.setAttribute('aria-label', `Open Teams chat with ${person.fullName}`);
    teamsAction.target = '_blank';
    teamsAction.rel = 'noopener noreferrer';
    actions.append(emailAction, teamsAction);
    const keywords = el('ul', 'expertise-keywords');
    keywords.hidden = true;
    for (const tag of person.tags) keywords.append(el('li', '', tag));
    article.append(cardTop, identity, summary, metadata, schedule, details, actions, keywords);
    if (filtered) {
      const badge = el('span', 'match-badge', `${entry.matches} ${entry.matches === 1 ? 'topic' : 'topics'} matched`);
      article.append(badge);
    }
    return article;
  }
  function render() {
    const topics = parseTopics(input.value);
    const results = rankPeople(data.people, topics);
    clear.hidden = !input.value;
    shortcut.hidden = !!input.value;
    topicChips.replaceChildren();
    for (const [index, topic] of topics.entries()) {
      const chip = el('button', 'topic-chip', topic);
      chip.type = 'button';
      chip.setAttribute('aria-label', `Remove topic ${topic}`);
      chip.append(icon('close'));
      chip.addEventListener('click', () => {
        input.value = topics.filter((_, i) => i !== index).join(', ');
        render(); input.focus();
      });
      topicChips.append(chip);
    }
    resultCount.textContent = topics.length
      ? `${results.length} of ${data.people.length} people · ranked by relevance`
      : `${data.people.length} ${data.people.length === 1 ? 'person' : 'people'} · a world of expertise`;
    grid.replaceChildren(...results.map((entry) => card(entry, topics.length > 0)));
    empty.hidden = results.length > 0;
    if (!results.length) {
      emptyTitle.textContent = data.people.length ? 'No matching expertise. Yet.' : 'Your team directory is taking shape.';
      emptyBody.textContent = data.people.length
        ? `No one is tagged for ${topics.map((topic) => `“${topic}”`).join(' or ')}. Try another topic or ask the directory owner to add a tag.`
        : 'No people have been added to this snapshot. Ask the directory owner for an updated version.';
      reset.hidden = !topics.length;
    }
  }
  const resetSearch = () => { input.value = ''; render(); input.focus(); };
  input.addEventListener('input', render);
  clear.addEventListener('click', resetSearch);
  reset.addEventListener('click', resetSearch);
  document.addEventListener('keydown', (event) => {
    const editing = event.target instanceof HTMLElement && (event.target.matches('input,textarea') || event.target.isContentEditable);
    if (event.key === '/' && !editing) { event.preventDefault(); input.focus(); }
    if (event.key === 'Escape' && document.activeElement === input) resetSearch();
  });
  setInterval(() => {
    document.querySelectorAll('.local-clock').forEach((node) => { node.textContent = localClock(node.dataset.timezone); });
  }, 60_000);
  render();
}
