import { FormEvent, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface PreviewTarget {
  title: string;
  filename: string;
  pdfStreamUrl?: string;
  embedUrl?: string;
  externalUrl?: string;
  downloadUrl?: string;
  metaText?: string;
}

interface PdfViewerModalProps {
  target: PreviewTarget | null;
  onClose: () => void;
}

class DriveRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private readonly baseUrl: string;
  private readonly controllers = new Set<AbortController>();
  private aborted = false;

  constructor(baseUrl: string, length: number, initialData: Uint8Array | null) {
    super(length, initialData);
    this.baseUrl = baseUrl;
  }

  override requestDataRange(begin: number, end: number) {
    if (this.aborted) return;
    const controller = new AbortController();
    this.controllers.add(controller);
    const inclusiveEnd = Math.max(begin, end - 1);

    fetch(`${this.baseUrl}?start=${begin}&end=${inclusiveEnd}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Chunk request failed (${res.status})`);
        }
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (!this.aborted) {
          this.onDataRange(begin, new Uint8Array(buf));
        }
      })
      .catch((err) => {
        if (this.aborted || controller.signal.aborted) return;
        console.error('Range chunk error:', err);
        this.onDataRange(begin, null);
      })
      .finally(() => {
        this.controllers.delete(controller);
      });
  }

  override abort() {
    this.aborted = true;
    for (const controller of this.controllers) {
      controller.abort();
    }
    this.controllers.clear();
  }
}

