// Helpers that turn a published playlist from the API into what the rider pages show.
// Nothing here talks to the server.

export const SERVICES = ['Apple Music', 'Spotify', 'YouTube'];

const URL_FIELD = {
  'Apple Music': 'apple_music_url',
  Spotify: 'spotify_url',
  YouTube: 'youtube_url',
};

const SEARCH_URL = {
  'Apple Music': (q) => `https://music.apple.com/us/search?term=${encodeURIComponent(q)}`,
  Spotify: (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`,
  YouTube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
};

// Malcolm's regular 60-minute class: songs 1-2 warm up, 3-12 are the ride,
// anything after that is a backup he may not have played.
export const WARMUP_COUNT = 2;
export const MAIN_COUNT = 12;

export function mmss(seconds) {
  if (!seconds && seconds !== 0) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function minutes(seconds) {
  return `${Math.round(seconds / 60)} min`;
}

// iTunes playlist names look like "Equinox 09-15-24" or
// "Equinox 08-31-25 Endurance Hour 4x10". Split into studio and theme.
const NAME_DATE = /\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g;

export function describeClass(playlist) {
  const raw = (playlist.title || '').trim();
  const date = playlist.class_date ? new Date(playlist.class_date) : null;
  const m = raw.match(NAME_DATE);
  let studio = '';
  let theme = raw;
  if (m) {
    const first = raw.indexOf(m[0]);
    studio = raw.slice(0, first).trim();
    theme = raw.slice(first).replace(NAME_DATE, '').replace(/^[\s\-–·]+/, '').trim().replace(/^\((.*)\)$/, '$1').trim();
  }
  const weekday = date ? date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) : '';
  const name = theme || (weekday ? `${weekday} Ride` : raw || 'Class');
  return { name, studio, type: classType(`${raw} ${playlist.description || ''}`) };
}

// Card colors by kind of class. Matches the approved design.
const TYPES = [
  { key: 'Endurance', test: /endurance|long ride|hour/i, bg: 'rgba(46,160,110,.10)', border: 'rgba(46,160,110,.35)', chip: '#1E7A52' },
  { key: 'Sprints', test: /sprint|interval|hiit|tabata/i, bg: 'rgba(240,120,60,.12)', border: 'rgba(240,120,60,.40)', chip: '#B8501F' },
  { key: 'Climb', test: /hill|climb/i, bg: 'rgba(35,64,232,.08)', border: 'rgba(35,64,232,.35)', chip: '#2340E8' },
  { key: 'Theme', test: /theme|night|\b[0-9]0s\b|tribute|holiday/i, bg: 'rgba(150,80,210,.10)', border: 'rgba(150,80,210,.35)', chip: '#7A3BB0' },
];
const RIDE = { key: 'Ride', bg: 'rgba(35,64,232,.08)', border: 'rgba(35,64,232,.35)', chip: '#2340E8' };

export function classType(text) {
  return TYPES.find((t) => t.test.test(text)) || RIDE;
}

export function formatDate(iso, opts) {
  if (!iso) return '';
  // Class dates are calendar dates; show them as stored so they don't shift a day.
  return new Date(iso).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
}

// "Frisson (Original Mix)" -> title "Frisson", mix "Original Mix".
const MIX = /\s*[([]([^()[\]]*(?:mix|remix|edit|version|dub|vip|rework|bootleg|remaster(?:ed)?)[^()[\]]*)[)\]]\s*$/i;

export function splitMix(title) {
  const m = (title || '').match(MIX);
  if (!m) return { title, mix: '' };
  return { title: title.slice(0, m.index).trim(), mix: m[1].trim() };
}

export function sortedTracks(playlist) {
  return [...(playlist.tracks || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
}

function sectionOf(i, total) {
  if (i < WARMUP_COUNT) return 'warmup';
  if (i < MAIN_COUNT || total <= MAIN_COUNT) return 'ride';
  return 'backup';
}

export const SECTION_LABEL = {
  warmup: { head: 'Warm-up', note: (a, b) => `Songs ${a} to ${b}` },
  ride: { head: 'The ride', note: (a, b) => `Songs ${a} to ${b}` },
  backup: { head: 'Backup songs', note: () => 'Ready in case a song won’t play or gets swapped. These may not have been played.' },
};

// Where a song can be heard, and what its Play button should open.
export function playTarget(track, service) {
  const links = SERVICES.filter((s) => track[URL_FIELD[s]]).map((s) => ({ service: s, url: track[URL_FIELD[s]] }));
  const query = `${track.title} ${track.artist}`.trim();
  const chosen = links.find((l) => l.service === service);
  if (chosen) return { links, label: service, url: chosen.url, solid: true, aria: `Play ${track.title} in ${service}` };
  if (links.length) return { links, label: links[0].service, url: links[0].url, solid: true, aria: `Play ${track.title} in ${links[0].service}` };
  return { links, label: 'Search', url: SEARCH_URL[service](query), solid: false, aria: `Search ${service} for ${track.title}` };
}

// Everything the class table needs, in play order.
export function buildRows(playlist) {
  const tracks = sortedTracks(playlist);
  const total = tracks.length;
  let clock = 0;
  return tracks.map((t, i) => {
    const section = sectionOf(i, total);
    const prev = i > 0 ? sectionOf(i - 1, total) : null;
    const start = clock;
    if (section !== 'backup') clock += t.duration || 0;
    const { title, mix } = splitMix(t.title);
    return { track: t, n: i + 1, title, mix, section, startsSection: section !== prev, start };
  });
}

export function summarize(rows) {
  const main = rows.filter((r) => r.section !== 'backup');
  const backups = rows.length - main.length;
  const seconds = main.reduce((s, r) => s + (r.track.duration || 0), 0);
  const bpms = main.map((r) => r.track.bpm).filter(Boolean);
  const sectionRange = (sec) => {
    const ns = rows.filter((r) => r.section === sec).map((r) => r.n);
    return ns.length ? [ns[0], ns[ns.length - 1]] : null;
  };
  return {
    mainCount: main.length,
    backups,
    seconds,
    bpmMin: bpms.length ? Math.min(...bpms) : null,
    bpmMax: bpms.length ? Math.max(...bpms) : null,
    ranges: { warmup: sectionRange('warmup'), ride: sectionRange('ride'), backup: sectionRange('backup') },
  };
}
