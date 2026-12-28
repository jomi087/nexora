import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ExternalLink, FileText, X, ZoomIn, ZoomOut } from 'lucide-react';
import termsPdfUrl from '../../../../server/src/upload/Nexora_AI_Sample_Terms_and_Conditions.pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).href;

function PdfPageCanvas({ pdfDoc, pageNumber, scale }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });

        await renderTask.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error(`Failed to render PDF page ${pageNumber}:`, err);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <canvas
      ref={canvasRef}
      className="mx-auto block max-w-full rounded-lg border border-white/10 bg-white shadow-lg shadow-black/40"
    />
  );
}

export default function TermsDrawer({ isOpen, onClose }) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const pdfDocRef = useRef(null);

  useEffect(() => {
    if (!isOpen || pdfDocRef.current) return;

    let cancelled = false;
    let loadingTask = null;

    const loadPdf = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(termsPdfUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} while fetching PDF`);
        }

        const data = await response.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({
          data,
          standardFontDataUrl: '/pdfjs-standard-fonts/',
        });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load Terms and Conditions PDF:', err);
          setError(
            err?.message
              ? `Unable to load the Terms and Conditions PDF (${err.message}).`
              : 'Unable to load the Terms and Conditions PDF.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      if (!pdfDocRef.current && loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [isOpen]);

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs transition-opacity"
        />
      )}

      <aside
        aria-label="Terms and Conditions"
        aria-hidden={!isOpen}
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-3xl flex-col border-l border-white/10 bg-[#0e141b] shadow-2xl shadow-black/60 transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/20">
              <FileText size={16} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-100">
                Terms &amp; Conditions
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                Nexora AI Legal Document
                {numPages > 0 ? ` · ${numPages} pages` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-1.5 py-1 sm:flex">
              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.max(0.75, +(s - 0.15).toFixed(2)))
                }
                aria-label="Zoom out"
                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ZoomOut size={13} />
              </button>
              <span className="min-w-10 text-center text-[11px] font-medium text-slate-300">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setScale((s) => Math.min(2, +(s + 0.15).toFixed(2)))
                }
                aria-label="Zoom in"
                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ZoomIn size={13} />
              </button>
            </div>

            <a
              href={termsPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <ExternalLink size={13} strokeWidth={2} />
              <span>Open</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Terms and Conditions"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Scrollable PDF Pages (no visible scrollbar) */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#161e28] p-4 sm:p-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {loading && (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Loading Terms &amp; Conditions...
            </div>
          )}

          {error && (
            <div className="flex h-full items-center justify-center text-sm text-red-400">
              {error}
            </div>
          )}

          {!loading && !error && pdfDoc && (
            <div className="flex flex-col gap-4">
              {Array.from({ length: numPages }, (_, index) => (
                <PdfPageCanvas
                  key={index + 1}
                  pdfDoc={pdfDoc}
                  pageNumber={index + 1}
                  scale={scale}
                />
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
