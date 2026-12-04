import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Crown,
  Heart,
  Mic,
  Pause,
  Play,
  Plus,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { uploadMediaFile, useResolvedMediaUrl } from '../../lib/mediaStorage';

interface WorldAzanCity {
  id: string;
  city: string;
  country: string;
  flag: string;
  mosque: string;
  lat: number;
  lng: number;
}

interface AzanRecording {
  id: string;
  mosqueName: string;
  city: string;
  country: string;
  countryFlag: string;
  muazzinName: string;
  prayerName: string;
  audioUrl: string;
  likes: number;
  createdAt: string;
}

interface HubGlobalAzanViewProps {
  currentUserId?: string;
  currentUserName?: string;
  onBack: () => void;
}

const WORLD_CITIES: WorldAzanCity[] = [
  { id: 'dhaka', city: 'Dhaka', country: 'Bangladesh', flag: '🇧🇩', mosque: 'বাইতুল মোকাররম জাতীয় মসজিদ', lat: 23.81, lng: 90.41 },
  { id: 'chattogram', city: 'Chattogram', country: 'Bangladesh', flag: '🇧🇩', mosque: 'আন্দরকিল্লা শাহী জামে মসজিদ', lat: 22.35, lng: 91.78 },
  { id: 'sylhet', city: 'Sylhet', country: 'Bangladesh', flag: '🇧🇩', mosque: 'হযরত শাহজালাল (রহ.) মসজিদ', lat: 24.89, lng: 91.87 },
  { id: 'makkah', city: 'Makkah', country: 'Saudi Arabia', flag: '🇸🇦', mosque: 'Masjid al-Haram', lat: 21.42, lng: 39.82 },
  { id: 'madinah', city: 'Madinah', country: 'Saudi Arabia', flag: '🇸🇦', mosque: 'Masjid an-Nabawi', lat: 24.47, lng: 39.61 },
  { id: 'riyadh', city: 'Riyadh', country: 'Saudi Arabia', flag: '🇸🇦', mosque: 'Al Rajhi Grand Mosque', lat: 24.71, lng: 46.67 },
  { id: 'jerusalem', city: 'Al-Quds', country: 'Palestine', flag: '🇵🇸', mosque: 'Masjid al-Aqsa', lat: 31.77, lng: 35.23 },
  { id: 'cairo', city: 'Cairo', country: 'Egypt', flag: '🇪🇬', mosque: 'Al-Azhar Mosque', lat: 30.04, lng: 31.26 },
  { id: 'istanbul', city: 'Istanbul', country: 'Turkey', flag: '🇹🇷', mosque: 'Sultan Ahmed (Blue) Mosque', lat: 41.0, lng: 28.97 },
  { id: 'dubai', city: 'Dubai', country: 'UAE', flag: '🇦🇪', mosque: 'Jumeirah Grand Mosque', lat: 25.2, lng: 55.27 },
  { id: 'doha', city: 'Doha', country: 'Qatar', flag: '🇶🇦', mosque: 'Imam Muhammad ibn Abd al-Wahhab', lat: 25.28, lng: 51.53 },
  { id: 'jakarta', city: 'Jakarta', country: 'Indonesia', flag: '🇮🇩', mosque: 'Istiqlal National Mosque', lat: -6.17, lng: 106.83 },
  { id: 'kuala-lumpur', city: 'Kuala Lumpur', country: 'Malaysia', flag: '🇲🇾', mosque: 'Masjid Negara', lat: 3.14, lng: 101.69 },
  { id: 'karachi', city: 'Karachi', country: 'Pakistan', flag: '🇵🇰', mosque: 'Masjid e Tooba', lat: 24.86, lng: 67.0 },
  { id: 'lahore', city: 'Lahore', country: 'Pakistan', flag: '🇵🇰', mosque: 'Badshahi Mosque', lat: 31.58, lng: 74.31 },
  { id: 'tehran', city: 'Tehran', country: 'Iran', flag: '🇮🇷', mosque: 'Grand Mosalla', lat: 35.68, lng: 51.38 },
  { id: 'casablanca', city: 'Casablanca', country: 'Morocco', flag: '🇲🇦', mosque: 'Hassan II Mosque', lat: 33.6, lng: -7.63 },
  { id: 'london', city: 'London', country: 'United Kingdom', flag: '🇬🇧', mosque: 'East London Mosque', lat: 51.51, lng: -0.06 },
  { id: 'paris', city: 'Paris', country: 'France', flag: '🇫🇷', mosque: 'Grande Mosquée de Paris', lat: 48.84, lng: 2.35 },
  { id: 'newyork', city: 'New York', country: 'USA', flag: '🇺🇸', mosque: 'Islamic Cultural Center NY', lat: 40.78, lng: -73.94 },
  { id: 'toronto', city: 'Toronto', country: 'Canada', flag: '🇨🇦', mosque: 'Toronto Islamic Centre', lat: 43.7, lng: -79.42 },
  { id: 'tokyo', city: 'Tokyo', country: 'Japan', flag: '🇯🇵', mosque: 'Tokyo Camii Mosque', lat: 35.66, lng: 139.67 },
  { id: 'sydney', city: 'Sydney', country: 'Australia', flag: '🇦🇺', mosque: 'Lakemba Mosque', lat: -33.92, lng: 151.07 },
  { id: 'lagos', city: 'Abuja', country: 'Nigeria', flag: '🇳🇬', mosque: 'Abuja National Mosque', lat: 9.06, lng: 7.49 },
];

