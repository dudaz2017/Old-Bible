import { useState } from 'react';
import { Download, Eye } from 'lucide-react';
import {
  LINK_BUTTONS,
  LinkButtonItem,
  resolveDownloadHref,
  resolvePdfStreamHref,
  resolvePreviewHref,
  resolveViewHref,
} from './data/links';
import { PdfViewerModal, PreviewTarget } from './components/PdfViewerModal';

export default function App() {
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleUnlinkedClick = (label: string) => {
    const message = `${label} does not have a URL assigned yet.`;
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? null : current));
    }, 2400);
  };

  const handleOpenViewer = (item: LinkButtonItem) => {
    const pdfStreamUrl = resolvePdfStreamHref(item);
    const embedUrl = resolvePreviewHref(item);
    const externalUrl = resolveViewHref(item);
    const downloadUrl = resolveDownloadHref(item);
    if (!pdfStreamUrl && !embedUrl && !externalUrl) {
      handleUnlinkedClick(item.label);
      return;
    }
    setPreviewTarget({
      title: item.label,
      filename: `${item.label}.pdf`,
      pdfStreamUrl: pdfStreamUrl || undefined,
      embedUrl: embedUrl || undefined,
      externalUrl: externalUrl || undefined,
      downloadUrl: downloadUrl || undefined,
    });
  };

  const visibleLinks = import.meta.env.DEV
    ? LINK_BUTTONS
    : LINK_BUTTONS.filter((item) => Boolean(item.url || item.downloadUrl));

  return (
    <div className="min-h-screen bg-[#202328] text-[#F3F5F7] flex flex-col">
      {/* Main Webpage Body */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 py-12 sm:px-10 sm:py-16">
        <header className="mb-10 text-center">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F3F5F7] sm:text-4xl [text-wrap:balance]">
            Links
          </h1>
        </header>

        {/* Neat Link Buttons with Live View & Direct Download */}
        <nav aria-label="Links">
          <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {visibleLinks.map((item) => {
              const downloadHref = resolveDownloadHref(item);

              return (
                <li
                  key={item.id}
                  className="group flex min-h-[60px] items-center justify-between gap-3 rounded-xl border border-[#383E49] bg-[#292D34] px-4 py-3 transition-colors duration-150 hover:border-[#687182] hover:bg-[#323741]"
                >
                  {/* Main Label — Opens Live Document Viewer */}
                  <button
                    type="button"
                    onClick={() => handleOpenViewer(item)}
                    className="flex min-w-0 flex-1 items-center py-1 text-left focus-visible:outline-none focus-visible:underline"
                  >
                    <span className="truncate font-display text-[15px] font-medium tracking-[0.005em] text-[#F3F5F7] transition-colors group-hover:text-white">
                      {item.label}
                    </span>
                  </button>

                  {/* View & Download Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenViewer(item)}
                      aria-label={`View ${item.label}`}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F3F5F7] px-3.5 text-xs font-medium text-[#16191D] transition-colors hover:bg-white whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View</span>
                    </button>

                    {downloadHref ? (
                      <a
                        href={downloadHref}
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Download ${item.label}`}
                        title={`Download ${item.label}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#49515F] bg-[#202328] text-[#E5E8ED] transition-colors hover:border-[#8D96A5] hover:bg-[#262A31] shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUnlinkedClick(item.label)}
                        aria-label={`Download ${item.label}`}
                        title={`Download ${item.label}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#49515F] bg-[#202328] text-[#E5E8ED] transition-colors hover:border-[#8D96A5] hover:bg-[#262A31] shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-6 h-5 text-center">
          {notice && (
            <p role="status" className="text-xs text-[#98A2B2]">
              {notice}
            </p>
          )}
        </div>
      </main>

      <PdfViewerModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}
