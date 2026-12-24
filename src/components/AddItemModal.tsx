import { FormEvent, useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { CustomLinkItem } from '../types';

export type ModalMode =
  | { type: 'add'; initialTab?: 'upload' | 'link' }
  | { type: 'edit-link'; link: CustomLinkItem }
  | {
      type: 'edit-drive-label';
      fileId: string;
      originalFilename: string;
      currentTitle: string;
      currentNote: string;
    };

interface AddItemModalProps {
  mode: ModalMode | null;
  onClose: () => void;
  onRequestUploadPdf: (file: File, customTitle: string) => void;
  onRequestSaveLink: (payload: {
    id?: string;
    title: string;
    url: string;
    kind: 'pdf' | 'web';
    note: string;
  }) => void;
  onRequestSaveDriveLabel: (fileId: string, title: string, note: string) => void;
}

function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function AddItemModal({
  mode,
  onClose,
  onRequestUploadPdf,
  onRequestSaveLink,
  onRequestSaveDriveLabel,
}: AddItemModalProps) {
  const [tab, setTab] = useState<'upload' | 'link'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');

  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<'pdf' | 'web'>('pdf');
  const [linkNote, setLinkNote] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!mode) return;
    setFormError(null);
    if (mode.type === 'add') {
      setTab(mode.initialTab ?? 'upload');
      setSelectedFile(null);
      setUploadTitle('');
      setLinkTitle('');
      setLinkUrl('');
      setLinkKind('pdf');
      setLinkNote('');
    } else if (mode.type === 'edit-link') {
      setTab('link');
      setLinkTitle(mode.link.title);
      setLinkUrl(mode.link.url);
      setLinkKind(mode.link.kind);
      setLinkNote(mode.link.note || '');
    } else if (mode.type === 'edit-drive-label') {
      setLinkTitle(mode.currentTitle);
      setLinkNote(mode.currentNote);
    }
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onClose]);

  if (!mode) return null;

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setFormError('Please select a PDF file (.pdf).');
      return;
    }
    setFormError(null);
    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.pdf$/i, ''));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (mode.type === 'edit-drive-label') {
      const cleanTitle = linkTitle.trim();
      if (!cleanTitle) {
        setFormError('Please enter a label for this PDF button.');
        return;
      }
      onClose();
      onRequestSaveDriveLabel(mode.fileId, cleanTitle, linkNote.trim());
      return;
    }

    if (mode.type === 'add' && tab === 'upload') {
      if (!selectedFile) {
        setFormError('Choose a PDF file to upload.');
        return;
      }
      onClose();
      onRequestUploadPdf(selectedFile, uploadTitle.trim());
      return;
    }

    const cleanTitle = linkTitle.trim();
    const safeUrl = normalizeSafeUrl(linkUrl);
    if (!cleanTitle) {
      setFormError('Enter a button title.');
      return;
    }
    if (!safeUrl) {
      setFormError('Enter a valid web or PDF URL (starting with https:// or http://).');
      return;
    }

    onClose();
    onRequestSaveLink({
      id: mode.type === 'edit-link' ? mode.link.id : undefined,
      title: cleanTitle,
      url: safeUrl,
      kind: linkKind,
      note: linkNote.trim(),
    });
  };

  const heading =
    mode.type === 'edit-link'
      ? 'Edit link button'
      : mode.type === 'edit-drive-label'
      ? 'Edit button label'
      : 'Add to Links';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 px-4 py-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#3A404B] bg-[#262A31] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="add-item-modal-title"
            className="font-display text-lg font-semibold tracking-tight text-[#F3F5F7]"
          >
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#98A2B2] transition-colors hover:bg-[#31363F] hover:text-[#F3F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode.type === 'add' && (
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#1C1F24] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('upload');
                setFormError(null);
              }}
              className={`h-9 rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'upload'
                  ? 'bg-[#2F343D] text-[#F3F5F7]'
                  : 'text-[#98A2B2] hover:text-[#F3F5F7]'
              }`}
            >
              Upload PDF
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('link');
                setFormError(null);
              }}
              className={`h-9 rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'link'
                  ? 'bg-[#2F343D] text-[#F3F5F7]'
                  : 'text-[#98A2B2] hover:text-[#F3F5F7]'
              }`}
            >
              Custom Link
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode.type === 'add' && tab === 'upload' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-[#E5E8ED]">
                  PDF file
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.files?.[0] ?? null;
                    handleFileChange(dropped);
                  }}
                  className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#4C5463] bg-[#1F2227] px-4 py-7 text-center transition-colors hover:border-[#98A2B2] hover:bg-[#23272D]"
                >
                  <Upload className="h-5 w-5 text-[#98A2B2]" />
                  <p className="mt-2 text-sm font-medium text-[#F3F5F7]">
                    {selectedFile ? selectedFile.name : 'Choose a PDF file or drop it here'}
                  </p>
                  <p className="mt-1 text-xs text-[#98A2B2]">
                    {selectedFile
                      ? `${(selectedFile.size / 1024).toFixed(0)} KB · Ready to upload`
                      : 'PDF document (.pdf)'}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="upload-pdf-name"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  File name
                </label>
                <input
                  id="upload-pdf-name"
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Company Overview 2026"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>
            </>
          ) : mode.type === 'edit-drive-label' ? (
            <>
              <p className="text-xs text-[#98A2B2]">
                Original file: <span className="font-mono">{mode.originalFilename}</span>
              </p>
              <div>
                <label
                  htmlFor="drive-label-title"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  Button label
                </label>
                <input
                  id="drive-label-title"
                  type="text"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="Display title on your Links page"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="drive-label-note"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  Short note (optional)
                </label>
                <input
                  id="drive-label-note"
                  type="text"
                  value={linkNote}
                  onChange={(e) => setLinkNote(e.target.value)}
                  placeholder="Optional 1-line description"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="custom-link-title"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  Button title
                </label>
                <input
                  id="custom-link-title"
                  type="text"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="e.g. Product Specification PDF"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-link-url"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  URL
                </label>
                <input
                  id="custom-link-url"
                  type="text"
                  value={linkUrl}
                  onChange={(e) => {
                    const next = e.target.value;
                    setLinkUrl(next);
                    if (/\.pdf(\?.*)?$/i.test(next.trim())) {
                      setLinkKind('pdf');
                    }
                  }}
                  placeholder="https://example.com/document.pdf"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-[#E5E8ED]">
                  Link type
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLinkKind('pdf')}
                    className={`h-10 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      linkKind === 'pdf'
                        ? 'border-[#F3F5F7] bg-[#F3F5F7] text-[#16191D]'
                        : 'border-[#454C59] bg-[#1C1F24] text-[#B5BDC9] hover:border-[#7B8494]'
                    }`}
                  >
                    PDF Document
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkKind('web')}
                    className={`h-10 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      linkKind === 'web'
                        ? 'border-[#F3F5F7] bg-[#F3F5F7] text-[#16191D]'
                        : 'border-[#454C59] bg-[#1C1F24] text-[#B5BDC9] hover:border-[#7B8494]'
                    }`}
                  >
                    Web Page
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-link-note"
                  className="block text-sm font-medium text-[#E5E8ED]"
                >
                  Short note (optional)
                </label>
                <input
                  id="custom-link-note"
                  type="text"
                  value={linkNote}
                  onChange={(e) => setLinkNote(e.target.value)}
                  placeholder="Optional 1-line description"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#3A404B] bg-[#1C1F24] px-3.5 text-sm text-[#F3F5F7] placeholder:text-[#788292] focus:border-[#B5BDC9] focus:outline-none"
                />
              </div>
            </>
          )}

          {formError && (
            <p role="alert" className="text-sm text-[#FCA5A5]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#202328] px-4 text-sm font-medium text-[#E5E8ED] transition-colors hover:border-[#7B8494] hover:bg-[#2F343D] whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#F3F5F7] px-4 text-sm font-medium text-[#16191D] transition-colors hover:bg-white whitespace-nowrap shrink-0"
            >
              {mode.type === 'add' && tab === 'upload'
                ? 'Continue to Upload'
                : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
