import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DRIVE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB max per chunk (well under Cloud Run's 32 MB limit)

function buildDriveDownloadUrl(fileId: string): string {
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
    fileId
  )}&export=download&confirm=t`;
}

function parseFilename(contentDisposition: string, fallback: string): string {
  const match = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i);
  const raw = match?.[1] || fallback;
  return raw.replace(/["\\\r\n]/g, '').trim() || fallback;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Lightweight metadata endpoint so PDF.js knows total file length before fetching 128 KB chunks
  app.get('/api/drive-pdf/:fileId/meta', async (req, res) => {
    const fileId = req.params.fileId;
    if (!DRIVE_FILE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    try {
      const upstream = await fetch(buildDriveDownloadUrl(fileId), {
        method: 'HEAD',
        redirect: 'follow',
      });

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        res.status(403).json({
          error:
            'This file cannot be previewed. Make sure sharing is set to "Anyone with the link".',
        });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `Unable to read file metadata (${upstream.status}).`,
        });
        return;
      }

      const lengthHeader = upstream.headers.get('content-length');
      const length = lengthHeader ? Number(lengthHeader) : NaN;
      if (!Number.isFinite(length) || length <= 0) {
        res.status(502).json({ error: 'Unable to determine document size.' });
        return;
      }

      const filename = parseFilename(
        upstream.headers.get('content-disposition') || '',
        `${fileId}.pdf`
      );

      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ length, filename });
    } catch (err) {
      console.error('PDF metadata error:', err);
      res.status(502).json({ error: 'Unable to load document metadata.' });
    }
  });

  // Chunked byte-range proxy for large Google Drive PDFs (never exceeds 4 MB per response)
  app.get('/api/drive-pdf/:fileId', async (req, res) => {
    const fileId = req.params.fileId;
    if (!DRIVE_FILE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const startParam = Number(req.query.start);
    const endParam = Number(req.query.end);

    if (
      !Number.isInteger(startParam) ||
      !Number.isInteger(endParam) ||
      startParam < 0 ||
      endParam < startParam
    ) {
      res.status(400).json({ error: 'Valid start and end byte offsets are required.' });
      return;
    }

    const clampedEnd = Math.min(endParam, startParam + MAX_CHUNK_BYTES - 1);

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const upstream = await fetch(buildDriveDownloadUrl(fileId), {
        method: 'GET',
        headers: {
          Range: `bytes=${startParam}-${clampedEnd}`,
        },
        redirect: 'follow',
        signal: controller.signal,
      });

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        res.status(403).json({
          error:
            'This file cannot be previewed. Make sure sharing is set to "Anyone with the link".',
        });
        return;
      }

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({
          error: `Unable to fetch document chunk (${upstream.status}).`,
        });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(buffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(buffer);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      console.error('PDF chunk error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Unable to fetch document chunk.' });
      }
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const serveBuiltDist =
    process.env.NODE_ENV === 'production' ||
    (process.env.RENDER === 'true' && fs.existsSync(path.join(distDir, 'index.html')));

  if (!serveBuiltDist) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Links server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
