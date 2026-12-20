/**
 * CivicConnect — HTTP, Multipart Upload & Response Utilities
 *
 * Pure Node.js helper functions for JSON parsing, multipart/form-data file
 * uploads, safe image persistence with magic-byte checks, and static files.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const CONFIG = require('../config');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  if (res.headersSent) return true;
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
  return true;
}

function sendError(res, statusCode, message, details = null) {
  const payload = { success: false, error: message };
  if (details) payload.details = details;
  return sendJson(res, statusCode, payload);
}

function readRawBody(req, maxBytes = CONFIG.MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        req.destroy();
        const err = new Error('Request payload too large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function parseJsonBody(req) {
  const raw = await readRawBody(req, CONFIG.MAX_JSON_BODY_BYTES);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

/**
 * Splits a Buffer by a delimiter Buffer (used for multipart/form-data parsing).
 */
function splitBuffer(buffer, delimiter) {
  const parts = [];
  let start = 0;
  let idx;
  while ((idx = buffer.indexOf(delimiter, start)) !== -1) {
    parts.push(buffer.subarray(start, idx));
    start = idx + delimiter.length;
  }
  parts.push(buffer.subarray(start));
  return parts;
}

/**
 * Parses standard multipart/form-data requests into { fields, files }.
 * Zero external libraries required (no multer needed).
 */
async function parseMultipartBody(req) {
  const contentType = req.headers['content-type'] || '';
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!match) {
    const err = new Error('Missing multipart boundary');
    err.statusCode = 400;
    throw err;
  }

  const boundary = '--' + (match[1] || match[2]).trim();
  const maxBody = CONFIG.MAX_UPLOAD_BYTES + 1024 * 1024; // Allow form fields overhead
  const raw = await readRawBody(req, maxBody);
  const boundaryBuf = Buffer.from(boundary);
  const headerSep = Buffer.from('\r\n\r\n');

  const rawParts = splitBuffer(raw, boundaryBuf);
  const fields = {};
  const files = {};

  for (let i = 1; i < rawParts.length; i++) {
    let part = rawParts[i];
    if (part.subarray(0, 2).toString('utf8') === '--') break; // Closing boundary
    if (part.subarray(0, 2).toString('utf8') === '\r\n') part = part.subarray(2);
    if (part.subarray(part.length - 2).toString('utf8') === '\r\n') part = part.subarray(0, part.length - 2);

    const sepIdx = part.indexOf(headerSep);
    if (sepIdx === -1) continue;

    const headerText = part.subarray(0, sepIdx).toString('utf8');
    const content = part.subarray(sepIdx + 4);

    const nameMatch = headerText.match(/name="([^"]+)"/i);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];

    const fileMatch = headerText.match(/filename="([^"]*)"/i);
    if (fileMatch && fileMatch[1]) {
      const mimeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);
      files[fieldName] = {
        filename: path.basename(fileMatch[1]),
        mimeType: (mimeMatch ? mimeMatch[1] : 'application/octet-stream').trim().toLowerCase(),
        buffer: content
      };
    } else {
      fields[fieldName] = content.toString('utf8');
    }
  }

  return { fields, files };
}

/**
 * Parses either JSON or multipart/form-data cleanly.
 */
async function parseRequestBody(req) {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (ct.includes('multipart/form-data')) {
    return parseMultipartBody(req);
  }
  const json = await parseJsonBody(req);
  return { fields: json, files: {} };
}

/**
 * Verifies image file signature (magic bytes) so renamed .exe/.html files are rejected.
 */
function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

/**
 * Validates and writes an uploaded image buffer to backend/uploads/.
 * Returns `{ url }` pointing to `/uploads/<uuid><ext>`.
 */
function saveUploadedImageBuffer(buffer, declaredMime = '') {
  if (!buffer || !buffer.length) {
    return { error: 'Empty image file received.' };
  }
  if (buffer.length > CONFIG.MAX_UPLOAD_BYTES) {
    return { error: 'File size bahut badi hai! Photo 2MB se kam honi chahiye.' };
  }

  const normalizedMime = declaredMime.toLowerCase();
  if (normalizedMime && !CONFIG.ALLOWED_IMAGE_MIMES.includes(normalizedMime)) {
    return { error: 'Invalid file type! Sirf JPG, PNG ya WebP images allowed hain.' };
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    return { error: 'Uploaded file ek valid JPG, PNG ya WebP image nahi hai.' };
  }

  fs.mkdirSync(CONFIG.UPLOADS_DIR, { recursive: true });
  const filename = `cc-${Date.now()}-${crypto.randomUUID().slice(0, 8)}${detected.ext}`;
  const targetPath = path.join(CONFIG.UPLOADS_DIR, filename);
  fs.writeFileSync(targetPath, buffer);

  return {
    url: `/uploads/${filename}`,
    filename,
    size: buffer.length,
    mimeType: detected.mime
  };
}

/**
 * Also accepts an optional base64 Data URL (for clients sending JSON).
 */
function saveUploadedImageDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { error: 'Invalid image data format. Sirf JPG, PNG ya WebP allowed hain.' };
  }
  const declaredMime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  return saveUploadedImageBuffer(buffer, declaredMime);
}

/**
 * Safely deletes a previously uploaded photo file (ignores sample SVG files).
 */
function deleteUploadedPhotoByUrl(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return;
  if (!photoUrl.startsWith('/uploads/')) return;
  const filename = path.basename(photoUrl);
  if (filename.startsWith('sample-')) return;
  const filePath = path.join(CONFIG.UPLOADS_DIR, filename);
  try {
    if (filePath.startsWith(CONFIG.UPLOADS_DIR) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn('Could not remove uploaded photo:', err.message);
  }
}

function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.resolve(baseDir, safePath);
  const resolvedBase = path.resolve(baseDir);

  if (!filePath.startsWith(resolvedBase + path.sep) && filePath !== resolvedBase) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found: ' + relPath);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.svg' || ext === '.jpg' || ext === '.png' || ext === '.webp'
        ? 'public, max-age=86400'
        : 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

module.exports = {
  MIME_TYPES,
  sendJson,
  sendError,
  parseJsonBody,
  parseMultipartBody,
  parseRequestBody,
  saveUploadedImageBuffer,
  saveUploadedImageDataUrl,
  deleteUploadedPhotoByUrl,
  serveStaticFile
};