export function PdfViewerModal({ target, onClose }: PdfViewerModalProps) {
  const [copied, setCopied] = useState(false);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  useEffect(() => {
    setCopied(false);
    setPageNumber(1);
    setPageInput('1');
    setZoom(1);
    setNumPages(0);
    setLoadError(null);
  }, [target?.title, target?.pdfStreamUrl, target?.embedUrl]);

  // Load PDF document via small byte-range chunks (Cloud Run-safe, fast even for 200+ MB PDFs)
  useEffect(() => {
    if (!target?.pdfStreamUrl) {
      setPdfDoc(null);
      setIsLoadingDoc(false);
      return;
    }

    const streamUrl = target.pdfStreamUrl;
    let cancelled = false;
    const metaController = new AbortController();
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let transport: DriveRangeTransport | null = null;

    setIsLoadingDoc(true);
    setLoadError(null);
    setPdfDoc(null);

    const openDocument = async () => {
      try {
        if (streamUrl.startsWith('/api/drive-pdf/')) {
          const metaRes = await fetch(`${streamUrl}/meta`, {
            signal: metaController.signal,
          });
          if (!metaRes.ok) {
            let msg = `Unable to open document (${metaRes.status}).`;
            try {
              const errJson = await metaRes.json();
              if (errJson?.error) msg = errJson.error;
            } catch {
              // ignore
            }
            throw new Error(msg);
          }
          const meta = (await metaRes.json()) as { length: number };
          if (cancelled) return;

          transport = new DriveRangeTransport(streamUrl, meta.length, null);
          loadingTask = pdfjsLib.getDocument({
            range: transport,
            rangeChunkSize: 131072,
            disableAutoFetch: true,
            disableStream: true,
          });
        } else {
          loadingTask = pdfjsLib.getDocument({
            url: streamUrl,
            rangeChunkSize: 131072,
            disableAutoFetch: true,
            disableStream: true,
          });
        }

        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber(1);
        setPageInput('1');
        setIsLoadingDoc(false);
      } catch (err) {
        if (cancelled || metaController.signal.aborted) return;
        console.error('PDF load error:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load this PDF for inline viewing.'
        );
        setIsLoadingDoc(false);
      }
    };

    void openDocument();

    return () => {
      cancelled = true;
      metaController.abort();
      if (transport) {
        transport.abort();
      }
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [target?.pdfStreamUrl]);

  // Render active page onto high-DPI canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !viewportContainerRef.current) return;

    let cancelled = false;
    setIsRenderingPage(true);

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const containerWidth = Math.max(
          300,
          viewportContainerRef.current!.clientWidth - 48
        );
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(containerWidth / baseViewport.width, 1.8);
        const effectiveScale = Math.max(0.5, fitScale * zoom);
        const viewport = page.getViewport({ scale: effectiveScale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (!cancelled) {
          console.error('Page render error:', err);
        }
      } finally {
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  // Keyboard shortcuts: Escape to close, Left/Right arrows to turn pages
  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' && numPages > 0) {
        setPageNumber((prev) => {
          const next = Math.min(numPages, prev + 1);
          setPageInput(String(next));
          return next;
        });
      } else if (e.key === 'ArrowLeft' && numPages > 0) {
        setPageNumber((prev) => {
          const next = Math.max(1, prev - 1);
          setPageInput(String(next));
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, numPages, onClose]);

  if (!target) return null;

  const goToPage = (next: number) => {
    if (numPages <= 0) return;
    const clamped = Math.max(1, Math.min(numPages, next));
    setPageNumber(clamped);
    setPageInput(String(clamped));
    if (viewportContainerRef.current) {
      viewportContainerRef.current.scrollTop = 0;
    }
  };

  const handlePageSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(pageNumber));
    }
  };

  const handleCopy = async () => {
    if (!target.externalUrl) return;
    try {
      await navigator.clipboard.writeText(target.externalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const fallbackEmbedSrc = !target.pdfStreamUrl
    ? target.embedUrl || target.externalUrl || ''
    : '';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-2 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`View ${target.title}`}
    >
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#3A404B] bg-[#202328] shadow-2xl">
        {/* Viewer Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#3A404B] bg-[#202328] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold text-[#F3F5F7]">
              {target.title}
            </h2>
            {numPages > 0 && (
              <p className="mt-0.5 text-xs text-[#98A2B2] font-mono tabular-nums">
                {numPages.toLocaleString()} {numPages === 1 ? 'page' : 'pages'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {target.externalUrl && (
              <button
                type="button"
                onClick={handleCopy}
                className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#454C59] bg-[#292D34] px-3 text-xs font-medium text-[#E5E8ED] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>
            )}

            {target.externalUrl && (
              <a
                href={target.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#454C59] bg-[#292D34] px-3 text-xs font-medium text-[#E5E8ED] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in tab</span>
              </a>
            )}

            {target.downloadUrl && (
              <a
                href={target.downloadUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F3F5F7] px-3.5 text-xs font-medium text-[#16191D] transition-colors hover:bg-white whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-[#98A2B2] transition-colors hover:bg-[#2F343D] hover:text-[#F3F5F7] shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div
          ref={viewportContainerRef}
          className="relative flex flex-1 flex-col items-center overflow-auto bg-[#17191D] p-4 sm:p-6"
        >
          {target.pdfStreamUrl ? (
            isLoadingDoc ? (
              <div className="my-auto flex flex-col items-center gap-3 px-6 text-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#454C59] border-t-[#F3F5F7]" />
                <p className="text-sm text-[#B5BDC9]">Opening document...</p>
              </div>
            ) : loadError ? (
              <div className="my-auto max-w-md px-6 text-center">
                <p className="text-sm font-medium text-[#F3F5F7]">
                  Unable to display this PDF inline.
                </p>
                <p className="mt-1.5 text-sm text-[#9BA4B3]">{loadError}</p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  {target.downloadUrl && (
                    <a
                      href={target.downloadUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#F3F5F7] px-4 text-sm font-medium text-[#16191D] hover:bg-white"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download</span>
                    </a>
                  )}
                  {target.externalUrl && (
                    <a
                      href={target.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#454C59] bg-[#292D34] px-4 text-sm font-medium text-[#F3F5F7] hover:bg-[#31363F]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Open in tab</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="relative my-auto flex flex-col items-center">
                <canvas
                  ref={canvasRef}
                  className="rounded-md bg-white shadow-2xl"
                />
                {isRenderingPage && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md bg-black/25">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#454C59] border-t-[#F3F5F7]" />
                  </div>
                )}
              </div>
            )
          ) : fallbackEmbedSrc ? (
            <iframe
              title={target.title}
              src={fallbackEmbedSrc}
              allow="autoplay"
              className="h-full w-full flex-1 border-0 bg-[#1A1D21]"
            />
          ) : (
            <div className="my-auto max-w-sm px-6 text-center">
              <p className="font-display text-base font-semibold text-[#F3F5F7]">
                {target.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#98A2B2]">
                No link is assigned to this button yet.
              </p>
            </div>
          )}
        </div>

        {/* Page Navigation & Zoom Footer Bar (when viewing a streamed PDF) */}
        {pdfDoc && numPages > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#3A404B] bg-[#202328] px-4 py-2.5 sm:px-5">
            {/* Page Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goToPage(pageNumber - 1)}
                disabled={pageNumber <= 1}
                aria-label="Previous page"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#292D34] text-[#F3F5F7] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <form onSubmit={handlePageSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Page number"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (Number.isFinite(parsed)) {
                      goToPage(parsed);
                    } else {
                      setPageInput(String(pageNumber));
                    }
                  }}
                  className="h-10 w-16 rounded-lg border border-[#3A404B] bg-[#17191D] px-2 text-center font-mono text-xs text-[#F3F5F7] tabular-nums focus:border-[#98A2B2] focus:outline-none"
                />
                <span className="font-mono text-xs text-[#98A2B2] tabular-nums whitespace-nowrap">
                  of {numPages}
                </span>
              </form>

              <button
                type="button"
                onClick={() => goToPage(pageNumber + 1)}
                disabled={pageNumber >= numPages}
                aria-label="Next page"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#292D34] text-[#F3F5F7] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                disabled={zoom <= 0.6}
                aria-label="Zoom out"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#292D34] text-[#F3F5F7] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="inline-flex h-10 min-w-[56px] items-center justify-center rounded-lg px-2 font-mono text-xs text-[#E5E8ED] tabular-nums hover:bg-[#2F343D]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
                disabled={zoom >= 2.4}
                aria-label="Zoom in"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#292D34] text-[#F3F5F7] transition-colors hover:border-[#7B8494] hover:bg-[#31363F] disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
