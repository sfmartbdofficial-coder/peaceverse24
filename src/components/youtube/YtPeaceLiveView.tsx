import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  Users,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Gift,
  Swords,
  Send,
  ShieldCheck,
  Plus,
  LogOut,
  Flag,
  Share2,
  Volume2,
  VolumeX,
  Clock,
  Crown,
  UserPlus,
  UserCheck,
  Wallet,
  Ban,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  PeaceLiveRoom,
  PeaceLiveSeat,
  PeaceLiveChatMessage,
  UserProfile,
} from '../../types';
import { PeaceGift, calculateGiftSplit } from '../../data/peaceGifts';
import { SHOWCASE_LIVE_ROOMS } from '../../data/youtubeShowcase';
import {
  auth,
  subscribeToPeaceLiveRooms,
  createOrUpdatePeaceLiveRoom,
  updatePeaceLiveSeat,
  togglePeaceLivePkBattle,
  subscribeToPeaceLiveChat,
  sendPeaceLiveChatMessage,
  endPeaceLiveRoom,
  isTargetFollowedLocally,
} from '../../lib/firebase';
import { filterHalalChatText } from '../../utils/halalChatFilter';
import { YtGiftModal } from './YtGiftModal';

interface YtPeaceLiveViewProps {
  userProfile: UserProfile;
  blockedCreatorIds: string[];
  followsTick?: number;
  onDeductCoinsAndAwardBeans: (
    coins: number,
    isHostRecipient: boolean
  ) => boolean | Promise<boolean>;
  onOpenWallet: () => void;
  onOpenHostWallet?: () => void;
  onRequestNidVerification: () => void;
  onOpenReportBlockRoom: (room: PeaceLiveRoom) => void;
  onToggleFollowHost?: (hostId: string, hostName: string, hostAvatar: string) => void;
}

