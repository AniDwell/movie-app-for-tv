'use strict';

const {
  findItem,
  getWatchlist,
  addWatchlistId,
  removeWatchlistId,
  getProgressMap,
  saveProgressEntry,
} = require('./store');
const { sendJson, readJsonBody } = require('./config');

function getLibrary(req, res) {
  return sendJson(res, 200, {
    watchlist: getWatchlist(),
    progress: getProgressMap(),
  });
}

async function addToWatchlist(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
  if (!itemId || !findItem(itemId)) {
    return sendJson(res, 404, { error: 'Title not found' });
  }

  const watchlist = addWatchlistId(itemId);
  return sendJson(res, 200, { watchlist, inWatchlist: true });
}

function removeFromWatchlist(req, res, itemId) {
  const watchlist = removeWatchlistId(itemId);
  return sendJson(res, 200, { watchlist, inWatchlist: false });
}

async function saveProgress(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
  const episodeId =
    typeof body.episodeId === 'string' && body.episodeId.trim()
      ? body.episodeId.trim()
      : 'main';
  const currentTime = Number(body.currentTime);
  const duration = Number(body.duration);

  if (!itemId || !findItem(itemId)) {
    return sendJson(res, 404, { error: 'Title not found' });
  }
  if (!Number.isFinite(currentTime) || currentTime < 0) {
    return sendJson(res, 400, { error: 'Invalid currentTime' });
  }
  if (!Number.isFinite(duration) || duration < 0) {
    return sendJson(res, 400, { error: 'Invalid duration' });
  }

  const completed = duration > 0 && currentTime / duration >= 0.95;
  const entry = {
    itemId,
    episodeId,
    currentTime: Math.round(currentTime * 10) / 10,
    duration: Math.round(duration * 10) / 10,
    completed,
    updatedAt: Date.now(),
  };

  const key = `${itemId}::${episodeId}`;
  saveProgressEntry(key, entry);
  return sendJson(res, 200, { key, entry });
}

module.exports = {
  getLibrary,
  addToWatchlist,
  removeFromWatchlist,
  saveProgress,
};
