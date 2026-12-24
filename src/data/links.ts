export interface LinkButtonItem {
  id: string;
  index: string;
  label: string;
  /** Standard PDF, webpage, or Google Drive share URL */
  url?: string;
  /** Optional separate direct download URL (auto-derived for Google Drive links if omitted) */
  downloadUrl?: string;
}

function extractDriveFileId(url: string): string | null {
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];
  const openMatch = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
  if (openMatch?.[1]) return openMatch[1];
  return null;
}

export function resolvePdfStreamHref(item: LinkButtonItem): string | null {
  if (!item.url) return null;
  const driveId = extractDriveFileId(item.url);
  if (driveId) {
    return `/api/drive-pdf/${encodeURIComponent(driveId)}`;
  }
  if (/\.pdf(\?.*)?$/i.test(item.url)) {
    return item.url;
  }
  return null;
}

export function resolvePreviewHref(item: LinkButtonItem): string | null {
  if (!item.url) return null;
  const driveId = extractDriveFileId(item.url);
  if (driveId) {
    return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`;
  }
  return item.url;
}

export function resolveViewHref(item: LinkButtonItem): string | null {
  if (!item.url) return null;
  const driveId = extractDriveFileId(item.url);
  if (driveId) {
    return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`;
  }
  return item.url;
}

export function resolveDownloadHref(item: LinkButtonItem): string | null {
  if (item.downloadUrl) return item.downloadUrl;
  if (!item.url) return null;
  const driveId = extractDriveFileId(item.url);
  if (driveId) {
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
  }
  return item.url;
}

export const LINK_BUTTONS: LinkButtonItem[] = [
  {
    id: 'link-01',
    index: '01',
    label: 'Syriac Bible Arabic',
    url: 'https://drive.google.com/file/d/1hIP52RXlVI0XYqZk9KCjlb1LUAXMHWJ7/view?usp=sharing',
  },
  {
    id: 'link-02',
    index: '02',
    label: 'Syriac Bible English',
    url: 'https://drive.google.com/file/d/17295TOJDCSP_l-0_rWMvJdYWLr3t7MbF/view?usp=sharing',
  },
  {
    id: 'link-03',
    index: '03',
    label: 'Ethiopian Bible Arabic',
    url: 'https://drive.google.com/file/d/1CHQLwMjh-Ff-IUwphzfdko5iKIVN5vEy/view?usp=sharing',
  },
  {
    id: 'link-04',
    index: '04',
    label: 'Ethiopian Bible English',
    url: 'https://drive.google.com/file/d/1UaEYH-hRhjO9q0hVbPvXrgesac53gQTL/view?usp=sharing',
  },
  { id: 'link-05', index: '05', label: 'Link 05' },
  { id: 'link-06', index: '06', label: 'Link 06' },
  { id: 'link-07', index: '07', label: 'Link 07' },
  { id: 'link-08', index: '08', label: 'Link 08' },
  { id: 'link-09', index: '09', label: 'Link 09' },
  { id: 'link-10', index: '10', label: 'Link 10' },
];
