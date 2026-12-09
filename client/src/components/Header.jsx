import { memo, useEffect, useRef, useState } from 'react';
import { MessageCircle, User, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

function Header({
  onNewChat,
}) {
  const { user, isAuthenticated, logout } = useAuth();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close the dropdown when clicking outside it
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Close the dropdown when pressing Escape
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
  };

  return (
    <header
      className="relative z-40 flex w-full shrink-0 items-center justify-between gap-3 border-b border-white/6
        bg-[#0b0f14]/60 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur sm:px-6"
    >
      {/* Brand and model status */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-cyan-400 to-cyan-600 text-slate-950 shadow-lg shadow-cyan-500/20">
          <MessageCircle size={19} strokeWidth={2} />
        </span>

        <div className="min-w-0 leading-tight">
          <p className="truncate font-serif text-lg font-semibold text-slate-50">
            PersonalAI
          </p>
        </div>
      </div>

      {/* User profile and dropdown */}
      <div className="relative flex gap-5" ref={dropdownRef}>
        <button
          type="button"
          onClick={onNewChat}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-2
            text-xs font-medium text-slate-300 transition-colors
            hover:bg-white/10 hover:text-white"
        >
          + New Chat
        </button>
        <button
          type="button"
          onClick={() => setDropdownOpen((open) => !open)}
          aria-label={isAuthenticated ? 'User profile' : 'Sign in'}
          aria-expanded={dropdownOpen}
          aria-haspopup="true"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors
            focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              isAuthenticated
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300 hover:bg-cyan-400/20'
                : 'border-white/10 bg-white/4 text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
        >
          {isAuthenticated ? (
            <span className="text-sm font-semibold uppercase">
              {user?.email?.charAt(0) || 'U'}
            </span>
          ) : (
            <User size={18} strokeWidth={2} />
          )}
        </button>

        {isAuthenticated && dropdownOpen && (
          <div
            className="absolute right-0 top-full z-50 mt-2 w-66
            rounded-xl border border-white/10 bg-[#161e28]
            p-1.5 shadow-2xl shadow-black/50"
          >
            {user?.email && (
              <div className="truncate border-b border-white/6 px-3 py-2 text-xs text-slate-400">
                {user.email}
              </div>
            )}
            
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg
                px-3 py-2 text-left text-xs text-red-400
                hover:bg-white/5"
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export default memo(Header);
