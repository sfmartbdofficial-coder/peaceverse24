import React from 'react';
import { Home, Film, Plus, Radio, User } from 'lucide-react';
import { isDefaultGeneratedAvatar } from '../../lib/firebase';

interface YtBottomNavProps {
  activeTab: 'home' | 'shorts' | 'live' | 'profile';
  liveRoomsCount?: number;
  hasChannel?: boolean;
  isAuthenticated?: boolean;
  userAvatar?: string;
  userName?: string;
  userEmail?: string;
  onSelectHome: () => void;
  onSelectShorts: () => void;
  onOpenCreate: () => void;
  onSelectLive: () => void;
  onSelectProfile: () => void;
}

function getMailInitial(name?: string, email?: string): string {
  const cleanName = (name || '').trim();
  if (
    cleanName &&
    cleanName.toLowerCase() !== 'member' &&
    cleanName.toLowerCase() !== 'user' &&
    cleanName.toLowerCase() !== 'guest' &&
    cleanName.toLowerCase() !== 'my channel'
  ) {
    const ch = cleanName.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail) {
    const ch = cleanEmail.replace(/[^a-zA-Z0-9]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  return '';
}

/**
 * 5-BUTTON Bottom Navigation (YouTube + TikTok):
 * 1. Home
 * 2. Shorts
 * 3. + Upload (Center Big Button)
 * 4. Live
 * 5. You (Main ID Logo before Channel) / My Channel (After Channel created)
 */
export const YtBottomNav: React.FC<YtBottomNavProps> = ({
  activeTab,
  liveRoomsCount = 0,
  hasChannel = false,
  isAuthenticated = false,
  userAvatar,
  userName = 'You',
  userEmail,
  onSelectHome,
  onSelectShorts,
  onOpenCreate,
  onSelectLive,
  onSelectProfile,
}) => {
  const hasRealAvatar = Boolean(userAvatar && !isDefaultGeneratedAvatar(userAvatar));
  const initialLetter = getMailInitial(userName, userEmail);
  const labelText = hasChannel ? 'My Channel' : 'You';

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-xl mx-auto h-16 px-1.5 sm:px-3 grid grid-cols-5 items-center">
        {/* 1. Home */}
        <button
          type="button"
          onClick={onSelectHome}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 cursor-pointer transition-colors ${
            activeTab === 'home' ? 'text-[#DC2626]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <Home className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={activeTab === 'home' ? 2.4 : 2} />
          <span className="text-[10px] sm:text-[11px] font-bold leading-none">Home</span>
        </button>

        {/* 2. Shorts */}
        <button
          type="button"
          onClick={onSelectShorts}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 cursor-pointer transition-colors ${
            activeTab === 'shorts' ? 'text-[#DC2626]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <Film className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={activeTab === 'shorts' ? 2.4 : 2} />
          <span className="text-[10px] sm:text-[11px] font-bold leading-none">Shorts</span>
        </button>

        {/* 3. Big + Upload Button */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={onOpenCreate}
            aria-label="Upload Video, Short or Go Live"
            className="w-12 h-12 -mt-3 rounded-full bg-gradient-to-tr from-[#DC2626] via-[#EF4444] to-[#16A34A] text-white shadow-lg shadow-red-500/25 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center border-4 border-white cursor-pointer"
          >
            <Plus className="w-6 h-6" strokeWidth={2.75} />
          </button>
          <span className="text-[9px] font-extrabold text-zinc-700 leading-none mt-0.5">Upload</span>
        </div>

        {/* 4. Live */}
        <button
          type="button"
          onClick={onSelectLive}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-12 cursor-pointer transition-colors ${
            activeTab === 'live' ? 'text-[#16A34A]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <div className="relative">
            <Radio className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={activeTab === 'live' ? 2.4 : 2} />
            {liveRoomsCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-extrabold flex items-center justify-center">
                {liveRoomsCount}
              </span>
            )}
          </div>
          <span className="text-[10px] sm:text-[11px] font-bold leading-none">Live</span>
        </button>

        {/* 5. You (Main ID Logo) OR My Channel (after channel creation) */}
        <button
          type="button"
          onClick={onSelectProfile}
          aria-label={labelText}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 cursor-pointer transition-colors ${
            activeTab === 'profile' ? 'text-[#16A34A]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          {hasRealAvatar ? (
            <span
              className={`w-6 h-6 rounded-full overflow-hidden border-2 transition-colors ${
                activeTab === 'profile' ? 'border-[#16A34A]' : 'border-zinc-300'
              }`}
            >
              <img src={userAvatar} alt={userName} className="w-full h-full object-cover" />
            </span>
          ) : isAuthenticated && initialLetter ? (
            <span
              className={`w-6 h-6 rounded-full bg-[#16A34A] text-white text-[11px] font-extrabold flex items-center justify-center border-2 transition-colors ${
                activeTab === 'profile' ? 'border-zinc-950' : 'border-emerald-200'
              }`}
            >
              {initialLetter}
            </span>
          ) : (
            <User className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={activeTab === 'profile' ? 2.4 : 2} />
          )}
          <span className="text-[10px] sm:text-[11px] font-bold leading-none truncate max-w-full px-0.5">
            {labelText}
          </span>
        </button>
      </div>
    </nav>
  );
};
