import { X } from 'lucide-react';

export default function UploadedDocumentsPanel({
  documents,
  onDelete,
  deletingId,
}) {
  if (!documents || documents.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label="Uploaded documents"
      className="fixed right-4 top-20 z-30 w-56 rounded-xl border border-white/10 bg-[#131a22]/95 p-2.5 shadow-xl shadow-black/40 backdrop-blur"
    >
      <p className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Uploaded PDFs
      </p>

      <ul className="flex max-h-52 flex-col gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {documents.map((doc) => {
          const isDeleting = deletingId === doc.id;
          return (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/6 bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <span className="truncate" title={doc.filename}>
                {doc.filename}
              </span>

              <button
                type="button"
                onClick={() => onDelete(doc.id)}
                disabled={isDeleting}
                aria-label={`Delete ${doc.filename}`}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-white/10 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X size={13} strokeWidth={2} />
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
