import { DEFAULT_LINKS_CONFIG, DrivePdfFile, LinksConfig } from '../types';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const CONFIG_FILENAME = 'links-page-data.json';

export class DriveAuthError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    throw new DriveAuthError();
  }

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const errorJson = await response.json();
      if (errorJson?.error?.message) {
        detail = errorJson.error.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(`Request failed (${response.status}): ${detail}`);
  }

  return response;
}

export async function listDrivePdfs(accessToken: string): Promise<DrivePdfFile[]> {
  const params = new URLSearchParams({
    q: "mimeType = 'application/pdf' and trashed = false",
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    fields:
      'files(id,name,mimeType,size,modifiedTime,webViewLink,webContentLink,ownedByMe,capabilities(canDelete,canTrash))',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DrivePdfFile[]) : [];
}

export async function loadLinksConfig(
  accessToken: string
): Promise<{ fileId: string | null; config: LinksConfig }> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${CONFIG_FILENAME}' and trashed = false`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '1',
  });

  const listRes = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  const listData = await listRes.json();
  const existingFile = Array.isArray(listData.files) && listData.files[0];

  if (!existingFile?.id) {
    return { fileId: null, config: { ...DEFAULT_LINKS_CONFIG } };
  }

  const contentRes = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(existingFile.id)}?alt=media`,
    accessToken
  );

  try {
    const parsed = await contentRes.json();
    return {
      fileId: existingFile.id as string,
      config: {
        pageSubtitle: typeof parsed.pageSubtitle === 'string' ? parsed.pageSubtitle : '',
        customLinks: Array.isArray(parsed.customLinks) ? parsed.customLinks : [],
        pinnedDriveIds: Array.isArray(parsed.pinnedDriveIds) ? parsed.pinnedDriveIds : [],
        hiddenDriveIds: Array.isArray(parsed.hiddenDriveIds) ? parsed.hiddenDriveIds : [],
        driveLabels:
          parsed.driveLabels && typeof parsed.driveLabels === 'object' ? parsed.driveLabels : {},
        appUploadedIds: Array.isArray(parsed.appUploadedIds) ? parsed.appUploadedIds : [],
      },
    };
  } catch {
    return { fileId: existingFile.id as string, config: { ...DEFAULT_LINKS_CONFIG } };
  }
}

export async function saveLinksConfig(
  accessToken: string,
  config: LinksConfig,
  existingFileId: string | null
): Promise<string> {
  const boundary = `links_config_${Date.now()}`;
  const metadata = existingFileId
    ? { name: CONFIG_FILENAME, mimeType: 'application/json' }
    : { name: CONFIG_FILENAME, parents: ['appDataFolder'], mimeType: 'application/json' };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(config, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`;

  const res = await driveFetch(url, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  const data = await res.json();
  return data.id as string;
}

export async function fetchPdfBlob(accessToken: string, fileId: string): Promise<Blob> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const rawBlob = await res.blob();
  return new Blob([rawBlob], { type: 'application/pdf' });
}

export async function uploadPdfToDrive(
  accessToken: string,
  file: File,
  customName?: string
): Promise<DrivePdfFile> {
  const safeBaseName = (customName?.trim() || file.name).replace(/[\r\n]/g, '');
  const finalName = safeBaseName.toLowerCase().endsWith('.pdf')
    ? safeBaseName
    : `${safeBaseName}.pdf`;

  const metadata = {
    name: finalName,
    mimeType: 'application/pdf',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const fields =
    'id,name,mimeType,size,modifiedTime,webViewLink,webContentLink,ownedByMe,capabilities(canDelete,canTrash)';
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${encodeURIComponent(fields)}`,
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );

  return (await res.json()) as DrivePdfFile;
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}

export function formatFileSize(bytesStr?: string): string {
  if (!bytesStr) return '';
  const bytes = Number(bytesStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function cleanDisplayName(filename: string): string {
  return filename.replace(/\.pdf$/i, '');
}
