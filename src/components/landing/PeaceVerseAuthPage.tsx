import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Eye,
  EyeOff,
  LogOut,
  Tv,
} from 'lucide-react';
import {
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
  logoutUser,
} from '../../lib/firebase';
import { Peaceverse24Logo } from '../youtube/Peaceverse24Logo';
import { sanitizeInput } from '../../utils/security';

interface PeaceVerseAuthPageProps {
  initialMode?: 'login' | 'signup' | 'forgot';
  currentUser?: any;
  onNavigateHome: () => void;
  onNavigateTo: (path: string) => void;
  onLogout?: () => void;
}

export const PeaceVerseAuthPage: React.FC<PeaceVerseAuthPageProps> = ({
  initialMode = 'login',
  currentUser,
  onNavigateHome,
  onNavigateTo,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [channelName, setChannelName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
    setSuccessMsg('');
  }, [initialMode]);

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    const msg = err?.message || '';
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/user-not-found'
    ) {
      return 'ভুল ইমেইল অথবা পাসওয়ার্ড! আবার চেষ্টা করুন।';
    }
    if (code === 'auth/invalid-email') {
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    }
    if (code === 'auth/email-already-in-use') {
      return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি চ্যানেল খোলা আছে। অনুগ্রহ করে লগইন করুন।';
    }
    if (code === 'auth/weak-password') {
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।';
    }
    return msg || 'সাইন-ইন করতে সমস্যা হয়েছে।';
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        setSuccessMsg(`স্বাগতম, ${user.displayName || 'Channel Creator'}!`);
        setTimeout(() => onNavigateHome(), 500);
      }
    } catch (err: any) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = sanitizeInput(email.trim());
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('সঠিক ইমেইল ঠিকানা দিন।');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const user = await loginWithEmail(cleanEmail, password);
        if (user) {
          setSuccessMsg('সফলভাবে লগইন হয়েছে!');
          setTimeout(() => onNavigateHome(), 450);
        }
      } else if (mode === 'signup') {
        const cleanChannel = sanitizeInput(channelName.trim());
        if (!cleanChannel) {
          setErrorMsg('আপনার চ্যানেলের নাম লিখুন।');
          setLoading(false);
          return;
        }
        try {
          localStorage.setItem('peaceverse_registered_name', cleanChannel);
        } catch {}
        const user = await registerWithEmail(cleanEmail, password, cleanChannel);
        if (user) {
          setSuccessMsg('আপনার Peaceverse24 চ্যানেল তৈরি হয়েছে!');
          setTimeout(() => onNavigateHome(), 500);
        }
      } else {
        await resetPassword(cleanEmail);
        setSuccessMsg('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
      }
    } catch (err: any) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white text-zinc-950 flex flex-col justify-between py-6 px-4 sm:px-6">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigateTo('/')}
          className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 px-3.5 py-2 rounded-full transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        <Peaceverse24Logo compact onClick={() => onNavigateTo('/')} />
      </header>

      <main className="w-full max-w-md mx-auto my-auto py-6">
        <div className="rounded-3xl p-6 sm:p-8 bg-white border border-zinc-200 shadow-xl space-y-5">
          <div className="text-center space-y-1">
            <span className="inline-block text-[10px] tracking-wider uppercase font-extrabold text-[#16A34A] bg-emerald-50 border border-emerald-200 px-3 py-0.5 rounded-full">
              Email + Your Channel
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950">
              {mode === 'login' && 'Sign in to Peaceverse24'}
              {mode === 'signup' && 'Create Your Channel'}
              {mode === 'forgot' && 'Reset Password'}
            </h1>
            <p className="text-xs text-zinc-500">
              {mode === 'login' && 'আপনার Email ID দিয়ে লগইন করুন'}
              {mode === 'signup' && 'কোনো পেইজের ঝামেলা নেই — শুধু ইমেইল ও চ্যানেলের নাম দিন'}
              {mode === 'forgot' && 'আপনার নিবন্ধিত ইমেইল ঠিকানা দিন'}
            </p>
          </div>

          {currentUser && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-[#16A34A] block">
                  Signed in
                </span>
                <p className="font-bold text-zinc-950 truncate">
                  {currentUser.displayName || currentUser.email}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="px-3 py-1.5 rounded-xl bg-[#16A34A] text-white font-bold text-[11px] cursor-pointer"
                >
                  Open Home
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (onLogout) await onLogout();
                    else await logoutUser();
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#DC2626] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Out</span>
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full h-11 px-4 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-900 hover:bg-zinc-100 font-bold text-xs flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.7-.06-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Continue with Google (Gmail)</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                <div className="flex-1 h-px bg-zinc-200" />
                <span>অথবা ইমেইল ব্যবহার করুন</span>
                <div className="flex-1 h-px bg-zinc-200" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="text-[11px] font-bold text-zinc-700 mb-1 block">
                  Channel Name (আপনার চ্যানেলের নাম)
                </label>
                <div className="relative flex items-center">
                  <Tv className="w-4 h-4 text-zinc-400 absolute left-3.5" />
                  <input
                    type="text"
                    required
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="যেমন: Peace Islam Studio"
                    className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-10 pr-3 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-zinc-700 mb-1 block">
                Email Address (ইমেইল)
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-10 pr-3 text-sm text-zinc-950 focus:outline-none focus:border-[#DC2626] focus:bg-white"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-zinc-700">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setMode('forgot');
                      }}
                      className="text-[11px] text-[#DC2626] hover:underline font-semibold cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                    className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-10 pr-10 text-sm text-zinc-950 focus:outline-none focus:border-[#DC2626] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full h-11 rounded-xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                mode === 'signup'
                  ? 'bg-[#16A34A] hover:bg-[#15803D]'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C]'
              }`}
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'login'
                      ? 'Sign In'
                      : mode === 'signup'
                      ? 'Create My Channel'
                      : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-zinc-200 text-center text-xs text-zinc-600">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setSuccessMsg('');
                  setMode('signup');
                  onNavigateTo('/signup');
                }}
                className="font-extrabold text-[#16A34A] hover:underline cursor-pointer"
              >
                নতুন চ্যানেল খুলুন (Create Channel) →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setSuccessMsg('');
                  setMode('login');
                  onNavigateTo('/login');
                }}
                className="font-extrabold text-[#DC2626] hover:underline cursor-pointer"
              >
                ← Sign In-এ ফিরে যান
              </button>
            )}
          </div>
        </div>
      </main>

      <footer className="w-full max-w-md mx-auto text-center text-[11px] text-zinc-500">
        <p>© 2026 Peaceverse24 — Peace in Every Video.</p>
      </footer>
    </div>
  );
};
