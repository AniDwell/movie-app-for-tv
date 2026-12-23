'use strict';

const { applyCors, sendJson } = require('./config');
const { isPersistent } = require('./store');
const {
  listCatalog,
  getCatalogItem,
  createCatalogItem,
  deleteCatalogItem,
} = require('./catalog');
const { streamVideo, listMediaFiles } = require('./stream');
const {
  getLibrary,
  addToWatchlist,
  removeFromWatchlist,
  saveProgress,
} = require('./library');

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

module.exports = async function apiRouter(req, res) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || '/', 'http://localhost');
  } catch {
    return sendJson(res, 400, { error: 'Malformed URL' });
  }

  const { searchParams } = parsedUrl;
  const rewrittenPath = searchParams.get('__path');
  const pathname = rewrittenPath
    ? `/api/${rewrittenPath.replace(/^\/+/, '').replace(/\/+$/, '')}`
    : parsedUrl.pathname.replace(/\/+$/, '') || '/';
  searchParams.delete('__path');
  const method = req.method || 'GET';

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        status: 'ok',
        uptimeSec: Math.round(process.uptime()),
        persistentStore: isPersistent(),
      });
    }

    if (pathname === '/api/media' && method === 'GET') {
      return listMediaFiles(req, res);
    }

    if (pathname === '/api/catalog') {
      if (method === 'GET') return listCatalog(req, res, searchParams);
      if (method === 'POST') return await createCatalogItem(req, res);
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const catalogItemMatch = pathname.match(/^\/api\/catalog\/([^/]+)$/);
    if (catalogItemMatch) {
      const id = decodeSegment(catalogItemMatch[1]);
      if (!id) return sendJson(res, 400, { error: 'Invalid ID' });
      if (method === 'GET') return getCatalogItem(req, res, id);
      if (method === 'DELETE') return deleteCatalogItem(req, res, id);
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const streamMatch = pathname.match(/^\/api\/stream\/([^/]+)$/);
    if (streamMatch) {
      const id = decodeSegment(streamMatch[1]);
      if (!id) return sendJson(res, 400, { error: 'Invalid ID' });
      if (method === 'GET' || method === 'HEAD') {
        return streamVideo(req, res, id, searchParams);
      }
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (pathname === '/api/library' && method === 'GET') {
      return getLibrary(req, res);
    }

    if (pathname === '/api/library/watchlist' && method === 'POST') {
      return await addToWatchlist(req, res);
    }

    const watchlistItemMatch = pathname.match(/^\/api\/library\/watchlist\/([^/]+)$/);
    if (watchlistItemMatch && method === 'DELETE') {
      const id = decodeSegment(watchlistItemMatch[1]);
      if (!id) return sendJson(res, 400, { error: 'Invalid ID' });
      return removeFromWatchlist(req, res, id);
    }

    if (pathname === '/api/library/progress' && method === 'POST') {
      return await saveProgress(req, res);
    }

    return sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
  } catch (err) {
    console.error('API Error:', err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
};
