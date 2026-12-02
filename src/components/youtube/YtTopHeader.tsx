import React from 'react';
import { Search, X, Coins, Plus, Download, Settings, Crown } from 'lucide-react';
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
  onOpenShorts?: () => void;
  isShortsActive?: boolean;
  onOpenWallet: () => void;
  onOpenPremium?: () => void;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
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
  isAppInstalled = false,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogoClick,
  onOpenWallet,
  onOpenPremium,
  onOpenSettings,
  onOpenUpload,
  onInstallApp,
}) => {
  const isPremiumActive = Boolean(
    userProfile.isPremium &&
      (!userProfile.premiumExpiresAt || Date.parse(userProfile.premiumExpiresAt) > Date.now())
  );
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
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                className="sm:hidden w-8 h-8 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
                aria-label="Search videos"
              >
                <Search className="w-4.5 h-4.5" />
              </button>

              {!isAppInstalled && onInstallApp && (
                <button
                  type="button"
                  onClick={onInstallApp}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  aria-label="Install App"
                  title="Peaceverse24 অ্যাপ ইন্সটল করুন"
                >
                  <Download className="w-4 h-4 stroke-[2.4]" />
                </button>
              )}

              {onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 border ${
                    isPremiumActive
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-zinc-100 hover:bg-amber-50 border-zinc-200 text-zinc-800'
                  }`}
                  aria-label="Peaceverse24 Premium"
                  title={isPremiumActive ? 'Premium Active' : 'Get Peaceverse24 Premium'}
                >
                  <Crown className={`w-3.5 h-3.5 ${isPremiumActive ? 'text-amber-500 fill-amber-400' : 'text-amber-600'}`} />
                  <span className="hidden md:inline">{isPremiumActive ? 'Premium' : 'Ad-Free'}</span>
                </button>
              )}

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  aria-label="Coins Wallet"
                >
                  <Coins className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span className="tabular-nums">{(userProfile.goldenCoins ?? 0).toLocaleString()}</span>
                </button>
              )}

              {isAuthenticated && hasChannel && (
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
              )}

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
                  aria-label="Settings"
                  title="Settings"
                >
                  <Settings className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </button>
              )}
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
