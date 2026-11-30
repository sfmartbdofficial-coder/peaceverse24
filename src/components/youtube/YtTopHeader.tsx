import React from 'react';
import { Search, X, Film, Coins, Tv, Plus, Download } from 'lucide-react';
import { Peaceverse24Logo } from './Peaceverse24Logo';
import { UserProfile } from '../../types';

interface YtTopHeaderProps {
  userProfile: UserProfile;
  isAuthenticated?: boolean;
  hasChannel?: boolean;
  googleLoginBusy?: boolean;
  isAppInstalled?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit?: () => void;
  onLogoClick: () => void;
  onOpenShorts: () => void;
  isShortsActive?: boolean;
  onOpenWallet: () => void;
  onOpenProfile: () => void;
  onOpenAuth?: () => void;
  onContinueWithGoogle?: () => void;
  onOpenCreateChannel?: () => void;
  onOpenUpload?: () => void;
  onInstallApp?: () => void;
}

export const YtTopHeader: React.FC<YtTopHeaderProps> = ({
  userProfile,
  isAuthenticated = false,
  hasChannel = false,
  googleLoginBusy = false,
  isAppInstalled = false,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogoClick,
  onOpenShorts,
  isShortsActive,
  onOpenWallet,
  onOpenProfile,
  onOpenAuth,
  onContinueWithGoogle,
  onOpenCreateChannel,
  onOpenUpload,
  onInstallApp,
}) => {
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto h-14 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2.5">
        {!mobileSearchOpen ? (
          <>
            <Peaceverse24Logo compact onClick={onLogoClick} />

            {/* Desktop Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit?.();
              }}
              className="hidden sm:flex flex-1 max-w-md mx-3 items-center bg-zinc-100 border border-zinc-200 rounded-full px-3.5 h-10 focus-within:border-[#16A34A] focus-within:bg-white transition-colors"
            >
              <Search className="w-4 h-4 text-zinc-500 shrink-0 mr-2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Peaceverse24 videos, Quran, lectures..."
                className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                className="sm:hidden w-9 h-9 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                aria-label="Search videos"
              >
                <Search className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onOpenShorts}
                className={`h-9 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  isShortsActive
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
                }`}
                aria-label="Peace Shorts"
              >
                <Film className="w-3.5 h-3.5" />
                <span className={isAuthenticated ? '' : 'hidden md:inline'}>Shorts</span>
              </button>

              {!isAppInstalled && onInstallApp && (
                <button
                  type="button"
                  onClick={onInstallApp}
                  className="h-9 px-2.5 sm:px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  aria-label="অ্যাপ ইন্সটল করুন"
                  title="Peaceverse24 অ্যাপ ইন্সটল করুন"
                >
                  <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>ইন্সটল</span>
                </button>
              )}

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="h-9 px-2.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  aria-label="Coins Wallet"
                >
                  <Coins className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>{(userProfile.goldenCoins ?? 0).toLocaleString()}</span>
                </button>
              )}

              {!isAuthenticated ? (
                <button
                  type="button"
                  disabled={googleLoginBusy}
                  onClick={() => {
                    if (onContinueWithGoogle) {
                      onContinueWithGoogle();
                    } else {
                      onOpenAuth?.();
                    }
                  }}
                  className="h-9 px-2.5 sm:px-3.5 rounded-full bg-white hover:bg-zinc-50 border border-zinc-300 shadow-xs text-zinc-900 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.7-.06-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span className="whitespace-nowrap">
                    {googleLoginBusy ? 'Connecting...' : 'Continue with Google'}
                  </span>
                </button>
              ) : !hasChannel ? (
                <button
                  type="button"
                  onClick={onOpenCreateChannel}
                  className="h-9 px-3 sm:px-3.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span className="whitespace-nowrap">Create Channel</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="h-9 px-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenProfile}
                className="w-9 h-9 rounded-full overflow-hidden border-2 border-[#16A34A]/40 hover:border-[#16A34A] transition-colors cursor-pointer shrink-0"
                aria-label="Your Channel & Account"
                title={userProfile.email ? `${userProfile.name} (${userProfile.email})` : 'Account & Studio'}
              >
                <img
                  src={userProfile.avatar}
                  alt={userProfile.name}
                  className="w-full h-full object-cover"
                />
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit?.();
            }}
            className="flex flex-1 items-center gap-2"
          >
            <div className="flex flex-1 items-center bg-zinc-100 border border-zinc-200 rounded-full px-3.5 h-10 focus-within:border-[#16A34A] focus-within:bg-white">
              <Search className="w-4 h-4 text-zinc-500 shrink-0 mr-2" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Peaceverse24 videos..."
                className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="p-1 text-zinc-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="px-2.5 h-10 text-xs font-bold text-zinc-700 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}
      </div>
    </header>
  );
};
