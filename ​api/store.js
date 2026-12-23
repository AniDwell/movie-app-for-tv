'use strict';

const fs = require('fs');
const { DATA_DIR, DB_FILE } = require('./config');

const SEED_CATALOG = [
  {
    id: 'midnight-signal',
    title: 'Midnight Signal',
    type: 'series',
    year: 2026,
    duration: '24m / ep',
    genres: ['Sci-Fi', 'Thriller'],
    rating: 'TV-14',
    synopsis:
      'A late-night radio operator picks up repeating number broadcasts from a decommissioned weather tower that predict blackouts across the city.',
    posterUrl: '',
    custom: false,
    episodes: [
      {
        id: 'ep-1',
        number: 1,
        title: 'Dead Air',
        duration: '24m',
        localFile: 'midnight-signal-ep1.mp4',
        streamUrl: '',
      },
      {
        id: 'ep-2',
        number: 2,
        title: 'Static Floor',
        duration: '25m',
        localFile: 'midnight-signal-ep2.mp4',
        streamUrl: '',
      },
    ],
  },
  {
    id: 'paper-orbit',
    title: 'Paper Orbit',
    type: 'movie',
    year: 2025,
    duration: '1h 42m',
    genres: ['Drama', 'Mystery'],
    rating: 'PG-13',
    synopsis:
      'Two archivists sorting through unmarked film reels discover a blueprint for an experimental satellite project erased from public records.',
    posterUrl: '',
    localFile: 'paper-orbit.mp4',
    streamUrl: '',
    custom: false,
    episodes: [],
  },
  {
    id: 'glass-harbor',
    title: 'Glass Harbor',
    type: 'movie',
    year: 2026,
    duration: '1h 54m',
    genres: ['Action', 'Noir'],
    rating: 'R',
    synopsis:
      'During a forty-eight-hour dockyard shutdown, a courier transporting a sealed drive has to cross a blacked-out port before dawn.',
    posterUrl: '',
    localFile: 'glass-harbor.mp4',
    streamUrl: '',
    custom: false,
    episodes: [],
  },
  {
    id: 'static-echo',
    title: 'Static Echo',
    type: 'series',
    year: 2025,
    duration: '22m / ep',
    genres: ['Horror', 'Mystery'],
    rating: 'TV-MA',
    synopsis:
      'Audio technicians restoring old cassette diaries begin noticing footsteps recorded in rooms that were completely sealed.',
    posterUrl: '',
    custom: false,
    episodes: [
      {
        id: 'ep-1',
        number: 1,
        title: 'Side A',
        duration: '22m',
        localFile: 'static-echo-ep1.mp4',
        streamUrl: '',
      },
    ],
  },
];

let persistent = true;
let memoryDb = null;

function createDefaultDb() {
  return {
    catalog: SEED_CATALOG.map((item) => ({ ...item })),
    watchlist: ['midnight-signal'],
    progress: {},
  };
}

function loadDb() {
  if (memoryDb && !persistent) return memoryDb;

  try {
    if (!fs.existsSync(DB_FILE)) {
      const initial = createDefaultDb();
      saveDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    memoryDb = {
      catalog: Array.isArray(parsed.catalog) ? parsed.catalog : [],
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
    };
    return memoryDb;
  } catch {
    persistent = false;
    if (!memoryDb) memoryDb = createDefaultDb();
    return memoryDb;
  }
}

function saveDb(db) {
  memoryDb = db;
  if (!persistent) return false;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    return true;
  } catch {
    persistent = false;
    return false;
  }
}

function getAllItems() {
  return loadDb().catalog;
}

function findItem(id) {
  return loadDb().catalog.find((item) => item.id === id) || null;
}

function addItem(item) {
  const db = loadDb();
  db.catalog.unshift(item);
  saveDb(db);
  return item;
}

function removeItem(id) {
  const db = loadDb();
  const idx = db.catalog.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const [removed] = db.catalog.splice(idx, 1);
  db.watchlist = db.watchlist.filter((wid) => wid !== id);
  for (const key of Object.keys(db.progress)) {
    if (key === `${id}::main` || key.startsWith(`${id}::`)) {
      delete db.progress[key];
    }
  }
  saveDb(db);
  return removed;
}

function getWatchlist() {
  return loadDb().watchlist;
}

function addWatchlistId(id) {
  const db = loadDb();
  if (!db.watchlist.includes(id)) {
    db.watchlist.push(id);
    saveDb(db);
  }
  return db.watchlist;
}

function removeWatchlistId(id) {
  const db = loadDb();
  db.watchlist = db.watchlist.filter((wid) => wid !== id);
  saveDb(db);
  return db.watchlist;
}

function getProgressMap() {
  return loadDb().progress;
}

function saveProgressEntry(key, entry) {
  const db = loadDb();
  db.progress[key] = entry;
  saveDb(db);
  return db.progress[key];
}

function isPersistent() {
  return persistent;
}

module.exports = {
  getAllItems,
  findItem,
  addItem,
  removeItem,
  getWatchlist,
  addWatchlistId,
  removeWatchlistId,
  getProgressMap,
  saveProgressEntry,
  isPersistent,
};
