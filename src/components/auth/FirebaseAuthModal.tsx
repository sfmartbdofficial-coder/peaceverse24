import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  Tv,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
} from '../../lib/firebase';
import { sanitizeInput } from '../../utils/security';

interface FirebaseAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (user: any) => void;
}

export const FirebaseAuthModal: React.FC<FirebaseAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [channelName, setChannelName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        setSuccessMsg(`স্বাগতম, ${user.displayName || 'Creator'}!`);
        setTimeout(() => {
          onSuccess?.(user);
          onClose();
        }, 600);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google সাইন-ইন সম্পন্ন করা যায়নি।');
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
      if (tab === 'login') {
        const user = await loginWithEmail(cleanEmail, password);
        if (user) {
          setSuccessMsg('সফলভাবে লগইন হয়েছে!');
          setTimeout(() => {
            onSuccess?.(user);
            onClose();
          }, 500);
        }
      } else if (tab === 'register') {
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
          setSuccessMsg('আপনার চ্যানেল সফলভাবে তৈরি হয়েছে!');
          setTimeout(() => {
            onSuccess?.(user);
            onClose();
          }, 600);
        }
      } else {
        await resetPassword(cleanEmail);
        setSuccessMsg('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
        setErrorMsg('ভুল ইমেইল অথবা পাসওয়ার্ড! অনুগ্রহ করে সঠিক তথ্য দিন।');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('এই ইমেইল দিয়ে ইতিমধ্যে চ্যানেল তৈরি আছে। লগইন করুন।');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।');
      } else {
        setErrorMsg(err?.message || 'একটি ত্রুটি ঘটেছে।');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white border border-zinc-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl text-zinc-950 flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-zinc-200 bg-white relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#DC2626] to-[#16A34A] flex items-center justify-center text-white shadow-xs">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-zinc-950">
                {tab === 'login'
                  ? 'Sign in to Peaceverse24'
                  : tab === 'register'
                  ? 'Create Your Channel'
                  : 'Reset Password'}
              </h2>
              <p className="text-[11px] text-zinc-500">
                সহজ ইউটিউব স্টাইল · শুধু ইমেইল ও আপনার চ্যানেল
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              onClose();
            }}
            className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-500 hover:text-zinc-950 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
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

          {tab !== 'forgot' && (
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
            {tab === 'register' && (
              <div>
                <label className="text-[11px] font-bold text-zinc-700 mb-1 block">
                  Channel Name (আপনার চ্যানেলের নাম)
                </label>
                <div className="relative flex items-center">
                  <Tv className="w-4 h-4 text-zinc-400 absolute left-3" />
                  <input
                    type="text"
                    required
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="যেমন: Peace Islam Studio"
                    className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-9 pr-3 text-sm text-zinc-950 focus:outline-none focus:border-[#16A34A] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-zinc-700 mb-1 block">
                Email Address (ইমেইল ঠিকানা)
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-9 pr-3 text-sm text-zinc-950 focus:outline-none focus:border-[#DC2626] focus:bg-white"
                />
              </div>
            </div>

            {tab !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-zinc-700">পাসওয়ার্ড</label>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setTab('forgot');
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-[11px] text-[#DC2626] hover:underline font-semibold cursor-pointer"
                    >
                      পাসওয়ার্ড ভুলে গেছেন?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="কমপক্ষে ৬ অক্ষর"
                    className="w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl pl-9 pr-9 text-sm text-zinc-950 focus:outline-none focus:border-[#DC2626] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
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
                tab === 'register'
                  ? 'bg-[#16A34A] hover:bg-[#15803D]'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C]'
              }`}
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {tab === 'login'
                      ? 'Sign In'
                      : tab === 'register'
                      ? 'Create My Channel'
                      : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-zinc-200 text-center text-xs text-zinc-600">
            {tab === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setSuccessMsg('');
                  setTab('register');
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
                  setTab('login');
                }}
                className="font-extrabold text-[#DC2626] hover:underline cursor-pointer"
              >
                ← লগইনে ফিরে যান
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
