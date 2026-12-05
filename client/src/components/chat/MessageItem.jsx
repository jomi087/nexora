import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sparkles } from 'lucide-react';

export default function MessageItem({ message }) {
  const isUser = message.role === 'user';

  return (
    <div
      className={`flex items-end gap-2.5 ${
        isUser ? 'justify-end' : 'justify-start'
      }`}
    >
      {!isUser && (
        <span className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/20">
          <Sparkles size={14} strokeWidth={2} />
        </span>
      )}

      <div
        className={`max-w-[88%] overflow-x-auto whitespace-pre-wrap wrap-break-word rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[80%] ${
          isUser
            ? 'rounded-br-md bg-linear-to-br from-cyan-500 to-cyan-600 text-white shadow-lg shadow-cyan-900/30'
            : 'rounded-bl-md border border-white/[0.07] bg-[#131a22] text-slate-200'
        }`}
      >
        <div className="markdown-content whitespace-normal">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {String(message.content ?? '')}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}
