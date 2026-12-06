import { ExternalLink, FileText, X } from 'lucide-react';
import termsPdfUrl from '../../../../server/src/upload/Nexora_AI_Sample_Terms_and_Conditions.pdf';

export default function TermsDrawer({ isOpen, onClose }) {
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
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-6xl flex-col border-l border-white/10 bg-[#0e141b] shadow-2xl shadow-black/60 transition-transform duration-300 ease-in-out ${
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
                Nexora AI Legal Document (PDF)
              </p>
            </div>
          </div>

          <div className='flex gap-2'>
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

        {/* PDF Viewer Section */}
        <div className="min-h-0 flex-1 overflow-auto bg-[#161e28] p-3">
          {isOpen && (
            <iframe
              src={`${termsPdfUrl}#toolbar=1&scrollbar=1&view=FitH`}
              title="Nexora AI Terms and Conditions"
              className="h-full min-h-125 w-full rounded-lg border border-white/10 bg-white shadow-inner"
            />
          )}
        </div>
      </aside>
    </>
  );
}
