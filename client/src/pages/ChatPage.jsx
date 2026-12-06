import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Sparkles } from 'lucide-react';

import Header from '../components/Header.jsx';
import MessageItem from '../components/chat/MessageItem.jsx';
import ChatInput from '../components/chat/ChatInput.jsx';
import TermsDrawer from '../components/chat/TermsDrawer.jsx';
import UploadedDocumentsPanel from '../components/chat/UploadedDocumentsPanel.jsx';
import { useAutoResizeTextarea } from '../hooks/useAutoResizeTextarea.js';
import { chatService } from '../services/chat.service.js';

const MAX_INPUT_HEIGHT = 140;

const SUGGESTIONS = [
  'Help me organize my day',
  'Explain a concept in simple words',
  'Find useful information about a topic',
];

export default function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [loadingReply, setLoadingReply] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [deletingDocId, setDeletingDocId] = useState(null);
  const [termsOpen, setTermsOpen] = useState(false);

  const conversationIdRef = useRef(localStorage.getItem('conversationId'));
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useAutoResizeTextarea(inputRef, input, MAX_INPUT_HEIGHT);

  // Load existing conversation on mount
  useEffect(() => {
    if (!conversationIdRef.current) return;

    const fetchConversation = async () => {
      const conversationId = conversationIdRef.current;
      setLoadingConversation(true);

      try {
        const conversation = await chatService.getConversation(conversationId);
        setMessages(conversation);
      } catch (err) {
        console.warn('Could not fetch conversation:', err);
      } finally {
        setLoadingConversation(false);
      }
    };

    fetchConversation();
  }, []);

  // Load documents uploaded by the authenticated user
  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        const docs = await chatService.getDocuments();
        setDocuments(Array.isArray(docs) ? docs : []);
      } catch (err) {
        console.warn('Could not fetch uploaded documents:', err);
      }
    };

    fetchDocuments();
  }, []);

  // Scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: loadingReply ? 'auto' : 'smooth',
    });
  }, [messages, loadingReply]);

  // Send message
  const sendMessage = async () => {
    const message = input.trim();
    if (!message || loadingReply) return;

    setMessages((prev) => [
      ...prev,
      { role: 'user', content: message, type: 'text' },
    ]);

    setInput('');
    setLoadingReply(true);

    try {
      const data = await chatService.sendMessage({
        message,
        ...(conversationIdRef.current && {
          conversationId: conversationIdRef.current,
        }),
      });

      if (!data.conversationId) {
        throw new Error('Invalid response from server.');
      }

      conversationIdRef.current = data.conversationId;
      localStorage.setItem('conversationId', data.conversationId);

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.content,
          type: data.format,
        },
      ]);
    } catch (err) {
      console.error('Chat error:', err);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          'Could not send your message. Try again.'
      );
    } finally {
      setLoadingReply(false);
    }
  };

  const handleUploadPdf = useCallback(async (file) => {
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      toast.error('Only PDF files are supported.');
      return;
    }

    setUploadingPdf(true);
    try {
      const data = await chatService.uploadDocument(file);
      if (data?.id && data?.filename) {
        setDocuments((prev) => [
          { id: data.id, filename: data.filename },
          ...prev,
        ]);
      }
      toast.success(
        `Uploaded "${file.name}"${data?.totalChunks ? ` (${data.totalChunks} chunks)` : ''}`,
      );
    } catch (err) {
      console.error('PDF upload error:', err);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          'Could not upload PDF. Try again.',
      );
    } finally {
      setUploadingPdf(false);
    }
  }, []);

  const handleDeleteDocument = useCallback(async (documentId) => {
    setDeletingDocId(documentId);
    try {
      await chatService.deleteDocument(documentId);
      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
    } catch (err) {
      console.error('Document delete error:', err);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          'Could not delete document. Try again.',
      );
    } finally {
      setDeletingDocId(null);
    }
  }, []);

  const startNewChat = useCallback(() => {
    conversationIdRef.current = null;
    localStorage.removeItem('conversationId');
    setMessages([]);
    setInput('');
  }, []);

  if (loadingConversation) {
    return (
      <div className="fixed inset-0 z-[9999] flex h-screen w-screen items-center justify-center bg-[#0b0f14]">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-600 border-t-indigo-500"></div>
      </div>
    );
  }

  return (
    <div
      aria-label="Nexora AI assistant chat"
      className="fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-[#0b0f14] text-slate-200"
    >
      {/* Header glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.10),transparent_70%)]"
      />

      {/* Top bar */}
      <Header onNewChat={startNewChat} />

      {/* User Uploaded Documents */}
      <UploadedDocumentsPanel
        documents={documents}
        onDelete={handleDeleteDocument}
        deletingId={deletingDocId}
      />

      {/* Messages */}
      <div className="chat-messages relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-3 px-4 py-3 sm:gap-5 sm:py-6">
          {/* Welcome screen */}
          {messages.length === 0 && !loadingReply && (
            <div className="my-auto flex flex-col items-center gap-3 py-3 text-center sm:gap-4 sm:py-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10 text-cyan-300 shadow-[0_0_40px_-8px_rgba(34,211,238,0.5)] sm:h-16 sm:w-16">
                <Sparkles size={24} strokeWidth={1.6} className="sm:hidden" />
                <Sparkles
                  size={28}
                  strokeWidth={1.6}
                  className="hidden sm:block"
                />
              </span>

              <div className="space-y-1.5">
                <h1 className="font-serif text-xl font-semibold text-slate-50 sm:text-4xl">
                  How can I help you today?
                </h1>
                <p className="text-sm text-slate-400">
                  Your AI assistant for answers, ideas, and everyday tasks.
                </p>
              </div>

              <div className="mt-1 flex max-w-xl flex-wrap justify-center gap-2 sm:mt-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setInput(s);
                      inputRef.current?.focus();
                    }}
                    className="rounded-full border border-white/10 bg-white/3 px-4 py-2 text-xs text-slate-300 transition-colors hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message List */}
          {messages.map((msg, index) => (
            <MessageItem key={index} message={msg} />
          ))}

          {/* Loading indicator */}
          {loadingReply && (
            <div className="flex items-end gap-2.5" aria-live="polite">
              <span className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/20">
                <Sparkles size={14} strokeWidth={2} />
              </span>

              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-white/[0.07] bg-[#131a22] px-4 py-3.5">
                <span className="sr-only">Waiting for a reply</span>

                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-300/70"
                    style={{ animationDelay: `${dot * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Composer Input */}
      <ChatInput
        input={input}
        setInput={setInput}
        textareaRef={inputRef}
        maxHeight={MAX_INPUT_HEIGHT}
        onSubmit={sendMessage}
        disabled={loadingReply}
        onUploadPdf={handleUploadPdf}
        uploadingPdf={uploadingPdf}
      />

      {/* Terms and Conditions Trigger */}
      <button
        type="button"
        onClick={() => setTermsOpen(true)}
        aria-label="Terms and Conditions"
        title="Terms and Conditions"
        className="fixed bottom-4 right-4 z-40 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#131a22] text-slate-400 shadow-lg shadow-black/40 transition hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-400"
      >
        <FileText size={15} strokeWidth={1.9} />
      </button>

      {/* Terms and Conditions Drawer */}
      <TermsDrawer isOpen={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}
