export function normalize(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function parseTopics(value) {
  const seen = new Set();
  return String(value).split(/[,#]+/u).map((topic) => topic.trim()).filter((topic) => {
    const key = normalize(topic);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function rankPeople(people, topics) {
  const queries = topics.map(normalize).filter(Boolean);
  return people.map((person) => {
    const tags = person.tags.map(normalize);
    let score = 0;
    let matches = 0;
    for (const query of queries) {
      let best = 0;
      for (const tag of tags) {
        if (tag === query) best = Math.max(best, 100);
        else if (tag.startsWith(`${query} `)) best = Math.max(best, 85);
        else if (` ${tag} `.includes(` ${query} `)) best = Math.max(best, 75);
        else if (query.length >= 3 && (tag.startsWith(query) || tag.split(' ').some((word) => word.startsWith(query)))) {
          best = Math.max(best, 45);
        }
      }
      if (best) { matches += 1; score += best; }
    }
    return { person, matches, score };
  }).filter((entry) => !queries.length || entry.matches > 0)
    .sort((a, b) => b.matches - a.matches || b.score - a.score
      || a.person.fullName.localeCompare(b.person.fullName, 'en')
      || a.person.id.localeCompare(b.person.id));
}

export function initials(name) {
  const words = String(name).trim().split(/\s+/u).filter(Boolean);
  return words.length ? `${Array.from(words[0])[0]}${words.length > 1 ? Array.from(words.at(-1))[0] : ''}`.toLocaleUpperCase() : '?';
}

export function teamsUrl(person) {
  return `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(person.teamsEmail || person.email)}`;
}

export function localClock(timezone, date = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
  const offset = new Intl.DateTimeFormat('en', {
    timeZone: timezone, timeZoneName: 'shortOffset',
  }).formatToParts(date).find((part) => part.type === 'timeZoneName').value.replace('GMT', 'UTC');
  return `${time} · ${offset}`;
}
