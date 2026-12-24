export interface DrivePdfFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  webContentLink?: string;
  ownedByMe?: boolean;
  capabilities?: {
    canDelete?: boolean;
    canTrash?: boolean;
  };
}

export interface CustomLinkItem {
  id: string;
  title: string;
  url: string;
  kind: 'pdf' | 'web';
  note?: string;
  pinned?: boolean;
  createdAt: string;
}

export interface DriveLabelOverride {
  title: string;
  note?: string;
}

export interface LinksConfig {
  pageSubtitle: string;
  customLinks: CustomLinkItem[];
  pinnedDriveIds: string[];
  hiddenDriveIds: string[];
  driveLabels: Record<string, DriveLabelOverride>;
  appUploadedIds: string[];
}

export type FilterTab = 'all' | 'pdfs' | 'web' | 'pinned';

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'default' | 'danger';
  onConfirm: () => Promise<void>;
}

export const DEFAULT_LINKS_CONFIG: LinksConfig = {
  pageSubtitle: '',
  customLinks: [],
  pinnedDriveIds: [],
  hiddenDriveIds: [],
  driveLabels: {},
  appUploadedIds: [],
};