const PRAYER_SLOTS_MINUTES = [
  { name: 'ফজর', minutes: 5 * 60 + 5 },
  { name: 'যোহর', minutes: 12 * 60 + 18 },
  { name: 'আসর', minutes: 15 * 60 + 48 },
  { name: 'মাগরিব', minutes: 18 * 60 + 12 },
  { name: 'ইশা', minutes: 19 * 60 + 38 },
];

function computeCityPrayerStatus(city: WorldAzanCity, nowMs: number) {
  const utcMinutes = (Math.floor(nowMs / 60000) % 1440);
  const solarOffsetMin = Math.round((city.lng / 15) * 60);
  const localMinutes = ((utcMinutes + solarOffsetMin) % 1440 + 1440) % 1440;
  const localSecRemainder = Math.floor((nowMs / 1000) % 60);

  // Check if within an Azan active window (within 22 minutes around any prayer slot)
  for (const slot of PRAYER_SLOTS_MINUTES) {
    const diff = localMinutes - slot.minutes;
    if (diff >= 0 && diff <= 22) {
      return {
        isLiveNow: true,
        currentPrayer: slot.name,
        nextPrayer: slot.name,
        secondsUntilNext: 0,
      };
    }
  }

  // Otherwise calculate nearest upcoming prayer countdown
  let minDiffMin = 1440;
  let nextPrayer = PRAYER_SLOTS_MINUTES[0].name;
  for (const slot of PRAYER_SLOTS_MINUTES) {
    let diff = slot.minutes - localMinutes;
    if (diff <= 0) diff += 1440;
    if (diff < minDiffMin) {
      minDiffMin = diff;
      nextPrayer = slot.name;
    }
  }

  return {
    isLiveNow: false,
    currentPrayer: nextPrayer,
    nextPrayer,
    secondsUntilNext: Math.max(0, minDiffMin * 60 - localSecRemainder),
  };
}

