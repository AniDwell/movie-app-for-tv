'use strict';

const crypto = require('crypto');
const path = require('path');
const {
  getAllItems,
  findItem,
  addItem,
  removeItem,
  getWatchlist,
  getProgressMap,
} = require('./store');
const { sendJson, readJsonBody, isSafeMediaUrl } = require('./config');

function makeId(title) {
  const slug = String(title || 'title')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${slug || 'title'}-${crypto.randomBytes(3).toString('hex')}`;
}

function buildItemProgress(item, progressMap) {
  if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length > 0) {
    let latest = null;
    for (const ep of item.episodes) {
      const entry = progressMap[`${item.id}::${ep.id}`];
      if (entry && (!latest || entry.updatedAt > latest.updatedAt)) {
        latest = entry;
      }
    }
    return latest;
  }
  return progressMap[`${item.id}::main`] || null;
}

function listCatalog(req, res, searchParams) {
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const type = (searchParams.get('type') || '').trim().toLowerCase();
  const genre = (searchParams.get('genre') || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit')) || 100));

  const watchlistSet = new Set(getWatchlist());
  const progressMap = getProgressMap();

  const items = getAllItems()
    .filter((item) => {
      if (type && type !== 'all' && item.type !== type) return false;
      if (genre && genre !== 'all') {
        const hasGenre = (item.genres || []).some((g) => g.toLowerCase() === genre);
        if (!hasGenre) return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.synopsis,
          ...(item.genres || []),
          String(item.year || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .slice(0, limit)
    .map((item) => ({
      ...item,
      inWatchlist: watchlistSet.has(item.id),
      progress: buildItemProgress(item, progressMap),
    }));

  const allGenres = Array.from(
    new Set(getAllItems().flatMap((item) => item.genres || []))
  ).sort();

  return sendJson(res, 200, { items, genres: allGenres, total: items.length });
}

function getCatalogItem(req, res, id) {
  const item = findItem(id);
  if (!item) {
    return sendJson(res, 404, { error: 'Title not found' });
  }
  const watchlistSet = new Set(getWatchlist());
  const progressMap = getProgressMap();
  return sendJson(res, 200, {
    ...item,
    inWatchlist: watchlistSet.has(item.id),
    progress: buildItemProgress(item, progressMap),
    episodeProgress: (item.episodes || []).reduce((acc, ep) => {
      const entry = progressMap[`${item.id}::${ep.id}`];
      if (entry) acc[ep.id] = entry;
      return acc;
    }, {}),
  });
}

async function createCatalogItem(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    return sendJson(res, 400, { error: 'Title is required' });
  }

  const type = body.type === 'series' ? 'series' : 'movie';
  const year = Number(body.year) || new Date().getFullYear();
  const duration =
    typeof body.duration === 'string' && body.duration.trim()
      ? body.duration.trim().slice(0, 24)
      : type === 'series'
      ? '24m / ep'
      : 'Unknown';
  const rating =
    typeof body.rating === 'string' && body.rating.trim()
      ? body.rating.trim().slice(0, 12)
      : 'NR';
  const synopsis =
    typeof body.synopsis === 'string' ? body.synopsis.trim().slice(0, 800) : '';

  const genres = Array.isArray(body.genres)
    ? body.genres.map((g) => String(g).trim()).filter(Boolean).slice(0, 5)
    : String(body.genres || '')
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 5);

  const streamUrl = typeof body.streamUrl === 'string' ? body.streamUrl.trim() : '';
  const posterUrl = typeof body.posterUrl === 'string' ? body.posterUrl.trim() : '';
  const localFile =
    typeof body.localFile === 'string' && body.localFile.trim()
      ? path.basename(body.localFile.trim())
      : '';

  if (!isSafeMediaUrl(streamUrl)) {
    return sendJson(res, 400, { error: 'Stream URL must use http:// or https://' });
  }
  if (!isSafeMediaUrl(posterUrl)) {
    return sendJson(res, 400, { error: 'Poster URL must use http:// or https://' });
  }
  if (!streamUrl && !localFile) {
    return sendJson(res, 400, { error: 'Provide either a local media filename or a stream URL' });
  }

  const item = {
    id: makeId(title),
    title: title.slice(0, 100),
    type,
    year,
    duration,
    genres: genres.length ? genres : ['Uncategorized'],
    rating,
    synopsis: synopsis || 'No synopsis added.',
    posterUrl,
    localFile: type === 'movie' ? localFile : '',
    streamUrl: type === 'movie' ? streamUrl : '',
    custom: true,
    episodes:
      type === 'series'
        ? [
            {
              id: 'ep-1',
              number: 1,
              title: 'Episode 1',
              duration,
              localFile,
              streamUrl,
            },
          ]
        : [],
  };

  addItem(item);
  return sendJson(res, 201, item);
}

function deleteCatalogItem(req, res, id) {
  const existing = findItem(id);
  if (!existing) {
    return sendJson(res, 404, { error: 'Title not found' });
  }
  removeItem(id);
  return sendJson(res, 200, { deleted: id });
}

module.exports = {
  listCatalog,
  getCatalogItem,
  createCatalogItem,
  deleteCatalogItem,
};
