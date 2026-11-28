import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  X,
  AlertCircle,
  MailCheck,
  Tv,
  Mail,
  Lock,
  Play,
} from 'lucide-react';
import {
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  resetPassword,
} from '../../lib/firebase';
import { useLanguage } from '../../context/LanguageContext';
import { SupportedLanguage } from '../../i18n/languages';
import { sanitizeInput } from '../../utils/security';
import { useHistoryBack } from '../../utils/backNavigation';
import { Peaceverse24Logo } from '../youtube/Peaceverse24Logo';

interface PeaceVerseLandingProps {
  onNavigateTo: (path: string) => void;
  onEnterGuestMode?: () => void;
  onOpenDownloadModal?: () => void;
  onOpenLegalTab?: (tab: string) => void;
}

const FOOTER_LANGS: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ar', label: 'العربية' },
  { code: 'ur', label: 'اردو' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'id', label: 'Bahasa Indonesia' },
];

export const PeaceVerseLanding: React.FC<PeaceVerseLandingProps> = ({
  onNavigateTo,
  onEnterGuestMode,
  onOpenLegalTab,
}) => {
  const { currentLang, setLanguage } = useLanguage();

  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [channelName, setChannelName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Forgotten Password Modal State
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  useHistoryBack(showResetModal, () => setShowResetModal(false), 'landing-reset');

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    const msg = err?.message || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'ভুল ইমেইল অথবা পাসওয়ার্ড। অনুগ্রহ করে আবার চেষ্টা করুন।';
    }
    if (code === 'auth/email-already-in-use') {
      return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি চ্যানেল খোলা আছে। অনুগ্রহ করে লগইন করুন।';
    }
    if (code === 'auth/weak-password') {
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।';
    }
    if (code === 'auth/invalid-email') {
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google সাইন-ইন বাতিল হয়েছে।';
    }
    return msg || 'Authentication failed. Please try again.';
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        onNavigateTo('/home');
      }
    } catch (err: any) {
      setAuthError(mapAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanEmail = sanitizeInput(email.trim());
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('অনুগ্রহ করে আপনার সঠিক ইমেইল আইডি দিন।');
      return;
    }
    if (!password || password.length < 6) {
      setAuthError('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'login') {
        await loginWithEmail(cleanEmail, password);
        onNavigateTo('/home');
      } else {
        const cleanChannel = sanitizeInput(channelName.trim());
        if (!cleanChannel) {
          setAuthError('আপনার চ্যানেলের নাম লিখুন।');
          setBusy(false);
          return;
        }
        try {
          localStorage.setItem('peaceverse_registered_name', cleanChannel);
        } catch {}
        const user = await registerWithEmail(cleanEmail, password, cleanChannel);
        if (user) {
          onNavigateTo('/home');
        }
      }
    } catch (err: any) {
      setAuthError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetFeedback(null);
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setResetError('সঠিক ইমেইল ঠিকানা দিন।');
      return;
    }
    setResetLoading(true);
    try {
      await resetPassword(resetEmail.trim());
      setResetFeedback('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
    } catch (err: any) {
      setResetError(mapAuthError(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-white text-zinc-950 font-sans">
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-[960px] flex flex-col lg:flex-row items-center lg:items-start justify-between gap-8 lg:gap-12">
          {/* LEFT SIDE: YouTube-Style Brand + Instant Watch */}
          <div className="w-full lg:w-[46%] flex flex-col items-center lg:items-start text-center lg:text-left lg:pt-8 space-y-5">
            <Peaceverse24Logo showTagline />

            <h1 className="text-[32px] sm:text-[42px] font-extrabold tracking-tight text-zinc-950 leading-[1.12]">
              Peace in Every <span className="text-[#DC2626]">Video</span>
            </h1>

            <p className="text-[15px] sm:text-[17px] leading-relaxed text-zinc-600 max-w-[440px]">
              সহজ ইউটিউব স্টাইল! কোনো পেইজের ঝামেলা নেই — শুধু আপনার <strong>Email ID</strong> ও{' '}
              <strong>নিজস্ব Channel</strong> দিয়ে ভিডিও আপলোড, Peace Shorts এবং Peace Live চালান।
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
              {onEnterGuestMode && (
                <button
                  type="button"
                  onClick={onEnterGuestMode}
                  className="h-12 px-6 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-extrabold shadow-md shadow-red-500/20 inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Watch Videos Now</span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: Simple YouTube-Style Email + Channel Card */}
          <div className="w-full lg:w-[50%] flex flex-col items-center">
            <div className="w-full max-w-[410px] bg-white rounded-3xl border border-zinc-200 shadow-xl p-5 sm:p-6 space-y-4">
              {/* 1-Click Google (Gmail) Sign-In */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy || googleBusy}
                className="w-full h-11 px-4 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-xl text-sm font-bold text-zinc-900 flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                )}
                <span>Continue with Google (Gmail)</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] font-semibold text-zinc-400">
                <div className="flex-1 h-px bg-zinc-200" />
                <span>অথবা ইমেইল দিয়ে</span>
                <div className="flex-1 h-px bg-zinc-200" />
              </div>

              {/* Clean Toggle: Sign In vs Create Channel */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`h-9 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    authTab === 'login'
                      ? 'bg-white text-zinc-950 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setAuthError(null);
                  }}
                  className={`h-9 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    authTab === 'signup'
                      ? 'bg-[#16A34A] text-white shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  Create Channel
                </button>
              </div>

              {authError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {authTab === 'signup' && (
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#16A34A]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 mb-1">
                    Email ID (ইমেইল ঠিকানা)
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      autoComplete="email"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#DC2626]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 mb-1">
                    Password (পাসওয়ার্ড)
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="কমপক্ষে ৬ অক্ষর"
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      className="w-full h-11 pl-10 pr-10 rounded-xl border border-zinc-200 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#DC2626]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 text-zinc-500 hover:text-zinc-900 p-1 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className={`w-full h-11 rounded-xl text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors ${
                    authTab === 'login'
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                      : 'bg-[#16A34A] hover:bg-[#15803D]'
                  }`}
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {authTab === 'login' ? 'Sign In' : 'Create My Channel'}
                  </span>
                </button>
              </form>

              {authTab === 'login' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email.includes('@') ? email : '');
                      setResetError(null);
                      setResetFeedback(null);
                      setShowResetModal(true);
                    }}
                    className="text-xs text-[#DC2626] hover:underline font-semibold cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Clean Peaceverse24 Footer */}
      <footer className="bg-white border-t border-zinc-200 py-4 px-4 text-xs text-zinc-500">
        <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {FOOTER_LANGS.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`hover:underline cursor-pointer ${
                  currentLang === lang.code ? 'font-bold text-zinc-950' : ''
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenLegalTab?.('guidelines')}
              className="hover:underline cursor-pointer"
            >
              Halal Guidelines
            </button>
            <button
              type="button"
              onClick={() => onOpenLegalTab?.('privacy')}
              className="hover:underline cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegalTab?.('terms')}
              className="hover:underline cursor-pointer"
            >
              Terms
            </button>
            <span>Peaceverse24 © 2026</span>
          </div>
        </div>
      </footer>

      {/* Reset Password Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-950">Reset Password</h3>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="p-1 text-zinc-500 hover:text-zinc-900 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePasswordReset} className="p-5 space-y-3">
              <p className="text-xs text-zinc-600">
                আপনার চ্যানেলের ইমেইল ঠিকানা দিন, রিসেট লিংক পাঠানো হবে।
              </p>
              <input
                type="email"
                placeholder="name@gmail.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
                className="w-full h-11 px-3.5 border border-zinc-200 rounded-xl text-sm text-zinc-950 focus:outline-none focus:border-[#DC2626]"
              />
              {resetError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}
              {resetFeedback && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-bold flex items-center gap-2">
                  <MailCheck className="w-4 h-4 shrink-0" />
                  <span>{resetFeedback}</span>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="h-10 px-4 rounded-xl bg-zinc-100 text-zinc-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="h-10 px-5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {resetLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Send Link</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