function buildDefaultSixSeats(
  hostId: string,
  hostName: string,
  hostAvatar: string
): PeaceLiveSeat[] {
  return [
    {
      seatIndex: 0,
      role: 'host',
      userId: hostId,
      userName: hostName,
      userAvatar: hostAvatar,
      micOn: true,
      camOn: true,
      beansEarned: 0,
    },
    ...[1, 2, 3, 4, 5].map((idx) => ({
      seatIndex: idx,
      role: 'guest' as const,
      micOn: false,
      camOn: false,
      beansEarned: 0,
    })),
  ];
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatViewers(count: number): string {
  if (count >= 1000) {
    const k = (count / 1000).toFixed(1).replace(/\.0$/, '');
    return `${k}K`;
  }
  return count.toLocaleString();
}

const DEFAULT_QARI_CHAT: PeaceLiveChatMessage[] = [
  {
    id: 'demo-chat-1',
    userId: 'viewer-sadia',
    userName: 'Sadia Rahman',
    text: 'Mashallah',
    createdAtMillis: Date.now() - 25000,
  },
  {
    id: 'demo-chat-2',
    userId: 'viewer-karim',
    userName: 'Karim Hasan',
    text: 'Amin',
    createdAtMillis: Date.now() - 18000,
  },
  {
    id: 'demo-chat-3',
    userId: 'viewer-tariq',
    userName: 'Tariqul Islam',
    text: 'Beautiful recitation',
    createdAtMillis: Date.now() - 9000,
  },
];

export const YtPeaceLiveView: React.FC<YtPeaceLiveViewProps> = ({
  userProfile,
  blockedCreatorIds,
  followsTick,
  onDeductCoinsAndAwardBeans,
  onOpenWallet,
  onOpenHostWallet,
  onRequestNidVerification,
  onOpenReportBlockRoom,
  onToggleFollowHost,
}) => {
  const [liveRooms, setLiveRooms] = useState<PeaceLiveRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    SHOWCASE_LIVE_ROOMS[0]?.id || 'live-room-qari-ahmad'
  );
  const [showStartForm, setShowStartForm] = useState(false);
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('Quran & Recitation');
  const [chatMessages, setChatMessages] = useState<PeaceLiveChatMessage[]>(DEFAULT_QARI_CHAT);
  const [chatInput, setChatInput] = useState('');
  const [chatWarning, setChatWarning] = useState<string | null>(null);
  const [showGiftModal, setShowGiftModal] = useState(false);

  // Join seat chooser (Video or Audio only)
  const [pendingSeatIndex, setPendingSeatIndex] = useState<number | null>(null);

  // Room controls
  const [roomMuted, setRoomMuted] = useState(false);
  const [localFollowedMap, setLocalFollowedMap] = useState<Record<string, boolean>>({});
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Tiered Gift Animations
  const [smallGiftFly, setSmallGiftFly] = useState<{
    id: number;
    icon: string;
    name: string;
    sender: string;
  } | null>(null);
  const [mediumBigBanner, setMediumBigBanner] = useState<{
    id: number;
    icon: string;
    name: string;
    sender: string;
    coins: number;
  } | null>(null);
  const [monsterFullScreen, setMonsterFullScreen] = useState<{
    id: number;
    icon: string;
    name: string;
    sender: string;
    coins: number;
  } | null>(null);

  const [pkSecondsLeft, setPkSecondsLeft] = useState(0);
  const [pkWinnerBanner, setPkWinnerBanner] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const blockedSet = useMemo(() => new Set(blockedCreatorIds), [blockedCreatorIds]);
  const isNidVerified = userProfile.nidVerification?.status === 'verified';

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(null), 2600);
  };

  useEffect(() => {
    const unsub = subscribeToPeaceLiveRooms((rooms) => {
      setLiveRooms(rooms);
    });
    return () => unsub();
  }, []);

  const allRooms = useMemo(() => {
    const map = new Map<string, PeaceLiveRoom>();
    SHOWCASE_LIVE_ROOMS.forEach((r) => map.set(r.id, r));
    liveRooms.forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).filter(
      (r) => !blockedSet.has(r.hostId) && !blockedSet.has(r.hostName)
    );
  }, [liveRooms, blockedSet]);

  const activeRoom = useMemo(
    () => allRooms.find((r) => r.id === activeRoomId) || allRooms[0] || null,
    [allRooms, activeRoomId]
  );

  // Live chat listener for active room
  useEffect(() => {
    if (!activeRoom) {
      setChatMessages([]);
      return;
    }
    const isShowcase = SHOWCASE_LIVE_ROOMS.some((r) => r.id === activeRoom.id);
    if (isShowcase) {
      setChatMessages(DEFAULT_QARI_CHAT);
    } else {
      setChatMessages([
        {
          id: 'welcome-room',
          userId: 'system',
          userName: 'Peaceverse24 Live',
          text: 'Assalamu Alaikum! 100% Halal Peace Live Room.',
          createdAtMillis: Date.now(),
        },
      ]);
    }
    const unsub = subscribeToPeaceLiveChat(activeRoom.id, (msgs) => {
      if (msgs.length > 0) {
        const filtered = msgs.filter((m) => filterHalalChatText(m.text).allowed);
        setChatMessages(
          isShowcase && filtered.length === 0 ? DEFAULT_QARI_CHAT : filtered
        );
      }
    });
    return () => unsub();
  }, [activeRoom?.id]);

  // Keep chat scrolled to newest messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatMessages.length]);

  // 5-Minute (300s) PK Battle countdown ticker + auto winner crown announcement
  useEffect(() => {
    if (!activeRoom?.pkBattle?.active) {
      setPkSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.ceil((activeRoom.pkBattle!.endsAtMillis - Date.now()) / 1000)
      );
      setPkSecondsLeft(rem);
      if (rem === 0 && activeRoom.pkBattle?.active) {
        const winner =
          activeRoom.pkBattle.hostScore >= activeRoom.pkBattle.challengerScore
            ? activeRoom.hostName
            : activeRoom.pkBattle.challengerName;
        setPkWinnerBanner(`👑 ${winner} wins the Crown! (Halal Gift Score Only)`);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [
    activeRoom?.pkBattle?.active,
    activeRoom?.pkBattle?.endsAtMillis,
    activeRoom?.pkBattle?.hostScore,
    activeRoom?.pkBattle?.challengerScore,
    activeRoom?.hostName,
  ]);

  const fetchZegoRoomToken = async (roomId: string) => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      if (!token) return;
      await fetch('/api/zego/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ roomId }),
      });
    } catch {}
  };

  const handleStartLiveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isNidVerified) {
      onRequestNidVerification();
      return;
    }
    const currentUserId = userProfile.id || 'guest-user';
    const roomId = `live-${currentUserId}-${Date.now()}`;
    const room: PeaceLiveRoom = {
      id: roomId,
      title: newRoomTitle.trim() || `${userProfile.name} - Live`,
      category: newRoomCategory,
      hostId: currentUserId,
      hostName: userProfile.name,
      hostAvatar: userProfile.avatar,
      isLive: true,
      status: 'live',
      viewersCount: 1,
      totalBeans: 0,
      seats: buildDefaultSixSeats(currentUserId, userProfile.name, userProfile.avatar),
      createdAtMillis: Date.now(),
      startedAtMillis: Date.now(),
    };
    setLiveRooms((prev) => [room, ...prev]);
    setActiveRoomId(room.id);
    setShowStartForm(false);
    setNewRoomTitle('');
    await createOrUpdatePeaceLiveRoom(room);
    void fetchZegoRoomToken(room.id);
  };

  const applySeatJoin = async (seatIndex: number, mode: 'video' | 'audio') => {
    if (!activeRoom) return;
    const myId = userProfile.id || 'guest-user';
    const updatedSeats = activeRoom.seats.map((s) => {
      if (s.seatIndex === seatIndex) {
        return {
          ...s,
          userId: myId,
          userName: userProfile.name || 'You',
          userAvatar: userProfile.avatar,
          micOn: true,
          camOn: mode === 'video',
        };
      }
      if (s.userId === myId && s.role === 'guest') {
        return {
          seatIndex: s.seatIndex,
          role: 'guest' as const,
          micOn: false,
          camOn: false,
          beansEarned: 0,
        };
      }
      return s;
    });

    setPendingSeatIndex(null);
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });
    triggerToast(
      mode === 'video'
        ? `Seat ${seatIndex + 1} joined with Video`
        : `Seat ${seatIndex + 1} joined with Audio only`
    );
    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
  };

  const handleSeatClick = async (seatIndex: number) => {
    if (!activeRoom || seatIndex === 0) return;
    const targetSeat = activeRoom.seats.find((s) => s.seatIndex === seatIndex);
    if (!targetSeat) return;

    const myId = userProfile.id || 'guest-user';
    const isMySeat = targetSeat.userId === myId;

    if (!targetSeat.userId) {
      setPendingSeatIndex(seatIndex);
      return;
    }

    if (isMySeat || activeRoom.hostId === myId) {
      const updatedSeats = activeRoom.seats.map((s) =>
        s.seatIndex === seatIndex
          ? { seatIndex: s.seatIndex, role: 'guest' as const, micOn: false, camOn: false, beansEarned: 0 }
          : s
      );
      setLiveRooms((prev) => {
        const exists = prev.some((r) => r.id === activeRoom.id);
        if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
        return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
      });
      triggerToast(`Left Seat ${seatIndex + 1}`);
      await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
    }
  };

  const handleToggleMic = async (seatIndex: number) => {
    if (!activeRoom) return;
    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seatIndex ? { ...s, micOn: !s.micOn } : s
    );
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });
    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
  };

  const handleTogglePkBattle = async () => {
    if (!activeRoom) return;
    const isCurrentlyActive = Boolean(activeRoom.pkBattle?.active);
    setPkWinnerBanner(null);

    const nextPk = isCurrentlyActive
      ? { ...activeRoom.pkBattle!, active: false }
      : {
          active: true,
          startedAtMillis: Date.now(),
          endsAtMillis: Date.now() + 5 * 60 * 1000, // 5 min timer
          hostScore: 120,
          challengerScore: 95,
          challengerName:
            activeRoom.pkBattle?.challengerName ||
            activeRoom.seats.find((s) => s.seatIndex > 0 && s.userName)?.userName ||
            'Ustad Tariq',
          challengerAvatar: activeRoom.pkBattle?.challengerAvatar,
        };

    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, pkBattle: nextPk }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, pkBattle: nextPk } : r));
    });
    await togglePeaceLivePkBattle(activeRoom.id, nextPk);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !chatInput.trim()) return;

    const filterCheck = filterHalalChatText(chatInput);
    if (!filterCheck.allowed) {
      setChatWarning('100% Halal Chat: খারাপ শব্দ বা জুয়া সংক্রান্ত কথা অনুমোদিত নয়।');
      window.setTimeout(() => setChatWarning(null), 3500);
      return;
    }

    const currentUserId = userProfile.id || 'guest-user';
    const msg: PeaceLiveChatMessage = {
      id: `local-${Date.now()}`,
      userId: currentUserId,
      userName: userProfile.name || 'Guest',
      userAvatar: userProfile.avatar,
      text: filterCheck.sanitizedText,
      createdAtMillis: Date.now(),
    };
    setChatMessages((prev) => [...prev, msg]);
    setChatInput('');
    await sendPeaceLiveChatMessage(activeRoom.id, {
      userId: currentUserId,
      userName: msg.userName,
      userAvatar: userProfile.avatar,
      text: msg.text,
    });
  };

  const triggerGiftAnimation = (gift: PeaceGift, senderName: string) => {
    const id = Date.now();
    if (gift.tier === 'monster' || gift.id === 'lion') {
      // Full-screen Lion roaring / Monster gift animation
      setMonsterFullScreen({
        id,
        icon: gift.icon,
        name: gift.name,
        sender: senderName,
        coins: gift.coins,
      });
      window.setTimeout(() => {
        setMonsterFullScreen((cur) => (cur?.id === id ? null : cur));
      }, 3200);
    } else if (gift.tier === 'small' || gift.id === 'rose') {
      // Small Rose flying animation
      setSmallGiftFly({
        id,
        icon: gift.icon,
        name: gift.name,
        sender: senderName,
      });
      window.setTimeout(() => {
        setSmallGiftFly((cur) => (cur?.id === id ? null : cur));
      }, 2200);
    } else {
      // Medium / Big gift celebration banner
      setMediumBigBanner({
        id,
        icon: gift.icon,
        name: gift.name,
        sender: senderName,
        coins: gift.coins,
      });
      window.setTimeout(() => {
        setMediumBigBanner((cur) => (cur?.id === id ? null : cur));
      }, 2600);
    }
  };

  const handleSendLiveGift = async (gift: PeaceGift, note?: string) => {
    if (!activeRoom) return false;
    const currentUserId = userProfile.id || 'guest-user';
    const isHost = activeRoom.hostId === currentUserId;
    const ok = await onDeductCoinsAndAwardBeans(gift.coins, isHost);
    if (!ok) return false;

    const { hostBeans } = calculateGiftSplit(gift.coins);
    triggerGiftAnimation(gift, userProfile.name || 'You');

    const updatedPk = activeRoom.pkBattle?.active
      ? {
          ...activeRoom.pkBattle,
          hostScore: activeRoom.pkBattle.hostScore + gift.coins,
        }
      : activeRoom.pkBattle;

    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === 0 ? { ...s, beansEarned: (s.beansEarned || 0) + hostBeans } : s
    );

    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      const updatedRoom: PeaceLiveRoom = {
        ...activeRoom,
        totalBeans: (activeRoom.totalBeans || 0) + hostBeans,
        seats: updatedSeats,
        pkBattle: updatedPk,
      };
      if (!exists) return [updatedRoom, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? updatedRoom : r));
    });

    const chatGift: PeaceLiveChatMessage = {
      id: `gift-${Date.now()}`,
      userId: currentUserId,
      userName: userProfile.name || 'You',
      userAvatar: userProfile.avatar,
      text: note
        ? `${gift.icon} Sent ${gift.name} — "${note}"`
        : `${gift.icon} Sent ${gift.name} (${gift.coins.toLocaleString()} Coins)`,
      isGift: true,
      giftName: gift.name,
      giftIcon: gift.icon,
      giftCoins: gift.coins,
      createdAtMillis: Date.now(),
    };
    setChatMessages((prev) => [...prev, chatGift]);

    await createOrUpdatePeaceLiveRoom({
      ...activeRoom,
      totalBeans: (activeRoom.totalBeans || 0) + hostBeans,
      seats: updatedSeats,
      pkBattle: updatedPk,
    });
    await sendPeaceLiveChatMessage(activeRoom.id, {
      userId: currentUserId,
      userName: userProfile.name || 'You',
      userAvatar: userProfile.avatar,
      text: chatGift.text,
      isGift: true,
      giftName: gift.name,
      giftIcon: gift.icon,
      giftCoins: gift.coins,
    });
    return true;
  };

  const handleShareLive = async () => {
    if (!activeRoom) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: activeRoom.title,
          text: `Watch ${activeRoom.title} live on Peaceverse24!`,
          url: window.location.href,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
      }
      triggerToast('Live room link copied & ready to share!');
    } catch {}
  };

  if (!activeRoom) {
    return (
      <div className="max-w-3xl mx-auto pb-24 px-4 pt-8 text-center space-y-3">
        <p className="text-sm font-bold text-zinc-700">No live rooms available right now.</p>
        <button
          type="button"
          onClick={() => (isNidVerified ? setShowStartForm(true) : onRequestNidVerification())}
          className="h-11 px-5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer"
        >
          Start 6-Seat Live (18+ NID)
        </button>
      </div>
    );
  }

  const hostSeat = activeRoom.seats[0] || {
    seatIndex: 0,
    role: 'host',
    userId: activeRoom.hostId,
    userName: activeRoom.hostName,
    userAvatar: activeRoom.hostAvatar,
    micOn: true,
    camOn: true,
  };
  const guestSeats = activeRoom.seats.slice(1, 6);
  const pk = activeRoom.pkBattle;
  const pkTotal = pk ? Math.max(1, pk.hostScore + pk.challengerScore) : 1;
  const hostPct = pk ? Math.round((pk.hostScore / pkTotal) * 100) : 50;
  const hostLeading = !pk || pk.hostScore >= pk.challengerScore;

  void followsTick;
  const isFollowingHost =
    localFollowedMap[activeRoom.hostId] ??
    isTargetFollowedLocally(activeRoom.hostId, activeRoom.hostName);

  const handleFollowClick = () => {
    setLocalFollowedMap((prev) => ({
      ...prev,
      [activeRoom.hostId]: !isFollowingHost,
    }));
    onToggleFollowHost?.(activeRoom.hostId, activeRoom.hostName, activeRoom.hostAvatar);
    triggerToast(
      !isFollowingHost
        ? `Following ${activeRoom.hostName}`
        : `Unfollowed ${activeRoom.hostName}`
    );
  };

  return (
    <div className="max-w-4xl mx-auto pb-24 px-3 sm:px-5 pt-3 space-y-3 bg-white text-zinc-950">
      {/* Full-Screen Lion Roaring / Monster Gift Overlay */}
      {monsterFullScreen && (
        <div
          onClick={() => setMonsterFullScreen(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center cursor-pointer"
        >
          <div className="animate-lion-roar flex flex-col items-center gap-3 max-w-sm">
            <div className="w-36 h-36 rounded-full bg-gradient-to-br from-amber-500/30 to-emerald-500/30 border-4 border-amber-400 flex items-center justify-center shadow-2xl">
              <span className="text-8xl leading-none select-none">{monsterFullScreen.icon}</span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                ROAR! MONSTER PEACE GIFT
              </p>
              <h2 className="text-2xl font-extrabold text-white">
                {monsterFullScreen.sender} sent {monsterFullScreen.name}!
              </h2>
              <p className="text-sm font-bold text-[#16A34A] bg-white px-4 py-1 rounded-full inline-block mt-1">
                +{monsterFullScreen.coins.toLocaleString()} Coins · 60% Beans to Host
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top Room Switcher + Go Live (18+ NID) + Host Wallet Bar */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1">
        <div className="flex items-center gap-1.5 shrink-0">
          {allRooms.map((r) => {
            const active = r.id === activeRoom.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setActiveRoomId(r.id);
                  void fetchZegoRoomToken(r.id);
                }}
                className={`h-9 px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${active ? 'text-[#16A34A]' : 'text-red-600'}`} />
                <span>{r.title}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenHostWallet && (
            <button
              type="button"
              onClick={onOpenHostWallet}
              className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-extrabold text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Host Wallet</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isNidVerified) {
                onRequestNidVerification();
              } else {
                setShowStartForm((v) => !v);
              }
            }}
            className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5" />
            <span>{isNidVerified ? '+ Go Live' : '18+ NID Live'}</span>
          </button>
        </div>
      </div>

      {/* Optional Start Live Room Form (18+ NID Verified Hosts) */}
      {showStartForm && isNidVerified && (
        <form
          onSubmit={handleStartLiveRoom}
          className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950">Start 6-Seat Halal Live Room</h3>
            <button
              type="button"
              onClick={() => setShowStartForm(false)}
              className="text-xs font-bold text-zinc-500 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newRoomTitle}
              onChange={(e) => setNewRoomTitle(e.target.value)}
              placeholder="Live title (e.g. Qari Ahmad - Live)"
              className="sm:col-span-2 h-10 px-3.5 rounded-xl bg-white border border-zinc-200 text-xs focus:outline-none focus:border-[#16A34A]"
            />
            <select
              value={newRoomCategory}
              onChange={(e) => setNewRoomCategory(e.target.value)}
              className="h-10 px-3 rounded-xl bg-white border border-zinc-200 text-xs font-bold"
            >
              <option value="Quran & Recitation">Quran &amp; Recitation</option>
              <option value="Lectures">Lectures</option>
              <option value="Nasheed">Nasheed</option>
              <option value="Hadith & Dua">Hadith &amp; Dua</option>
            </select>
          </div>
          <button
            type="submit"
            className="h-10 px-5 rounded-xl bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer"
          >
            Launch Live Room
          </button>
        </form>
      )}

      {actionToast && (
        <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* ======================================================= */}
      {/* LIKEE-STYLE 6-SEAT LIVE STAGE (WHITE + GREEN + BLACK)   */}
      {/* ======================================================= */}
      <div className="bg-white border border-zinc-200 rounded-3xl overflow-hidden shadow-xs">
        {/* PK BATTLE SCORE BAR ON TOP (5 Min Timer + Winner Crown) */}
        {pk?.active && (
          <div className="p-3 sm:p-4 bg-emerald-50/70 border-b border-emerald-200 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
              <span className="text-zinc-950 inline-flex items-center gap-1 truncate">
                {hostLeading && <Crown className="w-4 h-4 text-amber-500 shrink-0" />}
                <span className="truncate">
                  {activeRoom.hostName}: {pk.hostScore.toLocaleString()}
                </span>
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#DC2626] text-white inline-flex items-center gap-1 shrink-0 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimer(pkSecondsLeft)}</span>
              </span>
              <span className="text-zinc-950 inline-flex items-center gap-1 truncate">
                {!hostLeading && <Crown className="w-4 h-4 text-amber-500 shrink-0" />}
                <span className="truncate">
                  {pk.challengerName}: {pk.challengerScore.toLocaleString()}
                </span>
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-zinc-200 overflow-hidden flex">
              <div
                className="h-full bg-[#16A34A] transition-all duration-500"
                style={{ width: `${hostPct}%` }}
              />
            </div>
            <p className="text-[11px] text-center text-zinc-700 font-semibold">
              {pkWinnerBanner ||
                '5-Min Halal PK Battle · Gifts = Score Only · Winner gets Crown · No Loser Money Cut'}
            </p>
          </div>
        )}

        {/* TOP: 1 BIG HOST SEAT (OR 2 HOSTS WHEN PK BATTLE IS ACTIVE) */}
        <div className="relative p-3 sm:p-4 space-y-3.5">
          {/* Small Flying Rose Animation */}
          {smallGiftFly && (
            <div
              key={smallGiftFly.id}
              className="pointer-events-none absolute right-6 bottom-24 z-30 animate-gift-float flex items-center gap-2 bg-white/95 border border-emerald-200 shadow-lg rounded-2xl px-3.5 py-2"
            >
              <span className="text-3xl leading-none">{smallGiftFly.icon}</span>
              <div className="text-left">
                <p className="text-[11px] font-extrabold text-zinc-950">
                  {smallGiftFly.sender}
                </p>
                <p className="text-[10px] font-bold text-[#16A34A]">
                  Sent {smallGiftFly.name}
                </p>
              </div>
            </div>
          )}

          {/* Medium / Big Gift Celebration Banner */}
          {mediumBigBanner && (
            <div
              key={mediumBigBanner.id}
              className="pointer-events-none absolute inset-x-4 top-6 z-30 bg-white/95 border-2 border-[#16A34A] rounded-2xl p-3 flex items-center justify-center gap-3 shadow-xl"
            >
              <span className="text-4xl leading-none">{mediumBigBanner.icon}</span>
              <div>
                <p className="text-xs font-extrabold text-zinc-950">
                  {mediumBigBanner.sender} sent {mediumBigBanner.name}!
                </p>
                <p className="text-[11px] font-bold text-[#16A34A]">
                  +{mediumBigBanner.coins.toLocaleString()} Coins · 60% Beans to Host
                </p>
              </div>
            </div>
          )}

          {/* Big Host Video Stage */}
          {pk?.active ? (
            <div className="grid grid-cols-2 gap-2.5">
              {/* Host 1 */}
              <div className="relative aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 border-[#16A34A]">
                <img
                  src={hostSeat.userAvatar || activeRoom.hostAvatar}
                  alt={activeRoom.hostName}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                {hostLeading && (
                  <span className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>Leading</span>
                  </span>
                )}
                <div className="absolute bottom-2 inset-x-2 text-white">
                  <p className="text-xs font-extrabold truncate">{activeRoom.hostName}</p>
                  <p className="text-[10px] text-emerald-300 font-bold">
                    {pk.hostScore.toLocaleString()} pts
                  </p>
                </div>
              </div>

              {/* Host 2 (Challenger) */}
              <div className="relative aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 border-zinc-300">
                <img
                  src={pk.challengerAvatar || activeRoom.hostAvatar}
                  alt={pk.challengerName}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                {!hostLeading && (
                  <span className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>Leading</span>
                  </span>
                )}
                <div className="absolute bottom-2 inset-x-2 text-white">
                  <p className="text-xs font-extrabold truncate">{pk.challengerName}</p>
                  <p className="text-[10px] text-amber-300 font-bold">
                    {pk.challengerScore.toLocaleString()} pts
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200">
              <img
                src={activeRoom.coverImage || activeRoom.hostAvatar}
                alt={activeRoom.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30" />

              {/* Top Overlay: Live Indicator & 1.2K Viewers */}
              <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#DC2626] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  <span>LIVE</span>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>{formatViewers(activeRoom.viewersCount)} Viewers</span>
                </span>
              </div>

              {/* Bottom Overlay: Qari Ahmad - Live + Follow Button */}
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={activeRoom.hostAvatar}
                    alt={activeRoom.hostName}
                    className="w-11 h-11 rounded-full object-cover border-2 border-[#16A34A] shrink-0"
                  />
                  <div className="min-w-0 text-white">
                    <h2 className="text-sm sm:text-base font-extrabold truncate">
                      {activeRoom.title}
                    </h2>
                    <p className="text-[11px] text-white/85 truncate">
                      {activeRoom.hostName} · {activeRoom.totalBeans.toLocaleString()} Beans · 100% Halal
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleFollowClick}
                  className={`h-10 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                    isFollowingHost
                      ? 'bg-white text-zinc-950'
                      : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  }`}
                >
                  {isFollowingHost ? (
                    <UserCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>{isFollowingHost ? 'Following' : 'Follow'}</span>
                </button>
              </div>
            </div>
          )}

          {/* PK Battle CTA + Quick Room Controls Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleTogglePkBattle}
              className={`h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                pk?.active
                  ? 'bg-zinc-950 text-white'
                  : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>{pk?.active ? 'End PK Battle' : 'Start PK Battle'}</span>
            </button>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setRoomMuted((m) => !m);
                  triggerToast(!roomMuted ? 'Live audio muted' : 'Live audio unmuted');
                }}
                className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  roomMuted
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                {roomMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#16A34A]" />}
                <span>{roomMuted ? 'Unmute' : 'Mute'}</span>
              </button>

              <button
                type="button"
                onClick={handleShareLive}
                className="h-10 px-3 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-bold text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#16A34A]" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenReportBlockRoom(activeRoom)}
                className="h-10 px-3 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-red-50 text-xs font-bold text-zinc-900 hover:text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-4 h-4 text-red-600" />
                <span>Report / Block</span>
              </button>

              {activeRoom.hostId === userProfile.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await endPeaceLiveRoom(activeRoom.id);
                    setActiveRoomId(SHOWCASE_LIVE_ROOMS[0].id);
                  }}
                  className="h-10 px-3 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>End</span>
                </button>
              )}
            </div>
          </div>

          {/* MIDDLE: 5 SMALL GUEST SEATS IN ONE ROW (2 filled, 3 empty "+") */}
          <div className="pt-1 border-t border-zinc-200">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-extrabold text-zinc-900">
                5 Guest Seats · অতিথি আসন (Video বা Audio দিয়ে জয়েন করুন)
              </p>
              <span className="text-[11px] font-semibold text-zinc-500">Tap + to join</span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {guestSeats.map((seat) => {
                const occupied = Boolean(seat.userId);
                const myId = userProfile.id || 'guest-user';
                const isMe = seat.userId === myId;
                return (
                  <button
                    key={seat.seatIndex}
                    type="button"
                    onClick={() => void handleSeatClick(seat.seatIndex)}
                    className="flex flex-col items-center gap-1 text-center cursor-pointer group min-h-[78px]"
                  >
                    <div
                      className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-all ${
                        isMe
                          ? 'ring-2 ring-[#16A34A] bg-emerald-50'
                          : occupied
                          ? 'ring-2 ring-[#16A34A]/60 bg-zinc-100'
                          : 'border-2 border-dashed border-zinc-300 bg-zinc-50 group-hover:border-[#16A34A] group-hover:bg-emerald-50/40'
                      }`}
                    >
                      {occupied ? (
                        <>
                          <img
                            src={seat.userAvatar || activeRoom.hostAvatar}
                            alt={seat.userName}
                            className="w-full h-full rounded-full object-cover"
                          />
                          <span
                            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border border-zinc-200 flex items-center justify-center shadow-2xs"
                            title={seat.camOn ? 'Video Guest' : 'Audio Guest'}
                          >
                            {seat.camOn ? (
                              <Video className="w-3 h-3 text-[#16A34A]" />
                            ) : seat.micOn ? (
                              <Mic className="w-3 h-3 text-[#16A34A]" />
                            ) : (
                              <MicOff className="w-3 h-3 text-red-600" />
                            )}
                          </span>
                        </>
                      ) : (
                        <Plus className="w-5 h-5 text-[#16A34A]" />
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-zinc-900 truncate w-full">
                      {occupied ? seat.userName : `Seat ${seat.seatIndex}`}
                    </span>
                    <span className="text-[9px] font-medium text-zinc-500">
                      {occupied ? (isMe ? 'Tap leave' : seat.camOn ? 'Video' : 'Audio') : 'Join +'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Guest Join Mode Chooser: Video OR Audio Only */}
            {pendingSeatIndex !== null && (
              <div className="mt-3 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-zinc-950">
                    Join Seat {pendingSeatIndex} · কীভাবে জয়েন করবেন?
                  </p>
                  <button
                    type="button"
                    onClick={() => setPendingSeatIndex(null)}
                    className="sm:hidden p-1 text-zinc-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void applySeatJoin(pendingSeatIndex, 'video')}
                    className="flex-1 sm:flex-initial h-9 px-3.5 rounded-xl bg-[#16A34A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Join with Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void applySeatJoin(pendingSeatIndex, 'audio')}
                    className="flex-1 sm:flex-initial h-9 px-3.5 rounded-xl bg-white border border-zinc-300 text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>Audio Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingSeatIndex(null)}
                    className="hidden sm:inline-flex h-9 px-2.5 rounded-xl text-xs font-bold text-zinc-600 hover:bg-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM: LIVE CHAT SCROLLING + HALAL FILTER + GIFT BUTTON */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between text-xs">
          <span className="font-extrabold text-zinc-950 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
            <span>Live Chat · Auto Halal Filter Active</span>
          </span>
          <span className="text-[11px] font-semibold text-zinc-500">
            No Haram · No Gambling
          </span>
        </div>

        <div className="h-44 overflow-y-auto p-3.5 space-y-2 bg-white">
          {chatMessages.map((m) => (
            <div
              key={m.id}
              className={`text-xs px-3 py-1.5 rounded-xl max-w-[92%] ${
                m.isGift
                  ? 'bg-emerald-50 text-zinc-950 font-bold border border-emerald-200'
                  : 'bg-zinc-50 text-zinc-900 border border-zinc-200'
              }`}
            >
              <span className="font-extrabold text-[#16A34A] mr-1.5">{m.userName}:</span>
              <span>{m.text}</span>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {chatWarning && (
          <div className="mx-3 mb-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{chatWarning}</span>
          </div>
        )}

        <form onSubmit={handleSendChat} className="p-2.5 border-t border-zinc-200 flex items-center gap-2 bg-zinc-50">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Write Mashallah, Amin, or Salam..."
            className="flex-1 h-11 px-3.5 rounded-full bg-white border border-zinc-200 text-xs text-zinc-950 focus:outline-none focus:border-[#16A34A]"
          />
          <button
            type="submit"
            className="w-11 h-11 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Send chat message"
          >
            <Send className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowGiftModal(true)}
            className="h-11 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Gift className="w-4 h-4" />
            <span>Gift</span>
          </button>
        </form>
      </div>

      {/* 100% Halal Safety Strip */}
      <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-zinc-700">
          <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span className="font-semibold">
            100% Halal Safety: 18+ NID Live · Auto Bad-Word Filter · PK Gifts Only (No Gambling)
          </span>
        </div>
        <button
          type="button"
          onClick={() => onOpenReportBlockRoom(activeRoom)}
          className="text-xs font-extrabold text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Ban className="w-3.5 h-3.5" />
          <span>Report / Block Host</span>
        </button>
      </div>

      <YtGiftModal
        isOpen={showGiftModal}
        onClose={() => setShowGiftModal(false)}
        recipientName={activeRoom.hostName}
        recipientAvatar={activeRoom.hostAvatar}
        contextLabel={`Peace Live · ${activeRoom.title}`}
        userCoins={userProfile.goldenCoins ?? 0}
        onSendGift={handleSendLiveGift}
        onOpenWallet={onOpenWallet}
      />
    </div>
  );
};
