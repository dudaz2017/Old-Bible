const DRIVE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB max per chunk (fits under Vercel's 4.5 MB response cap)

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

function jsonResponse(body: Record<string, unknown>, status = 200, extraHeaders?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let fileId = url.searchParams.get('fileId') || '';
  let action = url.searchParams.get('action') || '';

  if (!fileId) {
    const metaMatch = url.pathname.match(/^\/api\/drive-pdf\/([^/]+)\/meta$/);
    const chunkMatch = url.pathname.match(/^\/api\/drive-pdf\/([^/]+)$/);
    if (metaMatch) {
      fileId = decodeURIComponent(metaMatch[1]);
      action = 'meta';
    } else if (chunkMatch) {
      fileId = decodeURIComponent(chunkMatch[1]);
    }
  }

  if (!DRIVE_FILE_ID_REGEX.test(fileId)) {
    return jsonResponse({ error: 'Invalid file ID.' }, 400);
  }

  if (action === 'meta') {
    try {
      const upstream = await fetch(buildDriveDownloadUrl(fileId), {
        method: 'HEAD',
        redirect: 'follow',
      });

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        return jsonResponse(
          {
            error:
              'This file cannot be previewed. Make sure sharing is set to "Anyone with the link".',
          },
          403
        );
      }

      if (!upstream.ok) {
        return jsonResponse({ error: `Unable to read file metadata (${upstream.status}).` }, upstream.status);
      }

      const lengthHeader = upstream.headers.get('content-length');
      const length = lengthHeader ? Number(lengthHeader) : NaN;
      if (!Number.isFinite(length) || length <= 0) {
        return jsonResponse({ error: 'Unable to determine document size.' }, 502);
      }

      const filename = parseFilename(
        upstream.headers.get('content-disposition') || '',
        `${fileId}.pdf`
      );

      return jsonResponse({ length, filename }, 200, {
        'Cache-Control': 'public, max-age=300',
      });
    } catch {
      return jsonResponse({ error: 'Unable to load document metadata.' }, 502);
    }
  }

  const startParam = Number(url.searchParams.get('start'));
  const endParam = Number(url.searchParams.get('end'));

  if (
    !Number.isInteger(startParam) ||
    !Number.isInteger(endParam) ||
    startParam < 0 ||
    endParam < startParam
  ) {
    return jsonResponse({ error: 'Valid start and end byte offsets are required.' }, 400);
  }

  const clampedEnd = Math.min(endParam, startParam + MAX_CHUNK_BYTES - 1);

  try {
    const upstream = await fetch(buildDriveDownloadUrl(fileId), {
      method: 'GET',
      headers: {
        Range: `bytes=${startParam}-${clampedEnd}`,
      },
      redirect: 'follow',
    });

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      return jsonResponse(
        {
          error:
            'This file cannot be previewed. Make sure sharing is set to "Anyone with the link".',
        },
        403
      );
    }

    if (!upstream.ok && upstream.status !== 206) {
      return jsonResponse({ error: `Unable to fetch document chunk (${upstream.status}).` }, upstream.status);
    }

    const bytes = await upstream.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch {
    return jsonResponse({ error: 'Unable to fetch document chunk.' }, 502);
  }
}
