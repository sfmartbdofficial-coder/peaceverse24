import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionState, Room, Track } from 'livekit-client';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  Flag,
  Gift,
  Heart,
  LogOut,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Swords,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import {
  PeaceLiveChatMessage,
  PeaceLiveRoom,
  PeaceLiveSeat,
  UserProfile,
} from '../../types';
import { PeaceGift, calculateGiftSplit } from '../../data/peaceGifts';
import { SHOWCASE_LIVE_ROOMS } from '../../data/youtubeShowcase';
import {
  auth,
  createOrUpdatePeaceLiveRoom,
  endPeaceLiveRoom,
  isTargetFollowedLocally,
  sendPeaceLiveChatMessage,
  subscribeToPeaceLiveChat,
  subscribeToPeaceLiveRooms,
  togglePeaceLivePkBattle,
  updatePeaceLiveSeat,
} from '../../lib/firebase';
import {
  attachAllRemoteAudioTracks,
  createAndConnectLiveKitRoom,
  findParticipantByIdentity,
  getParticipantCameraTrack,
  getParticipantSpeaking,
  LiveKitDataMessage,
  moderateLiveKitParticipant,
  publishLiveKitData,
  requestLiveKitToken,
  syncLocalMediaTracks,
} from '../../lib/livekit';
import { filterHalalChatText } from '../../utils/halalChatFilter';
import { YtGiftModal } from './YtGiftModal';

interface YtPeaceLiveViewProps {
  userProfile: UserProfile;
  blockedCreatorIds: string[];
  followsTick?: number;
  resetToListTick?: number;
  requestedFormat?: 'solo' | 'group' | null;
  launchModalTick?: number;
  onDeductCoinsAndAwardBeans: (
    coins: number,
    isHostRecipient: boolean
  ) => boolean | Promise<boolean>;
  onOpenWallet: () => void;
  onOpenHostWallet?: () => void;
  onRequestNidVerification?: () => void;
  onOpenReportBlockRoom: (room: PeaceLiveRoom) => void;
  onToggleFollowHost?: (hostId: string, hostName: string, hostAvatar: string) => void;
}

interface FloatingHeart {
  id: number;
  xOffset: number;
  color: string;
}

const LIVE_CATEGORIES = [
  'All',
  'Quran & Recitation',
  'Lectures',
  'Halal Nasheed',
  'Hadith & Dua',
];

const QUICK_HALAL_REPLIES = ['Mashallah', 'SubhanAllah', 'Amin 🤲', 'JazakAllah Khair'];

const HEART_COLORS = ['#FF2D55', '#FB7185', '#16A34A', '#F59E0B', '#EC4899'];

function buildDefaultSixSeats(
  hostId: string,
  hostName: string,
  hostAvatar: string,
  camOn = true
): PeaceLiveSeat[] {
  return [
    {
      seatIndex: 0,
      role: 'host',
      userId: hostId,
      userName: hostName,
      userAvatar: hostAvatar,
      micOn: true,
      camOn,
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
    text: 'Mashallah, voice is so peaceful!',
    createdAtMillis: Date.now() - 25000,
  },
  {
    id: 'demo-chat-2',
    userId: 'viewer-karim',
    userName: 'Karim Hasan',
    text: 'Amin 🤲',
    createdAtMillis: Date.now() - 18000,
  },
  {
    id: 'demo-chat-3',
    userId: 'viewer-tariq',
    userName: 'Tariqul Islam',
    text: 'Assalamu Alaikum everyone from Dhaka',
    createdAtMillis: Date.now() - 9000,
  },
];

const SeatMediaVideo: React.FC<{
  track: Track | null;
  localPreviewStream?: MediaStream | null;
  mirrored?: boolean;
  className?: string;
}> = ({ track, localPreviewStream, mirrored = false, className = '' }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (track) {
      track.attach(el);
      return () => {
        track.detach(el);
      };
    }

    if (localPreviewStream) {
      el.srcObject = localPreviewStream;
      el.play().catch(() => {});
      return () => {
        if (el.srcObject === localPreviewStream) {
          el.srcObject = null;
        }
      };
    }

    el.srcObject = null;
  }, [track, localPreviewStream]);

  if (!track && !localPreviewStream) return null;

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={`${className} ${mirrored ? '-scale-x-100' : ''}`}
    />
  );
};

