'use strict';

const fs = require('fs');
const path = require('path');
const { findItem } = require('./store');
const { MEDIA_DIR, VIDEO_MIME, applyCors, sendJson, isSafeMediaUrl } = require('./config');

function listMediaFiles(req, res) {
  if (!fs.existsSync(MEDIA_DIR)) {
    return sendJson(res, 200, { files: [] });
  }
  try {
    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => Object.prototype.hasOwnProperty.call(VIDEO_MIME, path.extname(name).toLowerCase()))
      .sort();
    return sendJson(res, 200, { files });
  } catch {
    return sendJson(res, 200, { files: [] });
  }
}

function resolveTargetSource(item, episodeId) {
  if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length > 0) {
    const episode =
      (episodeId && item.episodes.find((ep) => ep.id === episodeId)) || item.episodes[0];
    return {
      localFile: episode.localFile || '',
      streamUrl: episode.streamUrl || '',
    };
  }
  return {
    localFile: item.localFile || '',
    streamUrl: item.streamUrl || '',
  };
}

function streamVideo(req, res, itemId, searchParams) {
  applyCors(res);
  const item = findItem(itemId);
  if (!item) {
    return sendJson(res, 404, { error: 'Title not found' });
  }

  const epId = searchParams.get('ep') || '';
  const target = resolveTargetSource(item, epId);

  if (target.streamUrl && isSafeMediaUrl(target.streamUrl)) {
    res.writeHead(302, {
      Location: target.streamUrl,
      'Cache-Control': 'no-store',
    });
    return res.end();
  }

  if (!target.localFile) {
    return sendJson(res, 404, { error: 'No media file or stream URL configured for this title' });
  }

  const safeName = path.basename(target.localFile);
  const filePath = path.resolve(MEDIA_DIR, safeName);
  if (!filePath.startsWith(MEDIA_DIR + path.sep)) {
    return sendJson(res, 403, { error: 'Invalid media path' });
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      return sendJson(res, 404, {
        error: `Missing file: media/${safeName}`,
        expectedPath: `media/${safeName}`,
      });
    }

    const fileSize = stats.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = VIDEO_MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      if (fileSize === 0) {
        res.writeHead(416, { 'Content-Range': 'bytes */0' });
        return res.end();
      }
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match || (match[1] === '' && match[2] === '')) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        return res.end();
      }

      let start;
      let end;
      if (match[1] === '') {
        const suffix = parseInt(match[2], 10);
        start = Math.max(fileSize - suffix, 0);
        end = fileSize - 1;
      } else {
        start = parseInt(match[1], 10);
        end = match[2] !== '' ? parseInt(match[2], 10) : fileSize - 1;
      }

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        start >= fileSize ||
        end < start
      ) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        return res.end();
      }

      end = Math.min(end, fileSize - 1);
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });

      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      req.on('close', () => stream.destroy());
      return stream.pipe(res);
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });

    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    req.on('close', () => stream.destroy());
    return stream.pipe(res);
  });
}

module.exports = {
  streamVideo,
  listMediaFiles,
};