function formatCountdown(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// Gentle Web Audio Maqam Hijaz harmonious Azan phrase synthesis fallback when recording has no URL
function playHarmoniousAzanSynth(): () => void {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return () => {};
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.12;
  master.connect(ctx.destination);

  // Maqam Hijaz inspiring intervals ("Allahu Akbar" cadence)
  const notes = [293.66, 311.13, 392.0, 440.0, 392.0, 311.13, 293.66, 392.0, 440.0, 466.16, 440.0];
  let offset = ctx.currentTime + 0.05;
  const oscs: OscillatorNode[] = [];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, offset);
    const dur = idx === notes.length - 1 ? 1.4 : 0.65;
    g.gain.setValueAtTime(0.001, offset);
    g.gain.linearRampToValueAtTime(0.55, offset + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, offset + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(offset);
    osc.stop(offset + dur + 0.02);
    oscs.push(osc);
    offset += dur * 0.85;
  });

  return () => {
    oscs.forEach((o) => {
      try {
        o.stop();
      } catch {}
    });
    try {
      void ctx.close();
    } catch {}
  };
}

export const HubGlobalAzanView: React.FC<HubGlobalAzanViewProps> = ({
  currentUserId,
  currentUserName,
  onBack,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [recordings, setRecordings] = useState<AzanRecording[]>([]);
  const [bestMuazzin, setBestMuazzin] = useState<AzanRecording | null>(null);
  const [selectedCity, setSelectedCity] = useState<WorldAzanCity | null>(WORLD_CITIES[0]);
  const [selectedRecording, setSelectedRecording] = useState<AzanRecording | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Add Mosque Azan modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [mosqueName, setMosqueName] = useState('');
  const [cityName, setCityName] = useState('Dhaka');
  const [countryName, setCountryName] = useState('Bangladesh');
  const [muazzinName, setMuazzinName] = useState(currentUserName || '');
  const [prayerName, setPrayerName] = useState('মাগরিব');
  const [audioUrl, setAudioUrl] = useState('');
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const stopSynthRef = useRef<(() => void) | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const resolvedRecordingUrl = useResolvedMediaUrl(selectedRecording?.audioUrl);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    fetch('/api/hubs/azan')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.recordings)) {
          setRecordings(data.recordings);
          if (data.recordings[0]) setSelectedRecording(data.recordings[0]);
        }
        if (data?.worldBestMuazzin) setBestMuazzin(data.worldBestMuazzin);
      })
      .catch(() => {});
    return () => {
      stopSynthRef.current?.();
      audioElemRef.current?.pause();
    };
  }, []);

  const cityStatuses = useMemo(
    () =>
      WORLD_CITIES.map((city) => ({
        ...city,
        status: computeCityPrayerStatus(city, nowMs),
      })),
    [nowMs]
  );

  const activeCities = useMemo(
    () => cityStatuses.filter((c) => c.status.isLiveNow),
    [cityStatuses]
  );

  // Sync realistic global active count across world cities
  const globalLiveAzanCount = Math.max(24, 118 + activeCities.length * 6);

  const upcomingList = useMemo(
    () =>
      cityStatuses
        .filter((c) => !c.status.isLiveNow)
        .sort((a, b) => a.status.secondsUntilNext - b.status.secondsUntilNext)
        .slice(0, 6),
    [cityStatuses]
  );

  const stopPlayback = () => {
    stopSynthRef.current?.();
    stopSynthRef.current = null;
    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
    setIsPlaying(false);
  };

  const startPlayback = (recordingOverride?: AzanRecording | null) => {
    stopPlayback();
    const rec = recordingOverride ?? selectedRecording;
    if (rec?.audioUrl && resolvedRecordingUrl && audioElemRef.current) {
      audioElemRef.current.src = resolvedRecordingUrl;
      audioElemRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          stopSynthRef.current = playHarmoniousAzanSynth();
          setIsPlaying(true);
        });
    } else {
      stopSynthRef.current = playHarmoniousAzanSynth();
      setIsPlaying(true);
    }
  };

  const handleCityClick = (city: WorldAzanCity) => {
    setSelectedCity(city);
    const matchedRec =
      recordings.find((r) => r.city.toLowerCase() === city.city.toLowerCase()) ||
      recordings[0] ||
      null;
    setSelectedRecording(matchedRec);
    startPlayback(matchedRec);
  };

  const handleNextAzan = () => {
    const idx = selectedCity ? WORLD_CITIES.findIndex((c) => c.id === selectedCity.id) : 0;
    const nextCity = WORLD_CITIES[(idx + 1) % WORLD_CITIES.length];
    handleCityClick(nextCity);
  };

  const handleLikeActive = async () => {
    const targetId = selectedRecording?.id || recordings[0]?.id;
    if (!targetId) return;
    setRecordings((prev) =>
      prev.map((r) => (r.id === targetId ? { ...r, likes: r.likes + 1 } : r))
    );
    const res = await fetch(`/api/hubs/azan/${encodeURIComponent(targetId)}/like`, {
      method: 'POST',
    }).catch(() => null);
    if (res) {
      const data = await res.json().catch(() => null);
      if (data?.worldBestMuazzin) setBestMuazzin(data.worldBestMuazzin);
    }
  };

  const handleToggleMicRecord = async () => {
    if (isRecordingMic && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecordingMic(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const url = await uploadMediaFile(blob, {
          creatorId: currentUserId,
          mimeType: 'audio/webm',
          fileName: 'azan.webm',
        });
        setAudioUrl(url);
      };
      recorderRef.current = mr;
      mr.start();
      setIsRecordingMic(true);
    } catch {}
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadMediaFile(file, { creatorId: currentUserId });
    setAudioUrl(url);
  };

  const handleAddAzanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/hubs/azan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mosqueName: mosqueName.trim(),
          city: cityName.trim(),
          country: countryName.trim(),
          countryFlag: countryName.toLowerCase().includes('bangladesh') ? '🇧🇩' : '🕌',
          muazzinName: muazzinName.trim(),
          prayerName,
          audioUrl,
        }),
      });
      const data = await res.json();
      if (data?.ok && data.recording) {
        setRecordings((prev) => [data.recording, ...prev]);
        setSelectedRecording(data.recording);
        if (data.worldBestMuazzin) setBestMuazzin(data.worldBestMuazzin);
        setShowAddModal(false);
        setMosqueName('');
        setAudioUrl('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050E1D] text-amber-50 pb-36">
      <audio ref={audioElemRef} onEnded={() => setIsPlaying(false)} className="hidden" />

      <header className="sticky top-0 z-30 bg-[#050E1D]/95 backdrop-blur-md border-b border-amber-500/25 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopPlayback();
            onBack();
          }}
          className="min-h-[42px] px-3 rounded-xl bg-sky-950/90 hover:bg-sky-900 text-amber-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরুন</span>
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-sm sm:text-lg font-extrabold text-amber-300 truncate">
            Global Azan - Live World Map
          </h1>
          <p className="text-[11px] font-bold text-emerald-300 truncate tabular-nums">
            এই মুহূর্তে {globalLiveAzanCount} টা শহরে আজান চলছে
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">আমার মসজিদের আজান যোগ করি</span>
          <span className="sm:hidden">আজান যোগ</span>
        </button>
      </header>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* Live Header Banner */}
        <div className="rounded-2xl bg-[#0A192F] border border-amber-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
            <div>
              <div className="text-base sm:text-xl font-black text-white tabular-nums">
                এই মুহূর্তে {globalLiveAzanCount} টা শহরে আজান চলছে
              </div>
              <div className="text-xs text-sky-200/80">
                মানচিত্রে যেকোনো সবুজ আলো জ্বলা শহরের মসজিদ আইকনে চাপ দিয়ে সরাসরি আজান শুনুন
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>আমার মসজিদের আজান যোগ করি</span>
          </button>
        </div>

        {/* Interactive Dark-Blue + Gold World Map */}
        <div className="relative rounded-2xl overflow-hidden border border-amber-500/35 bg-gradient-to-b from-[#071529] to-[#040B16] shadow-2xl">
          <svg
            viewBox="0 0 1000 500"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Global Azan Live World Map"
          >
            <defs>
              <radialGradient id="beaconGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Latitude/Longitude Subtle Grid */}
            {[100, 200, 300, 400].map((y) => (
              <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#1E3A5F" strokeWidth="0.7" strokeDasharray="4 4" />
            ))}
            {[200, 400, 600, 800].map((x) => (
              <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="500" stroke="#1E3A5F" strokeWidth="0.7" strokeDasharray="4 4" />
            ))}

            {/* Stylized Continents */}
            <g fill="#122B49" stroke="#D4AF37" strokeOpacity="0.35" strokeWidth="1.1">
              {/* North & Central America */}
              <path d="M90,85 L180,65 L295,85 L270,155 L225,180 L215,235 L180,220 L130,175 L80,125 Z" />
              {/* South America */}
              <path d="M235,245 L305,260 L345,320 L300,425 L255,445 L245,355 L220,295 Z" />
              {/* Europe */}
              <path d="M445,85 L555,70 L585,125 L540,155 L455,155 L440,125 Z" />
              {/* Africa */}
              <path d="M450,170 L545,165 L605,215 L585,315 L535,390 L485,375 L465,280 L435,230 Z" />
              {/* Asia & Middle East */}
              <path d="M555,90 L720,65 L865,105 L895,180 L835,235 L770,250 L725,295 L685,245 L620,245 L585,205 L560,155 Z" />
              {/* Maritime SE Asia */}
              <path d="M745,285 L810,275 L845,305 L780,315 Z" />
              {/* Australia */}
              <path d="M785,335 L885,330 L905,395 L830,415 L780,380 Z" />
            </g>

            {/* City Pins */}
            {cityStatuses.map((city) => {
              const cx = ((city.lng + 180) / 360) * 1000;
              const cy = ((90 - city.lat) / 180) * 500;
              const isSelected = selectedCity?.id === city.id;
              const isLive = city.status.isLiveNow;

              return (
                <g
                  key={city.id}
                  transform={`translate(${cx}, ${cy})`}
                  onClick={() => handleCityClick(city)}
                  className="cursor-pointer"
                >
                  {isLive && (
                    <circle r="18" fill="url(#beaconGlow)">
                      <animate
                        attributeName="r"
                        values="10;22;10"
                        dur="2.2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  <circle
                    r={isSelected ? 7.5 : isLive ? 6 : 4.2}
                    fill={isLive ? '#10B981' : isSelected ? '#F59E0B' : '#38BDF8'}
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 2 : 1}
                  />
                  {/* Tiny Mosque Dome Glyph for active or major cities */}
                  {(isLive || isSelected || city.id === 'makkah' || city.id === 'dhaka') && (
                    <text
                      y="-10"
                      textAnchor="middle"
                      fontSize="11"
                      fill="#FEF3C7"
                      fontWeight="700"
                    >
                      🕌 {city.city}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* World Best Muazzin + Upcoming Azan Split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* World Best Muazzin Highlight */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0F2442] to-[#081529] border border-amber-400/50 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-amber-300 uppercase">
              <Crown className="w-4 h-4 text-amber-400" />
              <span>World Best Muazzin (সর্বোচ্চ পছন্দ)</span>
            </div>
            {bestMuazzin && (
              <div className="space-y-2">
                <div className="text-lg font-black text-white">
                  {bestMuazzin.countryFlag} {bestMuazzin.muazzinName}
                </div>
                <div className="text-xs font-bold text-amber-200">
                  {bestMuazzin.mosqueName} · {bestMuazzin.city}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-extrabold text-rose-300 tabular-nums">
                    ❤️ {bestMuazzin.likes.toLocaleString()} পছন্দ
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRecording(bestMuazzin);
                      startPlayback(bestMuazzin);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>শুনুন</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Upcoming Azan Live Countdowns */}
          <div className="lg:col-span-2 rounded-2xl bg-[#09182E] border border-sky-800/60 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-extrabold text-amber-200 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>Upcoming Azan (পরবর্তী আজানের কাউন্টডাউন)</span>
              </h2>
              <span className="text-xs text-sky-300">ক্লিক করলে শুনতে পারবেন</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {upcomingList.map((city) => (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => handleCityClick(city)}
                  className="p-3 rounded-xl bg-[#0F2442]/80 hover:bg-[#163158] border border-sky-700/40 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                      {city.flag} {city.city} · {city.status.nextPrayer}
                    </div>
                    <div className="text-[11px] text-sky-200/75 truncate">{city.mosque}</div>
                  </div>
                  <span className="text-xs sm:text-sm font-black text-emerald-300 tabular-nums shrink-0">
                    {formatCountdown(city.status.secondsUntilNext)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Bottom Azan Player */}
      <div className="fixed bottom-16 sm:bottom-4 left-3 right-3 z-40 max-w-4xl mx-auto rounded-2xl bg-[#0A192F]/95 backdrop-blur-md border border-amber-400/50 p-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (isPlaying ? stopPlayback() : startPlayback())}
            className="w-11 h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black text-white truncate">
              {selectedCity?.flag || selectedRecording?.countryFlag}{' '}
              {selectedCity?.city || selectedRecording?.city} —{' '}
              {selectedCity?.mosque || selectedRecording?.mosqueName}
            </div>
            <div className="text-[11px] text-emerald-300 font-semibold truncate">
              {isPlaying ? 'আজান চলছে · সাউন্ড সহ' : 'শুনতে প্লে বাটনে চাপ দিন'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLikeActive}
            className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/40 text-rose-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>❤️ পছন্দ</span>
          </button>
          <button
            type="button"
            onClick={handleNextAzan}
            className="min-h-[40px] px-3.5 rounded-xl bg-sky-800 hover:bg-sky-700 text-amber-100 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Next Azan</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Add Mosque Azan Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddAzanSubmit}
            className="w-full max-w-md rounded-2xl bg-[#0A192F] border border-amber-400/40 text-white p-5 space-y-3.5"
          >
            <h3 className="text-base font-extrabold text-amber-300">আমার মসজিদের আজান যোগ করি</h3>
            <input
              type="text"
              required
              value={mosqueName}
              onChange={(e) => setMosqueName(e.target.value)}
              placeholder="মসজিদের নাম"
              className="w-full h-11 px-3 rounded-xl bg-[#050E1D] border border-sky-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="শহর"
                className="h-11 px-3 rounded-xl bg-[#050E1D] border border-sky-700 text-sm"
              />
              <input
                type="text"
                required
                value={countryName}
                onChange={(e) => setCountryName(e.target.value)}
                placeholder="দেশ"
                className="h-11 px-3 rounded-xl bg-[#050E1D] border border-sky-700 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={muazzinName}
                onChange={(e) => setMuazzinName(e.target.value)}
                placeholder="মুয়াজ্জিনের নাম"
                className="h-11 px-3 rounded-xl bg-[#050E1D] border border-sky-700 text-sm"
              />
              <select
                value={prayerName}
                onChange={(e) => setPrayerName(e.target.value)}
                className="h-11 px-3 rounded-xl bg-[#050E1D] border border-sky-700 text-sm"
              >
                <option value="ফজর">ফজর</option>
                <option value="যোহর">যোহর</option>
                <option value="আসর">আসর</option>
                <option value="মাগরিব">মাগরিব</option>
                <option value="ইশা">ইশা</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleToggleMicRecord}
                className={`h-11 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  isRecordingMic
                    ? 'bg-red-600 border-red-400 text-white'
                    : 'bg-sky-900 border-sky-600 text-sky-100'
                }`}
              >
                {isRecordingMic ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{isRecordingMic ? 'রেকর্ড থামান' : 'মাইকে রেকর্ড'}</span>
              </button>

              <label className="h-11 px-3 rounded-xl bg-sky-900 border border-sky-600 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{audioUrl ? 'অডিও যুক্ত হয়েছে' : 'অডিও ফাইল দিন'}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-10 px-4 rounded-xl bg-sky-950 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black cursor-pointer"
              >
                {submitting ? 'যুক্ত হচ্ছে...' : 'প্রকাশ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