export const YtPeaceLiveView: React.FC<YtPeaceLiveViewProps> = ({
  userProfile,
  blockedCreatorIds,
  followsTick,
  resetToListTick = 0,
  requestedFormat = null,
  launchModalTick = 0,
  onDeductCoinsAndAwardBeans,
  onOpenWallet,
  onOpenHostWallet,
  onOpenReportBlockRoom,
  onToggleFollowHost,
}) => {
  const [liveRooms, setLiveRooms] = useState<PeaceLiveRoom[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'room'>('list');
  const [listCategory, setListCategory] = useState<string>('All');
  const [activeRoomId, setActiveRoomId] = useState<string>(
    SHOWCASE_LIVE_ROOMS[0]?.id || 'live-room-qari-ahmad'
  );

  // Go Live setup modal (supports both Solo Live and 6-Seat Group Live)
  const [showGoLiveModal, setShowGoLiveModal] = useState(false);
  const [newRoomFormat, setNewRoomFormat] = useState<'solo' | 'group'>('solo');
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('Quran & Recitation');
  const [newRoomMode, setNewRoomMode] = useState<'video' | 'audio'>('video');
  const [launchingRoom, setLaunchingRoom] = useState(false);

  // Live Chat & Likes
  const [chatMessages, setChatMessages] = useState<PeaceLiveChatMessage[]>(DEFAULT_QARI_CHAT);
  const [chatInput, setChatInput] = useState('');
  const [chatWarning, setChatWarning] = useState<string | null>(null);
  const [roomLikesMap, setRoomLikesMap] = useState<Record<string, number>>({
    'live-room-qari-ahmad': 1420,
    'live-room-nasheed-night': 860,
  });
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);

  // Gift Modal & PK Gift Target
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [pkGiftTarget, setPkGiftTarget] = useState<'host' | 'challenger'>('host');

  // Guest Seat Join Modal (Video + Audio or Audio Only)
  const [pendingSeatIndex, setPendingSeatIndex] = useState<number | null>(null);

  // Host Moderation Popover for Seat 1..5
  const [moderatingSeatIndex, setModeratingSeatIndex] = useState<number | null>(null);

  // Room audio & follow states
  const [roomMuted, setRoomMuted] = useState(false);
  const [localFollowedMap, setLocalFollowedMap] = useState<Record<string, boolean>>({});
  const [actionToast, setActionToast] = useState<string | null>(null);

  // PK Battle Setup & State
  const [showPkSetup, setShowPkSetup] = useState(false);
  const [pkChallengerInput, setPkChallengerInput] = useState('');
  const [pkDurationMinutes, setPkDurationMinutes] = useState(5);
  const [pkSecondsLeft, setPkSecondsLeft] = useState(0);
  const [pkWinnerResult, setPkWinnerResult] = useState<{
    winnerName: string;
    winnerAvatar?: string;
    hostScore: number;
    challengerScore: number;
    isTie: boolean;
  } | null>(null);

  // Gift Tiered Animations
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

  // LiveKit Client State
  const lkRoomRef = useRef<Room | null>(null);
  const remoteAudioContainerRef = useRef<HTMLDivElement | null>(null);
  const [lkConnectionState, setLkConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected
  );
  const [lkConfigured, setLkConfigured] = useState<boolean | null>(null);
  const [lkRevision, setLkRevision] = useState(0);
  const [localPreviewStream, setLocalPreviewStream] = useState<MediaStream | null>(null);
  const localPreviewStreamRef = useRef<MediaStream | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const blockedSet = useMemo(() => new Set(blockedCreatorIds), [blockedCreatorIds]);
  const currentUserId = userProfile.id || 'guest-user';

  const triggerToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  const spawnFloatingHeart = useCallback((burst = 1) => {
    const newHearts: FloatingHeart[] = Array.from({ length: burst }).map((_, idx) => ({
      id: Date.now() + Math.floor(Math.random() * 10000) + idx,
      xOffset: Math.floor(Math.random() * 44) - 22,
      color: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)],
    }));
    setFloatingHearts((prev) => [...prev.slice(-18), ...newHearts]);
    window.setTimeout(() => {
      const ids = new Set(newHearts.map((h) => h.id));
      setFloatingHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 1950);
  }, []);

  // Reset to Room List whenever user taps Home -> Live or BottomNav -> Live
  useEffect(() => {
    if (resetToListTick > 0) {
      setViewMode('list');
      setModeratingSeatIndex(null);
      setPendingSeatIndex(null);
    }
  }, [resetToListTick]);

  // Direct launch from + Create modal (Single Live or 6-Seat Group Live)
  useEffect(() => {
    if (launchModalTick > 0 && requestedFormat) {
      setViewMode('list');
      setNewRoomFormat(requestedFormat);
      setShowGoLiveModal(true);
    }
  }, [launchModalTick, requestedFormat]);

  // Subscribe to Firestore Live Rooms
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

  const filteredListRooms = useMemo(() => {
    if (listCategory === 'All') return allRooms;
    const key = listCategory.toLowerCase();
    return allRooms.filter((r) => (r.category || '').toLowerCase().includes(key.split(' ')[0]));
  }, [allRooms, listCategory]);

  const activeRoom = useMemo(
    () => allRooms.find((r) => r.id === activeRoomId) || allRooms[0] || null,
    [allRooms, activeRoomId]
  );

  const mySeat = useMemo(() => {
    if (!activeRoom) return null;
    return activeRoom.seats.find((s) => s.userId === currentUserId) || null;
  }, [activeRoom, currentUserId]);

  const isRoomHost = Boolean(activeRoom && activeRoom.hostId === currentUserId);
  const myRole: 'host' | 'guest' | 'viewer' = isRoomHost
    ? 'host'
    : mySeat
    ? 'guest'
    : 'viewer';

  const stopLocalPreviewStream = useCallback(() => {
    if (localPreviewStreamRef.current) {
      localPreviewStreamRef.current.getTracks().forEach((t) => t.stop());
      localPreviewStreamRef.current = null;
      setLocalPreviewStream(null);
    }
  }, []);

  // Live Chat listener for active room
  useEffect(() => {
    if (viewMode !== 'room' || !activeRoom) {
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
          text: 'Assalamu Alaikum! 100% Halal 6-Seat Peace Live Room.',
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
  }, [viewMode, activeRoom?.id]);

  // Keep chat scrolled to newest messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatMessages.length]);

  const triggerGiftAnimation = useCallback((gift: PeaceGift, senderName: string) => {
    const id = Date.now();
    if (gift.tier === 'monster' || gift.id === 'lion') {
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
  }, []);

  // LiveKit Room Connection Effect (when inside room stage)
  useEffect(() => {
    if (viewMode !== 'room' || !activeRoom?.id) {
      if (lkRoomRef.current) {
        lkRoomRef.current.disconnect().catch(() => {});
        lkRoomRef.current = null;
      }
      setLkConnectionState(ConnectionState.Disconnected);
      stopLocalPreviewStream();
      return;
    }

    let cancelled = false;
    const targetRoomId = activeRoom.id;

    const connectToLiveKit = async () => {
      try {
        const authToken = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
        const tokenResp = await requestLiveKitToken({
          roomId: targetRoomId,
          participantId: currentUserId,
          participantName: userProfile.name || 'Peaceverse Member',
          participantAvatar: userProfile.avatar,
          canPublish: myRole !== 'viewer',
          role: myRole,
          authToken: authToken || undefined,
        });

        if (cancelled) return;

        if (!tokenResp.configured || !tokenResp.token || !tokenResp.url) {
          setLkConfigured(false);
          setLkConnectionState(ConnectionState.Disconnected);
          return;
        }

        setLkConfigured(true);

        const room = await createAndConnectLiveKitRoom({
          url: tokenResp.url,
          token: tokenResp.token,
          onParticipantsChanged: () => {
            if (cancelled) return;
            setLkRevision((r) => r + 1);
            attachAllRemoteAudioTracks(room, roomMuted, remoteAudioContainerRef.current);
          },
          onConnectionChanged: (state) => {
            if (!cancelled) setLkConnectionState(state);
          },
          onDataMessage: (msg: LiveKitDataMessage) => {
            if (cancelled) return;
            if (msg.type === 'like') {
              setRoomLikesMap((prev) => ({
                ...prev,
                [targetRoomId]: (prev[targetRoomId] || 0) + (msg.count || 1),
              }));
              spawnFloatingHeart(1);
            } else if (msg.type === 'host-mute' && msg.targetUserId === currentUserId) {
              void syncLocalMediaTracks(lkRoomRef.current, {
                micOn: !msg.muted,
                camOn: Boolean(mySeat?.camOn),
              });
              triggerToast(
                msg.muted
                  ? 'Host muted your microphone.'
                  : 'Host unmuted your microphone.'
              );
            } else if (msg.type === 'host-remove' && msg.targetUserId === currentUserId) {
              void syncLocalMediaTracks(lkRoomRef.current, { micOn: false, camOn: false });
              stopLocalPreviewStream();
              triggerToast('Host removed you from the seat.');
            } else if (msg.type === 'gift') {
              triggerGiftAnimation(
                {
                  id: msg.giftId,
                  name: msg.giftName,
                  icon: msg.giftIcon,
                  coins: msg.coins,
                  tier:
                    msg.coins >= 5000
                      ? 'monster'
                      : msg.coins >= 500
                      ? 'big'
                      : msg.coins >= 50
                      ? 'medium'
                      : 'small',
                } as PeaceGift,
                msg.senderName
              );
            }
          },
        });

        if (cancelled) {
          room.disconnect().catch(() => {});
          return;
        }

        lkRoomRef.current = room;
        attachAllRemoteAudioTracks(room, roomMuted, remoteAudioContainerRef.current);
      } catch {
        if (!cancelled) {
          setLkConnectionState(ConnectionState.Disconnected);
        }
      }
    };

    void connectToLiveKit();

    return () => {
      cancelled = true;
      if (lkRoomRef.current) {
        lkRoomRef.current.disconnect().catch(() => {});
        lkRoomRef.current = null;
      }
      setLkConnectionState(ConnectionState.Disconnected);
    };
  }, [viewMode, activeRoom?.id, currentUserId, myRole]);

  // Sync room mute flag to remote audio elements
  useEffect(() => {
    attachAllRemoteAudioTracks(
      lkRoomRef.current,
      roomMuted,
      remoteAudioContainerRef.current
    );
  }, [roomMuted, lkRevision]);

  // Sync local mic & camera when seated (LiveKit if connected, or local MediaStream preview fallback)
  useEffect(() => {
    if (viewMode !== 'room' || !mySeat) {
      if (lkRoomRef.current && lkConnectionState === ConnectionState.Connected) {
        void syncLocalMediaTracks(lkRoomRef.current, { micOn: false, camOn: false });
      }
      stopLocalPreviewStream();
      return;
    }

    if (lkRoomRef.current && lkConnectionState === ConnectionState.Connected) {
      stopLocalPreviewStream();
      void syncLocalMediaTracks(lkRoomRef.current, {
        micOn: Boolean(mySeat.micOn),
        camOn: Boolean(mySeat.camOn),
      });
      return;
    }

    // Local preview fallback when LiveKit env keys aren't set yet (for testing cam/mic locally)
    let active = true;
    if (mySeat.camOn) {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: Boolean(mySeat.micOn) })
          .then((stream) => {
            if (!active) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            stopLocalPreviewStream();
            localPreviewStreamRef.current = stream;
            setLocalPreviewStream(stream);
          })
          .catch(() => {
            // Permission denied or unavailable camera; avatar fallback stays clean
          });
      }
    } else {
      stopLocalPreviewStream();
    }

    return () => {
      active = false;
    };
  }, [viewMode, mySeat?.seatIndex, mySeat?.micOn, mySeat?.camOn, lkConnectionState, stopLocalPreviewStream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLocalPreviewStream();
      if (lkRoomRef.current) {
        lkRoomRef.current.disconnect().catch(() => {});
      }
    };
  }, [stopLocalPreviewStream]);

  // PK Battle countdown ticker + auto Winner screen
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
      if (rem === 0 && activeRoom.pkBattle?.active && !pkWinnerResult) {
        const hs = activeRoom.pkBattle.hostScore;
        const cs = activeRoom.pkBattle.challengerScore;
        const isTie = hs === cs;
        const hostWon = hs >= cs;
        setPkWinnerResult({
          winnerName: hostWon ? activeRoom.hostName : activeRoom.pkBattle.challengerName,
          winnerAvatar: hostWon
            ? activeRoom.hostAvatar
            : activeRoom.pkBattle.challengerAvatar || activeRoom.hostAvatar,
          hostScore: hs,
          challengerScore: cs,
          isTie,
        });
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
    activeRoom?.hostAvatar,
    pkWinnerResult,
  ]);

  const handleOpenRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    setViewMode('room');
    setModeratingSeatIndex(null);
    setPendingSeatIndex(null);
    setPkWinnerResult(null);
  };

  const openGoLiveSetup = (format: 'solo' | 'group') => {
    setNewRoomFormat(format);
    setShowGoLiveModal(true);
  };

  const handleStartLiveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaunchingRoom(true);
    try {
      const roomId = `live-${currentUserId}-${Date.now()}`;
      const fullSixSeats = buildDefaultSixSeats(
        currentUserId,
        userProfile.name || 'Peaceverse Creator',
        userProfile.avatar || '/icon-192.png',
        newRoomMode === 'video'
      );
      const room: PeaceLiveRoom = {
        id: roomId,
        title:
          newRoomTitle.trim() ||
          `${userProfile.name || 'Peaceverse'} - ${
            newRoomFormat === 'solo' ? 'Solo Live' : '6-Seat Live'
          }`,
        category: newRoomCategory,
        hostId: currentUserId,
        hostName: userProfile.name || 'Peaceverse Creator',
        hostAvatar: userProfile.avatar || '/icon-192.png',
        coverImage: userProfile.avatar || '/icon-192.png',
        isLive: true,
        status: 'live',
        roomFormat: newRoomFormat,
        viewersCount: 1,
        totalBeans: 0,
        seats: newRoomFormat === 'solo' ? [fullSixSeats[0]] : fullSixSeats,
        createdAtMillis: Date.now(),
        startedAtMillis: Date.now(),
      };
      setLiveRooms((prev) => [room, ...prev]);
      setActiveRoomId(room.id);
      setViewMode('room');
      setShowGoLiveModal(false);
      setNewRoomTitle('');
      setPkWinnerResult(null);
      await createOrUpdatePeaceLiveRoom(room);
      triggerToast(
        newRoomFormat === 'solo'
          ? 'আপনার একক লাইভ (Solo Live) শুরু হয়েছে!'
          : 'আপনার ৬-সিট গ্রুপ লাইভ রুম শুরু হয়েছে!'
      );
    } finally {
      setLaunchingRoom(false);
    }
  };

  const handleConvertSoloToGroup = async () => {
    if (!activeRoom || !isRoomHost) return;
    const baseSeats = buildDefaultSixSeats(
      activeRoom.hostId,
      activeRoom.hostName,
      activeRoom.hostAvatar,
      Boolean(activeRoom.seats[0]?.camOn ?? true)
    );
    const mergedSeats: PeaceLiveSeat[] = [
      activeRoom.seats[0] || baseSeats[0],
      ...baseSeats.slice(1, 6),
    ];
    const updatedRoom: PeaceLiveRoom = {
      ...activeRoom,
      roomFormat: 'group',
      seats: mergedSeats,
    };
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [updatedRoom, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? updatedRoom : r));
    });
    triggerToast('৬ জন গেস্ট সিট চালু হয়েছে — সবাই জয়েন করতে পারবে!');
    await createOrUpdatePeaceLiveRoom(updatedRoom);
  };

  const applySeatJoin = async (seatIndex: number, mode: 'video' | 'audio') => {
    if (!activeRoom) return;
    const updatedSeats = activeRoom.seats.map((s) => {
      if (s.seatIndex === seatIndex) {
        return {
          ...s,
          userId: currentUserId,
          userName: userProfile.name || 'You',
          userAvatar: userProfile.avatar || '/icon-192.png',
          micOn: true,
          camOn: mode === 'video',
        };
      }
      if (s.userId === currentUserId && s.role === 'guest') {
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
        ? `Joined Seat ${seatIndex + 1} with Video + Audio`
        : `Joined Seat ${seatIndex + 1} with Audio`
    );
    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
  };

  const handleLeaveSeat = async (seatIndex: number) => {
    if (!activeRoom || seatIndex === 0) return;
    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seatIndex
        ? {
            seatIndex: s.seatIndex,
            role: 'guest' as const,
            micOn: false,
            camOn: false,
            beansEarned: 0,
          }
        : s
    );
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });
    stopLocalPreviewStream();
    if (lkRoomRef.current && lkConnectionState === ConnectionState.Connected) {
      void syncLocalMediaTracks(lkRoomRef.current, { micOn: false, camOn: false });
    }
    triggerToast(`Left Seat ${seatIndex + 1}`);
    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
  };

  const handleToggleMyMic = async (seatIndex: number) => {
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

  const handleToggleMyCam = async (seatIndex: number) => {
    if (!activeRoom) return;
    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seatIndex ? { ...s, camOn: !s.camOn } : s
    );
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });
    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
  };

  // Host Moderation: Mute / Unmute Guest
  const handleHostMuteSeat = async (seat: PeaceLiveSeat) => {
    if (!activeRoom || !isRoomHost || !seat.userId || seat.seatIndex === 0) return;
    const nextMuted = Boolean(seat.micOn); // if micOn was true, mute it!
    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seat.seatIndex ? { ...s, micOn: !nextMuted } : s
    );
    setModeratingSeatIndex(null);
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });

    triggerToast(
      nextMuted
        ? `Muted ${seat.userName || 'Guest'}`
        : `Unmuted ${seat.userName || 'Guest'}`
    );

    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
    await publishLiveKitData(lkRoomRef.current, {
      type: 'host-mute',
      targetUserId: seat.userId,
      muted: nextMuted,
    });
    const authToken = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
    void moderateLiveKitParticipant({
      roomId: activeRoom.id,
      targetIdentity: seat.userId,
      action: 'mute',
      muted: nextMuted,
      authToken: authToken || undefined,
    });
  };

  // Host Moderation: Remove Guest from Seat & LiveKit Room
  const handleHostRemoveSeat = async (seat: PeaceLiveSeat) => {
    if (!activeRoom || !isRoomHost || !seat.userId || seat.seatIndex === 0) return;
    const targetId = seat.userId;
    const targetName = seat.userName || 'Guest';

    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seat.seatIndex
        ? {
            seatIndex: s.seatIndex,
            role: 'guest' as const,
            micOn: false,
            camOn: false,
            beansEarned: 0,
          }
        : s
    );
    setModeratingSeatIndex(null);
    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, seats: updatedSeats }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, seats: updatedSeats } : r));
    });

    triggerToast(`Removed ${targetName} from Seat ${seat.seatIndex + 1}`);

    await updatePeaceLiveSeat(activeRoom.id, updatedSeats);
    await publishLiveKitData(lkRoomRef.current, {
      type: 'host-remove',
      targetUserId: targetId,
    });
    const authToken = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
    void moderateLiveKitParticipant({
      roomId: activeRoom.id,
      targetIdentity: targetId,
      action: 'remove',
      authToken: authToken || undefined,
    });
  };

  const handleSeatTileClick = (seat: PeaceLiveSeat) => {
    if (seat.seatIndex === 0) return;
    if (!seat.userId) {
      setPendingSeatIndex(seat.seatIndex);
      setModeratingSeatIndex(null);
      return;
    }
    if (isRoomHost) {
      setModeratingSeatIndex((cur) => (cur === seat.seatIndex ? null : seat.seatIndex));
    } else if (seat.userId === currentUserId) {
      void handleLeaveSeat(seat.seatIndex);
    }
  };

  const handleStartOrEndPk = async (customChallenger?: string, customMinutes?: number) => {
    if (!activeRoom) return;
    const isCurrentlyActive = Boolean(activeRoom.pkBattle?.active);

    if (isCurrentlyActive && activeRoom.pkBattle) {
      const hs = activeRoom.pkBattle.hostScore;
      const cs = activeRoom.pkBattle.challengerScore;
      const hostWon = hs >= cs;
      setPkWinnerResult({
        winnerName: hostWon ? activeRoom.hostName : activeRoom.pkBattle.challengerName,
        winnerAvatar: hostWon
          ? activeRoom.hostAvatar
          : activeRoom.pkBattle.challengerAvatar || activeRoom.hostAvatar,
        hostScore: hs,
        challengerScore: cs,
        isTie: hs === cs,
      });
      const endedPk = { ...activeRoom.pkBattle, active: false };
      setLiveRooms((prev) => {
        const exists = prev.some((r) => r.id === activeRoom.id);
        if (!exists) return [{ ...activeRoom, pkBattle: endedPk }, ...prev];
        return prev.map((r) => (r.id === activeRoom.id ? { ...r, pkBattle: endedPk } : r));
      });
      await togglePeaceLivePkBattle(activeRoom.id, endedPk);
      return;
    }

    setPkWinnerResult(null);
    setShowPkSetup(false);
    const seatedGuest = activeRoom.seats.find((s) => s.seatIndex > 0 && s.userName);
    const challengerName =
      customChallenger?.trim() ||
      seatedGuest?.userName ||
      activeRoom.pkBattle?.challengerName ||
      'Ustad Tariq';
    const challengerAvatar =
      seatedGuest?.userAvatar || activeRoom.pkBattle?.challengerAvatar || activeRoom.hostAvatar;
    const mins = Math.max(1, Math.min(15, customMinutes || pkDurationMinutes || 5));

    const nextPk = {
      active: true,
      startedAtMillis: Date.now(),
      endsAtMillis: Date.now() + mins * 60 * 1000,
      hostScore: 0,
      challengerScore: 0,
      challengerName,
      challengerAvatar,
    };

    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [{ ...activeRoom, pkBattle: nextPk }, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? { ...r, pkBattle: nextPk } : r));
    });
    triggerToast(`PK Battle started: ${activeRoom.hostName} VS ${challengerName}!`);
    await togglePeaceLivePkBattle(activeRoom.id, nextPk);
  };

  const handleSendLike = () => {
    if (!activeRoom) return;
    setRoomLikesMap((prev) => ({
      ...prev,
      [activeRoom.id]: (prev[activeRoom.id] || 0) + 1,
    }));
    spawnFloatingHeart(2);
    void publishLiveKitData(lkRoomRef.current, {
      type: 'like',
      senderId: currentUserId,
      senderName: userProfile.name || 'Viewer',
      count: 1,
    });
  };

  const sendChatMessageText = async (rawText: string) => {
    if (!activeRoom || !rawText.trim()) return;
    const filterCheck = filterHalalChatText(rawText);
    if (!filterCheck.allowed) {
      setChatWarning('100% Halal Chat: খারাপ শব্দ বা জুয়া সংক্রান্ত কথা অনুমোদিত নয়।');
      window.setTimeout(() => setChatWarning(null), 3500);
      return;
    }

    const msg: PeaceLiveChatMessage = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendChatMessageText(chatInput);
  };

  const handleSendLiveGift = async (gift: PeaceGift, note?: string) => {
    if (!activeRoom) return false;
    const ok = await onDeductCoinsAndAwardBeans(gift.coins, isRoomHost);
    if (!ok) return false;

    const { hostBeans } = calculateGiftSplit(gift.coins);
    triggerGiftAnimation(gift, userProfile.name || 'You');

    const updatedPk = activeRoom.pkBattle?.active
      ? {
          ...activeRoom.pkBattle,
          hostScore:
            pkGiftTarget === 'host'
              ? activeRoom.pkBattle.hostScore + gift.coins
              : activeRoom.pkBattle.hostScore,
          challengerScore:
            pkGiftTarget === 'challenger'
              ? activeRoom.pkBattle.challengerScore + gift.coins
              : activeRoom.pkBattle.challengerScore,
        }
      : activeRoom.pkBattle;

    const updatedSeats = activeRoom.seats.map((s) =>
      s.seatIndex === 0 ? { ...s, beansEarned: (s.beansEarned || 0) + hostBeans } : s
    );

    const updatedRoom: PeaceLiveRoom = {
      ...activeRoom,
      totalBeans: (activeRoom.totalBeans || 0) + hostBeans,
      seats: updatedSeats,
      pkBattle: updatedPk,
    };

    setLiveRooms((prev) => {
      const exists = prev.some((r) => r.id === activeRoom.id);
      if (!exists) return [updatedRoom, ...prev];
      return prev.map((r) => (r.id === activeRoom.id ? updatedRoom : r));
    });

    const targetSuffix = activeRoom.pkBattle?.active
      ? ` for ${pkGiftTarget === 'host' ? activeRoom.hostName : activeRoom.pkBattle.challengerName}`
      : '';

    const chatGift: PeaceLiveChatMessage = {
      id: `gift-${Date.now()}`,
      userId: currentUserId,
      userName: userProfile.name || 'You',
      userAvatar: userProfile.avatar,
      text: note
        ? `${gift.icon} Sent ${gift.name}${targetSuffix} — "${note}"`
        : `${gift.icon} Sent ${gift.name}${targetSuffix} (${gift.coins.toLocaleString()} Coins)`,
      isGift: true,
      giftName: gift.name,
      giftIcon: gift.icon,
      giftCoins: gift.coins,
      createdAtMillis: Date.now(),
    };
    setChatMessages((prev) => [...prev, chatGift]);

    void publishLiveKitData(lkRoomRef.current, {
      type: 'gift',
      senderName: userProfile.name || 'Viewer',
      giftId: gift.id,
      giftName: gift.name,
      giftIcon: gift.icon,
      coins: gift.coins,
    });

    await createOrUpdatePeaceLiveRoom(updatedRoom);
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
      triggerToast('Live room link copied!');
    } catch {}
  };

  const renderGoLiveModal = () => {
    if (!showGoLiveModal) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
        <form
          onSubmit={handleStartLiveRoom}
          className="w-full sm:max-w-md bg-[#0D1117] text-white border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#DC2626] to-[#16A34A] flex items-center justify-center">
                <Radio className="w-5 h-5 text-white" />
              </span>
              <div>
                <h2 className="text-base font-extrabold">সহজে লাইভ শুরু করুন (Go Live)</h2>
                <p className="text-[11px] text-zinc-400">
                  ১-ট্যাপে লাইভ · চ্যাট ও কয়েন গিফট সহ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGoLiveModal(false)}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label="Close Go Live modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Super Easy Mode Picker: Solo Live vs 6-Seat Group Live */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setNewRoomFormat('solo')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                newRoomFormat === 'solo'
                  ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400'
                  : 'bg-white/5 border-white/15 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Video className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-extrabold text-white">একক লাইভ</span>
              </div>
              <p className="text-[10px] text-zinc-300 leading-snug">
                Solo Live · একা লাইভ, চ্যাট ও কয়েন গিফট
              </p>
            </button>

            <button
              type="button"
              onClick={() => setNewRoomFormat('group')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                newRoomFormat === 'group'
                  ? 'bg-rose-500/20 border-rose-400 ring-1 ring-rose-400'
                  : 'bg-white/5 border-white/15 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Users className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="text-xs font-extrabold text-white">৬ জন গ্রুপ লাইভ</span>
              </div>
              <p className="text-[10px] text-zinc-300 leading-snug">
                ৬ জন একসাথে ভিডিও + অডিও, গিফট ও PK
              </p>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                Live Title (ইচ্ছা হলে লিখুন)
              </label>
              <input
                type="text"
                value={newRoomTitle}
                onChange={(e) => setNewRoomTitle(e.target.value)}
                placeholder={`${userProfile.name || 'Your'} - Live Quran & Talk`}
                className="w-full h-11 px-3.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Category
                </label>
                <select
                  value={newRoomCategory}
                  onChange={(e) => setNewRoomCategory(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-zinc-900 border border-white/15 text-xs font-bold text-white"
                >
                  <option value="Quran & Recitation">Quran &amp; Recitation</option>
                  <option value="Lectures">Lectures</option>
                  <option value="Halal Nasheed">Halal Nasheed</option>
                  <option value="Hadith & Dua">Hadith &amp; Dua</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Camera / Mic
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-white/10 p-1 rounded-xl h-11">
                  <button
                    type="button"
                    onClick={() => setNewRoomMode('video')}
                    className={`rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                      newRoomMode === 'video'
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRoomMode('audio')}
                    className={`rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                      newRoomMode === 'audio'
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Audio
                  </button>
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={launchingRoom}
            className="w-full h-12 rounded-xl bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#16A34A] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Radio className="w-4 h-4" />
            <span>
              {launchingRoom
                ? 'Starting Live...'
                : newRoomFormat === 'solo'
                ? 'একক লাইভ শুরু করুন (Start Solo)'
                : '৬-সিট গ্রুপ লাইভ শুরু করুন'}
            </span>
          </button>
        </form>
      </div>
    );
  };

  // =========================================================================
  // VIEW 1: LIKEE / TIKTOK LIVE ROOM LIST (EASY SOLO + 6-SEAT GROUP LIVE)
  // =========================================================================
  if (viewMode === 'list' || !activeRoom) {
    return (
      <div className="max-w-6xl mx-auto pb-28 px-3 sm:px-5 pt-4 space-y-4">
        {/* Top Live Discovery Header */}
        <div className="rounded-3xl bg-gradient-to-br from-[#070B12] via-[#0B1713] to-[#111827] text-white p-4 sm:p-6 border border-white/10 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#DC2626] text-white text-[11px] font-extrabold tracking-wide">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  <span>PEACE LIVE</span>
                </span>
                <span className="text-xs font-semibold text-emerald-400">
                  {allRooms.length} Active · Solo &amp; 6-Seat Rooms
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Peaceverse24 Live Rooms
              </h1>
              <p className="text-xs sm:text-sm text-zinc-300">
                এককভাবে লাইভ করুন অথবা ৫–৬ জন মিলে গ্রুপ লাইভে আসুন — লাইক, চ্যাট ও কয়েন গিফট সহ!
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => openGoLiveSetup('solo')}
                className="h-11 px-4 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#E11D48] hover:brightness-110 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-red-600/25 cursor-pointer whitespace-nowrap active:scale-95 transition-transform"
              >
                <Video className="w-4 h-4" />
                <span>একক লাইভ (Solo)</span>
              </button>

              <button
                type="button"
                onClick={() => openGoLiveSetup('group')}
                className="h-11 px-4 rounded-xl bg-gradient-to-r from-[#16A34A] to-emerald-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer whitespace-nowrap active:scale-95 transition-transform"
              >
                <Users className="w-4 h-4" />
                <span>৬ জন গ্রুপ লাইভ</span>
              </button>

              {onOpenHostWallet && (
                <button
                  type="button"
                  onClick={onOpenHostWallet}
                  className="h-11 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span>Coins &amp; Wallet</span>
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="mt-4 pt-3 border-t border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {LIVE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setListCategory(cat)}
                className={`h-9 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  listCategory === cat
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Live Rooms Grid */}
        {filteredListRooms.length === 0 ? (
          <div className="rounded-3xl bg-zinc-950 text-white p-10 text-center space-y-3 border border-zinc-800">
            <Radio className="w-9 h-9 text-red-500 mx-auto" />
            <h3 className="text-base font-extrabold">No Live Rooms in {listCategory}</h3>
            <p className="text-xs text-zinc-400">
              একক লাইভ বা ৬-সিট গ্রুপ লাইভ এক ক্লিকেই শুরু করুন।
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openGoLiveSetup('solo')}
                className="h-11 px-5 rounded-xl bg-[#DC2626] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Start Solo Live</span>
              </button>
              <button
                type="button"
                onClick={() => openGoLiveSetup('group')}
                className="h-11 px-5 rounded-xl bg-[#16A34A] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Start 6-Seat Live</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredListRooms.map((room) => {
              const occupiedCount = room.seats.filter((s) => Boolean(s.userId)).length;
              const isSoloRoom = room.roomFormat === 'solo';
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleOpenRoom(room.id)}
                  className="group relative rounded-2xl overflow-hidden bg-zinc-950 text-left border border-zinc-800 shadow-md hover:border-emerald-500/70 transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-900">
                    <img
                      src={room.coverImage || room.hostAvatar || '/icon-192.png'}
                      alt={room.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />

                    {/* Top Left Live + PK Tags */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#DC2626] text-white text-[10px] font-extrabold inline-flex items-center gap-1">
                        <Radio className="w-3 h-3 animate-pulse" />
                        <span>LIVE</span>
                      </span>
                      {room.pkBattle?.active && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                          <Swords className="w-3 h-3" />
                          <span>PK</span>
                        </span>
                      )}
                    </div>

                    {/* Top Right Viewers & Solo / 6-Seat indicator */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold inline-flex items-center gap-1 tabular-nums">
                        <Users className="w-3 h-3 text-emerald-400" />
                        <span>{formatViewers(room.viewersCount)}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/75 text-emerald-300 text-[10px] font-bold tabular-nums">
                        {isSoloRoom ? 'Solo Live' : `${occupiedCount}/6 Seats`}
                      </span>
                    </div>

                    {/* Bottom Host + Title */}
                    <div className="absolute bottom-3 inset-x-3 flex items-end justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={room.hostAvatar || '/icon-192.png'}
                          alt={room.hostName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border-2 border-emerald-400 shrink-0"
                        />
                        <div className="min-w-0 text-white">
                          <p className="text-sm font-extrabold truncate">{room.title}</p>
                          <p className="text-[11px] text-zinc-300 truncate">
                            {room.hostName} · {room.category}
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-[11px] font-extrabold shrink-0">
                        Join
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {renderGoLiveModal()}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: LIKEE / TIKTOK LIVE STAGE (6-SEAT VIDEO+AUDIO + PK + CHAT + GIFTS)
  // =========================================================================
  void lkRevision;
  const hostSeat = activeRoom.seats[0] || {
    seatIndex: 0,
    role: 'host' as const,
    userId: activeRoom.hostId,
    userName: activeRoom.hostName,
    userAvatar: activeRoom.hostAvatar,
    micOn: true,
    camOn: true,
  };
  const allSixSeats = Array.from({ length: 6 }).map(
    (_, idx) =>
      activeRoom.seats[idx] || {
        seatIndex: idx,
        role: (idx === 0 ? 'host' : 'guest') as 'host' | 'guest',
        micOn: false,
        camOn: false,
        beansEarned: 0,
      }
  );
  const guestSeats = allSixSeats.slice(1, 6);
  const pk = activeRoom.pkBattle;
  const pkTotal = pk ? Math.max(1, pk.hostScore + pk.challengerScore) : 1;
  const hostPct = pk ? Math.round((pk.hostScore / pkTotal) * 100) : 50;
  const hostLeading = !pk || pk.hostScore >= pk.challengerScore;
  const currentLikes = roomLikesMap[activeRoom.id] ?? 1200;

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

  const renderSeatVideoOrAvatar = (seat: PeaceLiveSeat) => {
    const lkParticipant = findParticipantByIdentity(lkRoomRef.current, seat.userId);
    const camTrack = getParticipantCameraTrack(lkParticipant);
    const isMe = Boolean(seat.userId && seat.userId === currentUserId);
    const showPreview = isMe && !camTrack && seat.camOn ? localPreviewStream : null;
    const isSpeaking = getParticipantSpeaking(lkParticipant) || (seat.micOn && isMe);

    return { camTrack, showPreview, isMe, isSpeaking };
  };

  const hostMedia = renderSeatVideoOrAvatar(hostSeat);

  return (
    <div className="max-w-5xl mx-auto pb-28 px-2 sm:px-4 pt-2 space-y-3">
      {/* Hidden Remote Audio Element Sink for LiveKit */}
      <div ref={remoteAudioContainerRef} className="hidden" aria-hidden="true" />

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
                MONSTER PEACE GIFT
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

      {/* PK Winner Celebration Modal Overlay */}
      {pkWinnerResult && (
        <div
          onClick={() => setPkWinnerResult(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-gradient-to-b from-[#1A1307] via-[#0B1218] to-[#070B12] border-2 border-amber-400 rounded-3xl p-6 text-center text-white space-y-4 shadow-2xl"
          >
            <div className="w-16 h-16 rounded-full bg-amber-400/20 border-2 border-amber-400 mx-auto flex items-center justify-center">
              <Crown className="w-9 h-9 text-amber-400" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                {pkWinnerResult.isTie ? 'PK Battle Draw' : 'PK Battle Winner'}
              </p>
              <h3 className="text-2xl font-extrabold">
                {pkWinnerResult.isTie ? 'Honorable Tie!' : pkWinnerResult.winnerName}
              </h3>
            </div>
            <img
              src={pkWinnerResult.winnerAvatar || '/icon-192.png'}
              alt={pkWinnerResult.winnerName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full object-cover border-3 border-amber-400 mx-auto"
            />
            <div className="grid grid-cols-2 gap-2 bg-white/10 rounded-2xl p-3 text-xs font-bold tabular-nums">
              <div>
                <p className="text-zinc-400">Host 1</p>
                <p className="text-emerald-400 text-base font-extrabold">
                  {pkWinnerResult.hostScore.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Challenger</p>
                <p className="text-rose-400 text-base font-extrabold">
                  {pkWinnerResult.challengerScore.toLocaleString()}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPkWinnerResult(null)}
              className="w-full h-11 rounded-xl bg-amber-400 text-zinc-950 text-xs font-extrabold cursor-pointer"
            >
              Continue Live
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation & Room Controls Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="h-10 px-3 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Live Rooms</span>
          </button>

          <span
            className={`h-10 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 ${
              lkConnectionState === ConnectionState.Connected
                ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                : 'bg-zinc-100 text-zinc-700 border border-zinc-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>
              {lkConnectionState === ConnectionState.Connected
                ? 'LiveKit Connected'
                : lkConfigured === false
                ? 'LiveKit Env Ready'
                : 'Stage Sync'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenHostWallet && (
            <button
              type="button"
              onClick={onOpenHostWallet}
              className="h-10 px-3 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-extrabold text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-[#16A34A]" />
              <span className="hidden sm:inline">Wallet</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openGoLiveSetup(activeRoom.roomFormat === 'solo' ? 'solo' : 'group')}
            className="h-10 px-3.5 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#16A34A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Video className="w-4 h-4" />
            <span>Go Live</span>
          </button>
        </div>
      </div>

      {actionToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16A34A] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LIKEE / TIKTOK DARK IMMERSIVE LIVE STAGE + 6-SEAT + PK + BOTTOM CHAT  */}
      {/* ===================================================================== */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#090D16] via-[#0B1218] to-[#05080E] text-white border border-white/10 shadow-2xl">
        {/* TOP OVERLAY BAR: Host Profile, Follow, Viewers, Controls */}
        <div className="px-3 sm:px-4 py-3 border-b border-white/10 bg-black/35 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={activeRoom.hostAvatar || '/icon-192.png'}
              alt={activeRoom.hostName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border-2 border-emerald-400 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-extrabold truncate max-w-[160px] sm:max-w-[260px]">
                  {activeRoom.title}
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2626] text-[9px] font-extrabold shrink-0">
                  LIVE
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 truncate tabular-nums">
                {activeRoom.hostName} · {activeRoom.totalBeans.toLocaleString()} Beans
              </p>
            </div>

            <button
              type="button"
              onClick={handleFollowClick}
              className={`h-9 px-3 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                isFollowingHost
                  ? 'bg-white text-zinc-950'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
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

          <div className="flex items-center gap-1.5">
            <span className="h-9 px-2.5 rounded-xl bg-white/10 text-xs font-extrabold inline-flex items-center gap-1 tabular-nums">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>{formatViewers(activeRoom.viewersCount)}</span>
            </span>

            <button
              type="button"
              onClick={() => {
                setRoomMuted((m) => !m);
                triggerToast(!roomMuted ? 'Room audio muted' : 'Room audio unmuted');
              }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${
                roomMuted ? 'bg-red-500/25 text-red-300' : 'bg-white/10 text-white hover:bg-white/15'
              }`}
              aria-label={roomMuted ? 'Unmute room audio' : 'Mute room audio'}
            >
              {roomMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleShareLive}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              aria-label="Share live room"
            >
              <Share2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onOpenReportBlockRoom(activeRoom)}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-red-500/25 text-zinc-200 hover:text-red-300 flex items-center justify-center cursor-pointer"
              aria-label="Report or block host"
            >
              <Flag className="w-4 h-4" />
            </button>

            {isRoomHost && (
              <button
                type="button"
                onClick={async () => {
                  await endPeaceLiveRoom(activeRoom.id);
                  setViewMode('list');
                  triggerToast('Live Room ended');
                }}
                className="h-10 px-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>End</span>
              </button>
            )}
          </div>
        </div>

        {/* PK BATTLE SCORE BAR + TIMER (WHEN PK IS ACTIVE) */}
        {pk?.active && (
          <div className="px-3 sm:px-4 py-2.5 bg-gradient-to-r from-emerald-950/80 via-zinc-900 to-rose-950/80 border-b border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1.5 text-emerald-300 truncate">
                {hostLeading && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                <span className="truncate">
                  {activeRoom.hostName}: {pk.hostScore.toLocaleString()}
                </span>
              </span>

              <span className="px-3 py-1 rounded-lg bg-[#DC2626] text-white inline-flex items-center gap-1 shrink-0 tabular-nums shadow">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimer(pkSecondsLeft)}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-rose-300 truncate">
                {!hostLeading && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                <span className="truncate">
                  {pk.challengerName}: {pk.challengerScore.toLocaleString()}
                </span>
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-rose-600/80 overflow-hidden flex shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
                style={{ width: `${hostPct}%` }}
              />
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px]">
              <span className="text-zinc-300 font-semibold">Support in PK:</span>
              <button
                type="button"
                onClick={() => setPkGiftTarget('host')}
                className={`px-2.5 py-0.5 rounded-md font-bold cursor-pointer ${
                  pkGiftTarget === 'host'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-white/10 text-zinc-300'
                }`}
              >
                {activeRoom.hostName}
              </button>
              <button
                type="button"
                onClick={() => setPkGiftTarget('challenger')}
                className={`px-2.5 py-0.5 rounded-md font-bold cursor-pointer ${
                  pkGiftTarget === 'challenger'
                    ? 'bg-rose-500 text-white'
                    : 'bg-white/10 text-zinc-300'
                }`}
              >
                {pk.challengerName}
              </button>
            </div>
          </div>
        )}

        {/* STAGE VIDEO + 6-SEAT GRID + FLOATING ANIMATIONS */}
        <div className="relative p-3 sm:p-4 space-y-3.5">
          {/* Small Rose Flying Animation */}
          {smallGiftFly && (
            <div
              key={smallGiftFly.id}
              className="pointer-events-none absolute right-6 bottom-24 z-30 animate-gift-float flex items-center gap-2 bg-zinc-900/95 border border-emerald-400/50 shadow-lg rounded-2xl px-3.5 py-2"
            >
              <span className="text-3xl leading-none">{smallGiftFly.icon}</span>
              <div className="text-left">
                <p className="text-[11px] font-extrabold text-white">{smallGiftFly.sender}</p>
                <p className="text-[10px] font-bold text-emerald-400">Sent {smallGiftFly.name}</p>
              </div>
            </div>
          )}

          {/* Medium / Big Gift Celebration Banner */}
          {mediumBigBanner && (
            <div
              key={mediumBigBanner.id}
              className="pointer-events-none absolute inset-x-4 top-6 z-30 bg-zinc-900/95 border-2 border-emerald-400 rounded-2xl p-3 flex items-center justify-center gap-3 shadow-xl"
            >
              <span className="text-4xl leading-none">{mediumBigBanner.icon}</span>
              <div>
                <p className="text-xs font-extrabold text-white">
                  {mediumBigBanner.sender} sent {mediumBigBanner.name}!
                </p>
                <p className="text-[11px] font-bold text-emerald-400">
                  +{mediumBigBanner.coins.toLocaleString()} Coins · 60% Beans to Host
                </p>
              </div>
            </div>
          )}

          {/* PK SPLIT-SCREEN VS STAGE OR MAIN HOST VIDEO STAGE */}
          {pk?.active ? (
            <div className="relative grid grid-cols-2 gap-2.5">
              {/* Center Glowing VS Crest */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-gradient-to-tr from-[#DC2626] via-amber-500 to-[#16A34A] border-2 border-white flex items-center justify-center shadow-xl">
                <span className="text-xs font-black tracking-tighter text-white">VS</span>
              </div>

              {/* Host 1 */}
              <div className="relative aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 border-emerald-500">
                {hostMedia.camTrack || hostMedia.showPreview ? (
                  <SeatMediaVideo
                    track={hostMedia.camTrack}
                    localPreviewStream={hostMedia.showPreview}
                    mirrored={hostMedia.isMe}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={hostSeat.userAvatar || activeRoom.hostAvatar || '/icon-192.png'}
                    alt={activeRoom.hostName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                {hostLeading && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>Leading</span>
                  </span>
                )}
                <div className="absolute bottom-2 inset-x-2 text-white">
                  <p className="text-xs font-extrabold truncate">{activeRoom.hostName}</p>
                  <p className="text-[10px] text-emerald-300 font-bold tabular-nums">
                    {pk.hostScore.toLocaleString()} pts
                  </p>
                </div>
              </div>

              {/* Challenger Host 2 */}
              <div className="relative aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-zinc-900 border-2 border-rose-500">
                <img
                  src={pk.challengerAvatar || activeRoom.hostAvatar || '/icon-192.png'}
                  alt={pk.challengerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                {!hostLeading && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>Leading</span>
                  </span>
                )}
                <div className="absolute bottom-2 inset-x-2 text-white">
                  <p className="text-xs font-extrabold truncate">{pk.challengerName}</p>
                  <p className="text-[10px] text-rose-300 font-bold tabular-nums">
                    {pk.challengerScore.toLocaleString()} pts
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* 6-SEAT VIDEO + AUDIO STAGE (1 HOST SPOTLIGHT + 5 GUEST VIDEO/AUDIO TILES) */
            <div className="relative aspect-video sm:aspect-[21/10] rounded-2xl overflow-hidden bg-zinc-950 border border-white/15">
              {hostMedia.camTrack || hostMedia.showPreview ? (
                <SeatMediaVideo
                  track={hostMedia.camTrack}
                  localPreviewStream={hostMedia.showPreview}
                  mirrored={hostMedia.isMe}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={activeRoom.coverImage || activeRoom.hostAvatar || '/icon-192.png'}
                  alt={activeRoom.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30" />

              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#DC2626] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  <span>LIVE</span>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-black/65 text-emerald-300 text-[11px] font-bold">
                  {activeRoom.roomFormat === 'solo' ? 'Solo Live · Host' : 'Seat 1 · Host'}
                </span>
              </div>

              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold truncate">{activeRoom.hostName}</p>
                  <p className="text-[11px] text-zinc-300 truncate">{activeRoom.category}</p>
                </div>
                {hostSeat.micOn ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                    <Mic className="w-3.5 h-3.5" />
                    <span>{hostSeat.camOn ? 'Video + Audio' : 'Audio Live'}</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-red-500/25 border border-red-400/50 text-red-300 text-[11px] font-bold inline-flex items-center gap-1">
                    <MicOff className="w-3.5 h-3.5" />
                    <span>Muted</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* LOCAL BROADCASTER + PK ACTION STRIP */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {pk?.active ? (
                <button
                  type="button"
                  onClick={() => void handleStartOrEndPk()}
                  className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Finish PK &amp; Show Winner</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPkSetup((v) => !v)}
                  className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#F59E0B] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>PK Battle Mode</span>
                </button>
              )}

              {mySeat && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleToggleMyMic(mySeat.seatIndex)}
                    className={`h-10 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                      mySeat.micOn
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                        : 'bg-red-500/25 border border-red-400/50 text-red-300'
                    }`}
                  >
                    {mySeat.micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                    <span>{mySeat.micOn ? 'Mic On' : 'Mic Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleMyCam(mySeat.seatIndex)}
                    className={`h-10 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                      mySeat.camOn
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                        : 'bg-white/10 border border-white/15 text-zinc-200'
                    }`}
                  >
                    {mySeat.camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                    <span>{mySeat.camOn ? 'Cam On' : 'Cam Off'}</span>
                  </button>

                  {mySeat.seatIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleLeaveSeat(mySeat.seatIndex)}
                      className="h-10 px-3 rounded-xl bg-white/10 hover:bg-red-500/25 text-xs font-bold text-zinc-200 cursor-pointer"
                    >
                      Leave Seat
                    </button>
                  )}

                  {isRoomHost && activeRoom.roomFormat === 'solo' && (
                    <button
                      type="button"
                      onClick={() => void handleConvertSoloToGroup()}
                      className="h-10 px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                      <span>Add Guests (6-Seat)</span>
                    </button>
                  )}
                </>
              )}
            </div>

            <span className="text-[11px] text-zinc-400 font-semibold">
              {activeRoom.roomFormat === 'solo'
                ? 'Solo Live · Gift & Chat Ready'
                : `${allSixSeats.filter((s) => Boolean(s.userId)).length}/6 Speakers Active`}
            </span>
          </div>

          {/* PK Challenger Setup Panel */}
          {showPkSetup && !pk?.active && (
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/15 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                value={pkChallengerInput}
                onChange={(e) => setPkChallengerInput(e.target.value)}
                placeholder="Challenger Host Name (e.g. Ustad Tariq)"
                className="flex-1 h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-zinc-400 focus:outline-none focus:border-amber-400"
              />
              <select
                value={pkDurationMinutes}
                onChange={(e) => setPkDurationMinutes(Number(e.target.value))}
                className="h-10 px-3 rounded-xl bg-zinc-900 border border-white/15 text-xs font-bold text-white"
              >
                <option value={3}>3 Min PK</option>
                <option value={5}>5 Min PK</option>
                <option value={10}>10 Min PK</option>
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleStartOrEndPk(pkChallengerInput, pkDurationMinutes)}
                  className="flex-1 sm:flex-initial h-10 px-4 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#F59E0B] text-white text-xs font-extrabold cursor-pointer"
                >
                  Start VS Battle
                </button>
                <button
                  type="button"
                  onClick={() => setShowPkSetup(false)}
                  className="h-10 px-3 rounded-xl bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* 5 CO-HOST / GUEST SEATS (SHOWN IN 6-SEAT GROUP MODE) */}
          {activeRoom.roomFormat !== 'solo' && (
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-zinc-100">
                Guest Seats (2–6) · Video + Audio
              </span>
              <span className="text-[11px] text-zinc-400">
                {isRoomHost ? 'Host: Tap guest to Mute / Remove' : 'Tap + to join'}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {guestSeats.map((seat) => {
                const occupied = Boolean(seat.userId);
                const media = occupied ? renderSeatVideoOrAvatar(seat) : null;
                const isSelectedForMod = moderatingSeatIndex === seat.seatIndex;

                return (
                  <div key={seat.seatIndex} className="relative flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSeatTileClick(seat)}
                      className={`relative w-full aspect-square max-w-[78px] rounded-2xl overflow-hidden flex items-center justify-center transition-all cursor-pointer ${
                        media?.isMe
                          ? 'ring-2 ring-emerald-400 bg-emerald-950/50'
                          : occupied
                          ? 'ring-2 ring-white/25 bg-zinc-900'
                          : 'border-2 border-dashed border-white/20 bg-white/5 hover:border-emerald-400 hover:bg-emerald-500/10'
                      }`}
                    >
                      {occupied ? (
                        <>
                          {media && (media.camTrack || media.showPreview) ? (
                            <SeatMediaVideo
                              track={media.camTrack}
                              localPreviewStream={media.showPreview}
                              mirrored={media.isMe}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={seat.userAvatar || activeRoom.hostAvatar || '/icon-192.png'}
                              alt={seat.userName || 'Guest'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span
                            className={`absolute bottom-1 right-1 w-5 h-5 rounded-full flex items-center justify-center shadow ${
                              seat.micOn ? 'bg-emerald-500 text-zinc-950' : 'bg-[#DC2626] text-white'
                            }`}
                          >
                            {seat.camOn ? (
                              <Video className="w-3 h-3" />
                            ) : seat.micOn ? (
                              <Mic className="w-3 h-3" />
                            ) : (
                              <MicOff className="w-3 h-3" />
                            )}
                          </span>
                        </>
                      ) : (
                        <Plus className="w-5 h-5 text-emerald-400" />
                      )}
                    </button>

                    <span className="text-[10px] font-bold text-zinc-100 truncate w-full text-center">
                      {occupied ? seat.userName : `Seat ${seat.seatIndex + 1}`}
                    </span>

                    {/* Host Quick Inline Moderation Popover (Mute / Remove) */}
                    {isRoomHost && occupied && isSelectedForMod && (
                      <div className="absolute -top-11 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1 rounded-xl bg-zinc-950 border border-white/20 shadow-xl whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleHostMuteSeat(seat)}
                          className="h-8 px-2 rounded-lg bg-white/10 hover:bg-amber-500/30 text-[10px] font-extrabold text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {seat.micOn ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                          <span>{seat.micOn ? 'Mute' : 'Unmute'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleHostRemoveSeat(seat)}
                          className="h-8 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-[10px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserMinus className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Guest Join Mode Picker */}
            {pendingSeatIndex !== null && (
              <div className="mt-2 p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs font-extrabold text-white">
                  Join Seat {pendingSeatIndex + 1} · Video বা Audio বাছাই করুন
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void applySeatJoin(pendingSeatIndex, 'video')}
                    className="flex-1 sm:flex-initial h-10 px-3.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video + Audio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void applySeatJoin(pendingSeatIndex, 'audio')}
                    className="flex-1 sm:flex-initial h-10 px-3.5 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Audio Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingSeatIndex(null)}
                    className="h-10 px-2.5 rounded-xl text-xs font-bold text-zinc-300 hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* BOTTOM SECTION: LIVE CHAT + FLOATING HEARTS + LIKE + GIFT / COIN */}
          <div className="relative pt-2 border-t border-white/10 space-y-2.5">
            {/* Floating Likee/TikTok Hearts Layer */}
            <div className="pointer-events-none absolute right-5 bottom-16 z-20 w-20 h-52 overflow-visible">
              {floatingHearts.map((heart) => (
                <div
                  key={heart.id}
                  className="absolute bottom-0 right-2 animate-live-heart"
                  style={{ marginRight: `${heart.xOffset}px` }}
                >
                  <Heart
                    className="w-7 h-7 drop-shadow-md"
                    style={{ color: heart.color, fill: heart.color }}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Live Chat · Auto Halal Filter</span>
              </span>
              <span className="tabular-nums font-bold text-rose-300">
                ❤️ {formatViewers(currentLikes)} Likes
              </span>
            </div>

            {/* Translucent Chat Feed */}
            <div className="h-44 overflow-y-auto pr-12 space-y-1.5 no-scrollbar">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`text-xs px-3 py-1.5 rounded-2xl w-fit max-w-[92%] ${
                    m.isGift
                      ? 'bg-gradient-to-r from-emerald-500/30 to-amber-500/25 border border-emerald-400/40 text-white font-bold'
                      : 'bg-black/45 border border-white/10 text-zinc-100'
                  }`}
                >
                  <span className="font-extrabold text-emerald-400 mr-1.5">{m.userName}:</span>
                  <span>{m.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Halal Chat Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_HALAL_REPLIES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => void sendChatMessageText(phrase)}
                  className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-bold text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>

            {chatWarning && (
              <div className="p-2.5 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{chatWarning}</span>
              </div>
            )}

            {/* Bottom Input + Like + Gift / Coin Bar */}
            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Say Mashallah, Salam..."
                className="flex-1 min-w-0 h-11 px-4 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-zinc-400 focus:outline-none focus:border-emerald-400"
              />

              <button
                type="submit"
                className="w-11 h-11 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Send chat message"
              >
                <Send className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleSendLike}
                className="h-11 px-3.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-90 transition-transform"
                aria-label="Send Like Heart"
              >
                <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                <span className="tabular-nums">{formatViewers(currentLikes)}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGiftModal(true)}
                className="h-11 px-4 rounded-full bg-gradient-to-r from-[#16A34A] to-amber-500 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-lg shadow-emerald-500/20"
              >
                <Gift className="w-4 h-4" />
                <span>Gift</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Safety Footer Strip */}
      <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-zinc-700">
          <Sparkles className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span className="font-semibold">
            100% Halal Live · LiveKit Multi-Guest · PK Gifts Only (No Gambling)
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

      {/* Go Live Setup Modal (also accessible from inside a room) */}
      {renderGoLiveModal()}

      <YtGiftModal
        isOpen={showGiftModal}
        onClose={() => setShowGiftModal(false)}
        recipientName={
          pk?.active && pkGiftTarget === 'challenger'
            ? pk.challengerName
            : activeRoom.hostName
        }
        recipientAvatar={
          pk?.active && pkGiftTarget === 'challenger'
            ? pk.challengerAvatar || activeRoom.hostAvatar
            : activeRoom.hostAvatar
        }
        contextLabel={`Peace Live · ${activeRoom.title}`}
        userCoins={userProfile.goldenCoins ?? 0}
        onSendGift={handleSendLiveGift}
        onOpenWallet={onOpenWallet}
      />
    </div>
  );
};
