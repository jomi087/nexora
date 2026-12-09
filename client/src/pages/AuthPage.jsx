import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Mail, Lock, Eye, EyeOff, Loader2, Zap } from 'lucide-react';
import { authService } from '../services/auth.service.js';
import { useAuth } from '../context/AuthContext.jsx';

const AUTO_EMAIL = 'jomijoseph087@gmail.com';
const AUTO_PASSWORD = '1111111111';

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-3.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-cyan-400/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-cyan-400/10';

export default function AuthPage() {
  const navigate = useNavigate();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const { loginState } = useAuth();

  const signIn = async (mail, pass) => {
    const data = await authService.signin({
      email: mail,
      password: pass,
    });

    if (!data?.token) {
      throw new Error('Authentication token not received.');
    }

    loginState(data.token, { email: data.email });

    toast.success('Signed in successfully!');
    navigate('/', { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!email.trim() || !password) {
      toast.error('Please enter both email and password.');
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const data = await authService.signup({
          email: email.trim(),
          password,
        });

        if (!data?.token) {
          throw new Error('Authentication token not received.');
        }

        loginState(data.token, { email: data.email });

        toast.success('Account created successfully!');
        navigate('/', { replace: true });
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      console.error('Authentication error:', err);

      const message = err?.response?.data?.message;

      toast.error(
        Array.isArray(message)
          ? message.join(', ')
          : message || err?.message || 'Authentication failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAutoSignIn = async () => {
    if (!AUTO_EMAIL || !AUTO_PASSWORD) {
      toast.error('Configure AUTO_EMAIL and AUTO_PASSWORD first.');
      return;
    }

    setLoading(true);

    try {
      await signIn(AUTO_EMAIL, AUTO_PASSWORD);
    } catch (err) {
      console.error('Auto sign in error:', err);

      toast.error(err?.response?.data?.message || 'Auto sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const tabClass = (active) =>
    `flex-1 rounded-lg py-2 text-sm font-medium transition ${
      active
        ? 'bg-white/10 text-slate-50 shadow-sm'
        : 'text-slate-400 hover:text-slate-200'
    }`;

  return (
    <div className="relative flex min-h-screen w-full flex-1 items-center justify-center overflow-hidden bg-[#0a0f16] px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.07) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            WebkitMaskImage:
              'radial-gradient(ellipse 90% 80% at 50% 45%, #000 35%, transparent 100%)',
            maskImage:
              'radial-gradient(ellipse 90% 80% at 50% 45%, #000 35%, transparent 100%)',
          }}
        />
        <div className="absolute left-1/2 top-[40%] h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[340px] w-[340px] translate-x-1/4 translate-y-1/4 rounded-full bg-indigo-500/20 blur-[110px]" />
        <div className="absolute left-0 top-0 h-[300px] w-[300px] -translate-x-1/4 -translate-y-1/4 rounded-full bg-cyan-400/10 blur-[110px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-3xl border border-white/10 bg-[#111821]/80 p-7 text-slate-200 shadow-2xl shadow-black/50 backdrop-blur-xl">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-7 flex gap-1 rounded-xl border border-white/5 bg-black/25 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUp}
              onClick={() => setIsSignUp(false)}
              className={tabClass(!isSignUp)}
            >
              Sign in
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              onClick={() => setIsSignUp(true)}
              className={tabClass(isSignUp)}
            >
              Sign up
            </button>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </h2>

          <p className="mt-1.5 text-sm text-slate-400">
            {isSignUp
              ? 'Use your email and a password to get started.'
              : 'Sign in with your email and password to continue.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-300"
                htmlFor="auth-email"
              >
                Email
              </label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-slate-300"
                htmlFor="auth-password"
              >
                Password
              </label>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className={`${inputClass} pr-11`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 transition hover:text-slate-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-cyan-300 to-cyan-400 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:from-cyan-200 hover:to-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}

              {loading
                ? isSignUp
                  ? 'Creating account…'
                  : 'Signing in…'
                : isSignUp
                  ? 'Create account'
                  : 'Sign in'}
            </button>

            {!isSignUp && (
              <button
                type="button"
                onClick={handleAutoSignIn}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] py-3 text-sm font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Zap className="h-4 w-4 text-cyan-400" />
                Auto sign in
              </button>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => setIsSignUp((prev) => !prev)}
              className="font-medium text-cyan-400 transition hover:text-cyan-300 hover:underline"
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
