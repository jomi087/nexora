import { ArrowUp } from 'lucide-react';

export default function ChatInput({
  input,
  setInput,
  textareaRef,
  maxHeight,
  onSubmit,
  disabled,
}) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit();
    }
  };

  const canSend = input.trim().length > 0 && !disabled;

  return (
    <div className="relative shrink-0 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-1 sm:pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:pt-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="mx-auto w-full max-w-5xl px-4"
      >
        <div className="relative rounded-2xl border border-white/10 bg-[#131a22] shadow-xl shadow-black/30 transition focus-within:border-cyan-400/60 focus-within:ring-4 focus-within:ring-cyan-400/10">
          <textarea
            ref={textareaRef}
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Nexora..."
            aria-label="Message"
            style={{ maxHeight }}
            className="block w-full resize-none overflow-x-hidden border-0 bg-transparent px-4 pb-1 pt-3.5 text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />

          <div className="flex items-center justify-end gap-2 px-2.5 pb-2.5 pt-1">
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-0 bg-cyan-400 text-slate-950 transition hover:bg-cyan-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500 disabled:hover:bg-white/[0.06] disabled:active:scale-100"
            >
              <ArrowUp size={18} strokeWidth={2.2} />
            </button>
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-600">
          Enter to send &middot; Shift + Enter for a new line
        </p>
      </form>
    </div>
  );
}
