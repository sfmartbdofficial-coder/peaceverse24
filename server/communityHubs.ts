import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';

export type HaramChannelKey = 'makkah' | 'madinah' | 'alaqsa';

export interface HaramDuaItem {
  id: string;
  channelKey: HaramChannelKey;
  authorName: string;
  text: string;
  aminCount: number;
  createdAt: string;
}

export interface SadaqahCampaignItem {
  id: string;
  requesterName: string;
  purpose: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  targetAmount: number;
  raisedAmount: number;
  donorsCount: number;
  paymentMethod: 'bKash' | 'Nagad';
  paymentNumber: string;
  createdAt: string;
}

export interface TilawatContestantItem {
  id: string;
  qariName: string;
  country: string;
  surahName: string;
  mediaUrl: string;
  mediaType: 'video' | 'audio' | 'live_camera';
  votes: number;
  aminHearts: number;
  donatedAmount: number;
  isLive: boolean;
  createdAt: string;
}

export interface NikahPrivateProfileRecord {
  id: string;
  lookingFor: 'groom' | 'bride';
  candidateName: string;
  age: number;
  education: string;
  profession: string;
  district: string;
  bio: string;
  avatarUrl: string;
  introVideoUrl: string;
  videoDurationSec: number;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianAvatarUrl: string;
  nidMediaUrl: string;
  verified: boolean;
  proposalsCount: number;
  createdAt: string;
}

export interface NikahProposalItem {
  id: string;
  targetProfileId: string;
  routedToGuardian: string;
  senderName: string;
  senderGuardianName: string;
  senderDistrict: string;
  senderPhoneMasked: string;
  message: string;
  createdAt: string;
}

export interface FatwaQuestionItem {
  id: string;
  askerName: string;
  countryFocus: string;
  questionText: string;
  status: 'pending' | 'answered';
  answerText?: string;
  scholarName?: string;
  scholarCountry?: string;
  scholarMadrasa?: string;
  pinned?: boolean;
  createdAt: string;
  answeredAt?: string;
}

export interface QariLeaderboardEntry {
  id: string;
  qariName: string;
  country: string;
  countryFlag: string;
  paraCount: number;
  points: number;
  avatarUrl: string;
}

export interface AzanRecordingItem {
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

interface CommunityHubStore {
  liveHaramDuas: HaramDuaItem[];
  sadaqahCampaigns: SadaqahCampaignItem[];
  tilawatContestants: TilawatContestantItem[];
  nikahProfiles: NikahPrivateProfileRecord[];
  nikahProposals: NikahProposalItem[];
  fatwaQuestions: FatwaQuestionItem[];
  qariLeaderboard: QariLeaderboardEntry[];
  azanRecordings: AzanRecordingItem[];
  kidsStoryLikes: Record<string, number>;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 200_000) return '';
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('pv-media://')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:audio\/(webm|mpeg|mp3|ogg|wav|mp4);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizePhone(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function makeAvatar(seed: string, bg = '16a34a'): string {
  return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seed)}&backgroundColor=${bg}`;
}

function buildInitialQariLeaderboard(): QariLeaderboardEntry[] {
  const countries = [
    { country: 'Bangladesh', flag: '🇧🇩', bg: '16a34a' },
    { country: 'Saudi Arabia', flag: '🇸🇦', bg: '0f766e' },
    { country: 'Egypt', flag: '🇪🇬', bg: 'b45309' },
    { country: 'Turkey', flag: '🇹🇷', bg: 'b91c1c' },
    { country: 'Indonesia', flag: '🇮🇩', bg: 'dc2626' },
    { country: 'Pakistan', flag: '🇵🇰', bg: '15803d' },
    { country: 'Malaysia', flag: '🇲🇾', bg: '1d4ed8' },
    { country: 'Morocco', flag: '🇲🇦', bg: '991b1b' },
    { country: 'Kuwait', flag: '🇰🇼', bg: '047857' },
    { country: 'UAE', flag: '🇦🇪', bg: '0369a1' },
  ];

  const firstNames = [
    'Qari Abdullah', 'Hafiz Tariq', 'Sheikh Ahmad', 'Qari Ibrahim', 'Hafiz Yusuf',
    'Qari Omar', 'Maulana Bilal', 'Qari Salman', 'Hafiz Hamza', 'Qari Zayd',
    'Qari Anas', 'Hafiz Muaz', 'Sheikh Khalid', 'Qari Hasan', 'Hafiz Usman',
    'Qari Zakariya', 'Hafiz Ismail', 'Qari Imran', 'Hafiz Saad', 'Qari Mahmud',
  ];
  const lastNames = [
    'Al-Qureshi', 'Al-Azhari', 'Al-Madani', 'Al-Banna', 'Al-Makki',
    'Rahman', 'Siddiqui', 'Kareem', 'Al-Misri', 'Demir',
  ];

  const entries: QariLeaderboardEntry[] = [];
  for (let i = 0; i < 100; i++) {
    const c = countries[i % countries.length];
    const fn = firstNames[i % firstNames.length];
    const ln = lastNames[Math.floor(i / firstNames.length) % lastNames.length];
    const fullName = i === 0 ? 'Qari Abdullah Al-Madani' : `${fn} ${ln}`;
    const para = i < 45 ? 30 : Math.max(10, 30 - Math.floor((i - 45) / 3));
    const points = Math.max(120, 9850 - i * 87);
    entries.push({
      id: `qari-${i + 1}`,
      qariName: fullName,
      country: c.country,
      countryFlag: c.flag,
      paraCount: para,
      points,
      avatarUrl: makeAvatar(fullName, c.bg),
    });
  }
  return entries;
}

function createInitialStore(): CommunityHubStore {
  const now = Date.now();
  return {
    liveHaramDuas: [
      {
        id: 'dua-1',
        channelKey: 'makkah',
        authorName: 'হাফেজ মাহমুদুল হাসান',
        text: 'হে আল্লাহ, মুসলিম উম্মাহর সকলের গুনাহ মাফ করে দিন এবং আমাদের সবাইকে বাইতুল্লাহ জিয়ারতের তাওফিক দান করুন।',
        aminCount: 48,
        createdAt: new Date(now - 600_000).toISOString(),
      },
      {
        id: 'dua-2',
        channelKey: 'madinah',
        authorName: 'ফাতিমা আক্তার',
        text: 'আল্লাহ আমাদের অসুস্থ মা-বাবাকে সুস্থতা দান করুন এবং মদিনা মুনাওয়ারার শান্তি নসিব করুন।',
        aminCount: 31,
        createdAt: new Date(now - 320_000).toISOString(),
      },
      {
        id: 'dua-3',
        channelKey: 'alaqsa',
        authorName: 'মোঃ তানভীর আহমেদ',
        text: 'হে রব, মসজিদুল আকসাকে রক্ষা করুন এবং ফিলিস্তিনের মজলুম ভাই-বোনদের সাহায্য করুন।',
        aminCount: 74,
        createdAt: new Date(now - 120_000).toISOString(),
      },
    ],
    sadaqahCampaigns: [
      {
        id: 'sad-1',
        requesterName: 'হাফেজ মাওলানা রফিকুল ইসলাম (ইমাম, বাইতুল নূর মসজিদ)',
        purpose: 'এতিমখানার ৩৫ জন কোরআনের ছাত্রের মাসিক খাবার ও কিতাবের ব্যবস্থা',
        mediaUrl: '',
        mediaType: 'none',
        targetAmount: 65000,
        raisedAmount: 42500,
        donorsCount: 29,
        paymentMethod: 'bKash',
        paymentNumber: '01712-458910',
        createdAt: new Date(now - 86_400_000).toISOString(),
      },
      {
        id: 'sad-2',
        requesterName: 'নূরানী তালীমুল কুরআন মাদ্রাসা কমিটি',
        purpose: 'গ্রামের মসজিদের অজুখানা ও সোলার লাইট স্থাপন প্রকল্প',
        mediaUrl: '',
        mediaType: 'none',
        targetAmount: 120000,
        raisedAmount: 78000,
        donorsCount: 54,
        paymentMethod: 'Nagad',
        paymentNumber: '01819-334455',
        createdAt: new Date(now - 43_200_000).toISOString(),
      },
    ],
    tilawatContestants: [
      {
        id: 'til-1',
        qariName: 'ক্বারী তাওহীদুর রহমান',
        country: 'বাংলাদেশ 🇧🇩',
        surahName: 'সূরা আর-রহমান (১-২০)',
        mediaUrl: '',
        mediaType: 'live_camera',
        votes: 184,
        aminHearts: 92,
        donatedAmount: 4200,
        isLive: true,
        createdAt: new Date(now - 3_600_000).toISOString(),
      },
      {
        id: 'til-2',
        qariName: 'হাফেজ সাদ আল-কারীম',
        country: 'মিশর 🇪🇬',
        surahName: 'সূরা ইয়াসিন (১-১৫)',
        mediaUrl: '',
        mediaType: 'live_camera',
        votes: 141,
        aminHearts: 67,
        donatedAmount: 2900,
        isLive: true,
        createdAt: new Date(now - 3_100_000).toISOString(),
      },
      {
        id: 'til-3',
        qariName: 'ক্বারী ইয়াহিয়া বিন সাইদ',
        country: 'সৌদি আরব 🇸🇦',
        surahName: 'সূরা মুলক (১-১২)',
        mediaUrl: '',
        mediaType: 'live_camera',
        votes: 119,
        aminHearts: 58,
        donatedAmount: 2150,
        isLive: false,
        createdAt: new Date(now - 2_200_000).toISOString(),
      },
    ],
    nikahProfiles: [
      {
        id: 'nik-1',
        lookingFor: 'bride',
        candidateName: 'মুহাম্মদ আব্দুল্লাহ আল-মামুন',
        age: 27,
        education: 'বি.এসসি ইন সিএসই (বুয়েট) ও হাফেজে কুরআন',
        profession: 'সফটওয়্যার ইঞ্জিনিয়ার',
        district: 'ঢাকা',
        bio: 'ধর্মীয় পরিবেশে বড় হয়েছি। পাঁচ ওয়াক্ত নামাজি ও সুন্নাহ মেনে চলার চেষ্টা করি।',
        avatarUrl: makeAvatar('Abdullah Mamun', 'be185d'),
        introVideoUrl: '',
        videoDurationSec: 28,
        guardianName: 'আলহাজ্ব মোঃ শফিকুল ইসলাম',
        guardianRelation: 'বাবা',
        guardianPhone: '01700000101',
        guardianAvatarUrl: makeAvatar('Shafiqul Islam', '16a34a'),
        nidMediaUrl: 'verified-on-file',
        verified: true,
        proposalsCount: 3,
        createdAt: new Date(now - 172_800_000).toISOString(),
      },
      {
        id: 'nik-2',
        lookingFor: 'groom',
        candidateName: 'আয়েশা সিদ্দিকা',
        age: 23,
        education: 'এম.বি.বি.এস ফাইনাল ইয়ার ও আলিমা',
        profession: 'চিকিৎসক (ইন্টার্ন)',
        district: 'চট্টগ্রাম',
        bio: 'পর্দাশীল ও দ্বীনদার পরিবারের সন্তান। দ্বীনের পথে একসাথে চলতে ইচ্ছুক নেককার পাত্র প্রত্যাশী।',
        avatarUrl: makeAvatar('Ayesha Siddika', 'db2777'),
        introVideoUrl: '',
        videoDurationSec: 26,
        guardianName: 'অধ্যাপক মাওলানা নুরুল হক',
        guardianRelation: 'বাবা',
        guardianPhone: '01800000202',
        guardianAvatarUrl: makeAvatar('Nurul Haque', '0f766e'),
        nidMediaUrl: 'verified-on-file',
        verified: true,
        proposalsCount: 5,
        createdAt: new Date(now - 90_000_000).toISOString(),
      },
    ],
    nikahProposals: [],
    fatwaQuestions: [
      {
        id: 'fatwa-1',
        askerName: 'মোঃ জুবায়ের হোসেন',
        countryFocus: 'বাংলাদেশ',
        questionText: 'মোবাইল ব্যাংকিং (বিকাশ/নগদ) দিয়ে কি সাদাকায়ে জারিয়া বা যাকাতের টাকা সরাসরি পাঠানো জায়েয?',
        status: 'answered',
        answerText: 'হ্যাঁ, প্রাপক যদি প্রকৃত হকদার হন এবং সম্পূর্ণ অর্থ তার হাতে/অ্যাকাউন্টে পৌঁছে যায় তবে বিকাশ বা নগদের মাধ্যমে যাকাত ও সদকা আদায় করা সম্পূর্ণ সহীহ ও জায়েয। ক্যাশ-আউট খরচসহ পুরো হক প্রাপককে পৌঁছে দেওয়া উত্তম।',
        scholarName: 'মুফতি মিজানুর রহমান আজহারী আল-মাদানী',
        scholarCountry: 'বাংলাদেশ 🇧🇩',
        scholarMadrasa: 'জামিয়া ইসলামিয়া দারুল উলূম, ঢাকা',
        pinned: true,
        createdAt: new Date(now - 86_400_000).toISOString(),
        answeredAt: new Date(now - 72_000_000).toISOString(),
      },
      {
        id: 'fatwa-2',
        askerName: 'খাদিজা আক্তার',
        countryFocus: 'সৌদি আরব',
        questionText: 'ফজরের সুন্নাত নামাজ জামাতের আগে পড়তে না পারলে জামাতের পর পড়া যাবে কি?',
        status: 'answered',
        answerText: 'হ্যাঁ, রাসূলুল্লাহ (সা.) এক সাহাবিকে ফজরের জামাতের পর সুন্নাত আদায় করতে দেখে মৌন সম্মতি দিয়েছেন। সূর্যোদয়ের পর ইশরাকের ওয়াক্তেও পড়ে নেওয়া উত্তম।',
        scholarName: 'শায়খ ড. সালিহ আল-ফাওযান প্রতিনিধি ডেস্ক',
        scholarCountry: 'সৌদি আরব 🇸🇦',
        scholarMadrasa: 'আল-ইফতা একাডেমি, রিয়াদ',
        pinned: false,
        createdAt: new Date(now - 150_000_000).toISOString(),
        answeredAt: new Date(now - 140_000_000).toISOString(),
      },
      {
        id: 'fatwa-3',
        askerName: 'আরিফুল ইসলাম',
        countryFocus: 'মিশর',
        questionText: 'অনলাইনে হালাল ব্যবসার টাকা বছর পূর্ণ হওয়ার আগেই যাকাত দিলে আদায় হবে কি?',
        status: 'answered',
        answerText: 'নিসাব পরিমাণ সম্পদের মালিক থাকলে বছর পূর্ণ হওয়ার আগেই অগ্রিম যাকাত প্রদান করা অধিকাংশ ফুকাহায়ে কিরামের মতে জায়েয ও সওয়াবপূর্ণ।',
        scholarName: 'ড. মুস্তফা আল-আযহারী',
        scholarCountry: 'মিশর 🇪🇬',
        scholarMadrasa: 'আল-আযহার শরীফ ফতোয়া বোর্ড, কায়রো',
        pinned: false,
        createdAt: new Date(now - 240_000_000).toISOString(),
        answeredAt: new Date(now - 220_000_000).toISOString(),
      },
    ],
    qariLeaderboard: buildInitialQariLeaderboard(),
    azanRecordings: [
      {
        id: 'azan-1',
        mosqueName: 'বাইতুল মোকাররম জাতীয় মসজিদ',
        city: 'Dhaka',
        country: 'Bangladesh',
        countryFlag: '🇧🇩',
        muazzinName: 'ক্বারী ইসহাক বিন আব্দুর রহমান',
        prayerName: 'মাগরিব',
        audioUrl: '',
        likes: 642,
        createdAt: new Date(now - 86_400_000).toISOString(),
      },
      {
        id: 'azan-2',
        mosqueName: 'Masjid al-Haram',
        city: 'Makkah',
        country: 'Saudi Arabia',
        countryFlag: '🇸🇦',
        muazzinName: 'Sheikh Ali Ahmad Mulla Style',
        prayerName: 'ইশা',
        audioUrl: '',
        likes: 984,
        createdAt: new Date(now - 120_000_000).toISOString(),
      },
      {
        id: 'azan-3',
        mosqueName: 'Sultan Ahmed (Blue) Mosque',
        city: 'Istanbul',
        country: 'Turkey',
        countryFlag: '🇹🇷',
        muazzinName: 'Hafiz Emre Demir',
        prayerName: 'ফজর',
        audioUrl: '',
        likes: 418,
        createdAt: new Date(now - 64_000_000).toISOString(),
      },
    ],
    kidsStoryLikes: {
      adam: 124,
      nuh: 98,
      ibrahim: 156,
      yusuf: 189,
    },
  };
}

export function registerCommunityHubRoutes(app: Express, dataDir: string) {
  const storePath = path.resolve(dataDir, 'peaceverse-hubs.json');
  let store: CommunityHubStore = createInitialStore();

  try {
    if (fs.existsSync(storePath)) {
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const defaults = createInitialStore();
        store = {
          liveHaramDuas: Array.isArray(parsed.liveHaramDuas) ? parsed.liveHaramDuas : defaults.liveHaramDuas,
          sadaqahCampaigns: Array.isArray(parsed.sadaqahCampaigns) ? parsed.sadaqahCampaigns : defaults.sadaqahCampaigns,
          tilawatContestants: Array.isArray(parsed.tilawatContestants) ? parsed.tilawatContestants : defaults.tilawatContestants,
          nikahProfiles: Array.isArray(parsed.nikahProfiles) ? parsed.nikahProfiles : defaults.nikahProfiles,
          nikahProposals: Array.isArray(parsed.nikahProposals) ? parsed.nikahProposals : [],
          fatwaQuestions: Array.isArray(parsed.fatwaQuestions) ? parsed.fatwaQuestions : defaults.fatwaQuestions,
          qariLeaderboard:
            Array.isArray(parsed.qariLeaderboard) && parsed.qariLeaderboard.length >= 20
              ? parsed.qariLeaderboard
              : defaults.qariLeaderboard,
          azanRecordings: Array.isArray(parsed.azanRecordings) ? parsed.azanRecordings : defaults.azanRecordings,
          kidsStoryLikes:
            parsed.kidsStoryLikes && typeof parsed.kidsStoryLikes === 'object'
              ? { ...defaults.kidsStoryLikes, ...parsed.kidsStoryLikes }
              : defaults.kidsStoryLikes,
        };
      }
    } else {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(storePath, JSON.stringify(store, null, 2), 'utf8');
    }
  } catch (err) {
    console.warn('[CommunityHubs] Failed to load store, using defaults:', err);
  }

  function persist() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${storePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, storePath);
    } catch (err) {
      console.warn('[CommunityHubs] Persist failed:', err);
    }
  }

  // =========================================================================
  // 1. LIVE HARAM (Makkah / Madinah / Al-Aqsa)
  // =========================================================================
  app.get('/api/hubs/live-haram', (req: Request, res: Response) => {
    const channelKey = sanitizeText(req.query.channel, 20) as HaramChannelKey;
    const duas = channelKey && ['makkah', 'madinah', 'alaqsa'].includes(channelKey)
      ? store.liveHaramDuas.filter((d) => d.channelKey === channelKey)
      : store.liveHaramDuas;
    res.json({
      ok: true,
      duas: duas.slice(0, 100),
      streams: {
        makkah: {
          title: 'কাবা শরীফ লাইভ - Makkah Live',
          subtitle: 'Masjid al-Haram · 24/7 Official Saudi Quran TV',
          primaryUrl: 'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=0&rel=0',
          backupUrls: [
            'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=1&rel=0',
            'https://www.youtube.com/embed?listType=search&list=Makkah+Live+Saudi+Quran+TV&autoplay=1',
          ],
          externalUrl: 'https://www.youtube.com/@SaudiQuranTv/live',
        },
        madinah: {
          title: 'মদিনা শরীফ লাইভ - Madinah Live',
          subtitle: 'Masjid an-Nabawi · 24/7 Official Saudi Sunnah TV',
          primaryUrl: 'https://www.youtube.com/embed/live_stream?channel=UCs_7647x-2WbVf0vM398H1w&autoplay=1&mute=0&rel=0',
          backupUrls: [
            'https://www.youtube.com/embed/live_stream?channel=UCs_7647x-2WbVf0vM398H1w&autoplay=1&mute=1&rel=0',
            'https://www.youtube.com/embed?listType=search&list=Madinah+Live+Saudi+Sunnah+TV&autoplay=1',
          ],
          externalUrl: 'https://www.youtube.com/@SaudiSunnahTv/live',
        },
        alaqsa: {
          title: 'আল-আকসা লাইভ',
          subtitle: 'Masjid al-Aqsa · Live Jerusalem Broadcast & Prayers',
          primaryUrl: 'https://www.youtube.com/embed?listType=search&list=Al+Aqsa+Mosque+Live+Broadcast&autoplay=1&mute=0',
          backupUrls: [
            'https://www.youtube.com/embed?listType=search&list=%D8%A8%D8%AB+%D9%85%D8%A8%D8%A7%D8%B4%D8%B1+%D9%85%D9%86+%D8%A7%D9%84%D9%85%D8%B3%D8%AC%D8%AF+%D8%A7%D9%84%D8%A3%D9%82%D8%B5%D9%89&autoplay=1',
            'https://www.youtube.com/embed/live_stream?channel=UCos52azQNBgW63_9uDJoPDA&autoplay=1&mute=0&rel=0',
          ],
          externalUrl: 'https://www.youtube.com/results?search_query=Live+Broadcast+AL-AQSA+mosque&sp=EgJAAQ%253D%253D',
        },
      },
    });
  });

  app.post('/api/hubs/live-haram/dua', (req: Request, res: Response) => {
    const body = req.body || {};
    const channelKey = (['makkah', 'madinah', 'alaqsa'].includes(body.channelKey)
      ? body.channelKey
      : 'makkah') as HaramChannelKey;
    const authorName = sanitizeText(body.authorName, 60) || 'শান্তিপ্রিয় ভাই/বোন';
    const text = sanitizeText(body.text, 500);
    if (!text) {
      return res.status(400).json({ ok: false, error: 'দয়া করে আপনার দোয়া লিখুন।' });
    }
    const item: HaramDuaItem = {
      id: `dua-${crypto.randomUUID().slice(0, 8)}`,
      channelKey,
      authorName,
      text,
      aminCount: 1,
      createdAt: new Date().toISOString(),
    };
    store.liveHaramDuas.unshift(item);
    if (store.liveHaramDuas.length > 200) store.liveHaramDuas.length = 200;
    persist();
    res.json({ ok: true, dua: item });
  });

  app.post('/api/hubs/live-haram/dua/:id/amin', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const target = store.liveHaramDuas.find((d) => d.id === id);
    if (!target) {
      return res.status(404).json({ ok: false, error: 'Dua not found' });
    }
    target.aminCount += 1;
    persist();
    res.json({ ok: true, dua: target });
  });

  // =========================================================================
  // 2. LIVE SADAQAH / DONATE
  // =========================================================================
  app.get('/api/hubs/sadaqah', (_req: Request, res: Response) => {
    res.json({ ok: true, campaigns: store.sadaqahCampaigns });
  });

  app.post('/api/hubs/sadaqah', (req: Request, res: Response) => {
    const b = req.body || {};
    const requesterName = sanitizeText(b.requesterName, 100);
    const purpose = sanitizeText(b.purpose, 400);
    const targetAmount = clampNumber(b.targetAmount, 50, 50_000_000, 0);
    const paymentMethod = b.paymentMethod === 'Nagad' ? 'Nagad' : 'bKash';
    const paymentNumber = sanitizePhone(b.paymentNumber);
    const mediaUrl = sanitizeMediaUrl(b.mediaUrl);
    const mediaType: 'image' | 'video' | 'none' =
      mediaUrl && (b.mediaType === 'video' || b.mediaType === 'image') ? b.mediaType : 'none';

    if (!requesterName || !purpose || targetAmount < 50 || paymentNumber.length < 7) {
      return res.status(400).json({
        ok: false,
        error: 'নাম, উদ্দেশ্য, সঠিক টাকার টার্গেট এবং বিকাশ/নগদ নাম্বার সঠিকভাবে দিন।',
      });
    }

    const item: SadaqahCampaignItem = {
      id: `sad-${crypto.randomUUID().slice(0, 8)}`,
      requesterName,
      purpose,
      mediaUrl,
      mediaType,
      targetAmount,
      raisedAmount: 0,
      donorsCount: 0,
      paymentMethod,
      paymentNumber,
      createdAt: new Date().toISOString(),
    };
    store.sadaqahCampaigns.unshift(item);
    persist();
    res.json({ ok: true, campaign: item });
  });

  app.post('/api/hubs/sadaqah/:id/donate', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const campaign = store.sadaqahCampaigns.find((c) => c.id === id);
    if (!campaign) {
      return res.status(404).json({ ok: false, error: 'Campaign not found' });
    }
    const amount = clampNumber(req.body?.amount, 10, 5_000_000, 0);
    if (amount < 10) {
      return res.status(400).json({ ok: false, error: 'কমপক্ষে ৳১০ দান করুন।' });
    }
    campaign.raisedAmount += amount;
    campaign.donorsCount += 1;
    persist();
    res.json({ ok: true, campaign });
  });

  // =========================================================================
  // 3. LIVE TILAWAT COMPETITION (Friday 9 PM)
  // =========================================================================
  app.get('/api/hubs/tilawat', (_req: Request, res: Response) => {
    const sorted = [...store.tilawatContestants].sort((a, b) => b.votes - a.votes);
    res.json({
      ok: true,
      scheduleLabel: 'প্রতি শুক্রবার রাত ৯টা',
      contestants: sorted,
    });
  });

  app.post('/api/hubs/tilawat', (req: Request, res: Response) => {
    const b = req.body || {};
    const qariName = sanitizeText(b.qariName, 100);
    const surahName = sanitizeText(b.surahName, 120);
    const country = sanitizeText(b.country, 50) || 'বাংলাদেশ 🇧🇩';
    const mediaUrl = sanitizeMediaUrl(b.mediaUrl);
    const mediaType: 'video' | 'audio' | 'live_camera' =
      b.mediaType === 'video' ? 'video' : b.mediaType === 'audio' ? 'audio' : 'live_camera';

    if (!qariName || !surahName) {
      return res.status(400).json({ ok: false, error: 'নাম এবং সূরার নাম আবশ্যক।' });
    }

    const contestant: TilawatContestantItem = {
      id: `til-${crypto.randomUUID().slice(0, 8)}`,
      qariName,
      country,
      surahName,
      mediaUrl,
      mediaType,
      votes: 1,
      aminHearts: 1,
      donatedAmount: 0,
      isLive: true,
      createdAt: new Date().toISOString(),
    };
    store.tilawatContestants.unshift(contestant);
    persist();
    res.json({ ok: true, contestant });
  });

  app.post('/api/hubs/tilawat/:id/vote', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const item = store.tilawatContestants.find((c) => c.id === id);
    if (!item) return res.status(404).json({ ok: false, error: 'Contestant not found' });
    item.votes += 1;
    persist();
    res.json({ ok: true, contestant: item });
  });

  app.post('/api/hubs/tilawat/:id/amin', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const item = store.tilawatContestants.find((c) => c.id === id);
    if (!item) return res.status(404).json({ ok: false, error: 'Contestant not found' });
    item.aminHearts += 1;
    persist();
    res.json({ ok: true, contestant: item });
  });

  app.post('/api/hubs/tilawat/:id/donate', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const item = store.tilawatContestants.find((c) => c.id === id);
    if (!item) return res.status(404).json({ ok: false, error: 'Contestant not found' });
    const amount = clampNumber(req.body?.amount, 10, 1_000_000, 0);
    if (amount < 10) return res.status(400).json({ ok: false, error: 'কমপক্ষে ৳১০ প্রদান করুন।' });
    item.donatedAmount += amount;
    persist();
    res.json({ ok: true, contestant: item });
  });

  // =========================================================================
  // 4. NIKAH — FAMILY MATCHMAKING (Private NID & Guardian-Only Routing)
  // =========================================================================
  function serializePublicNikahProfile(p: NikahPrivateProfileRecord) {
    return {
      id: p.id,
      lookingFor: p.lookingFor,
      candidateName: p.candidateName,
      age: p.age,
      education: p.education,
      profession: p.profession,
      district: p.district,
      bio: p.bio,
      avatarUrl: p.avatarUrl,
      introVideoUrl: p.introVideoUrl,
      videoDurationSec: p.videoDurationSec,
      guardianName: p.guardianName,
      guardianRelation: p.guardianRelation,
      guardianAvatarUrl: p.guardianAvatarUrl,
      verified: Boolean(p.verified && p.nidMediaUrl),
      proposalsCount: p.proposalsCount,
      createdAt: p.createdAt,
      // Explicitly omit nidMediaUrl and guardianPhone for strict privacy protection
    };
  }

  app.get('/api/hubs/nikah', (req: Request, res: Response) => {
    const lookingFor = req.query.lookingFor;
    const list =
      lookingFor === 'groom' || lookingFor === 'bride'
        ? store.nikahProfiles.filter((p) => p.lookingFor === lookingFor)
        : store.nikahProfiles;
    res.json({
      ok: true,
      profiles: list.map(serializePublicNikahProfile),
    });
  });

  app.post('/api/hubs/nikah', (req: Request, res: Response) => {
    const b = req.body || {};
    const lookingFor: 'groom' | 'bride' = b.lookingFor === 'groom' ? 'groom' : 'bride';
    const candidateName = sanitizeText(b.candidateName, 80);
    const age = clampNumber(b.age, 18, 70, 0);
    const education = sanitizeText(b.education, 120);
    const profession = sanitizeText(b.profession, 100);
    const district = sanitizeText(b.district, 60);
    const bio = sanitizeText(b.bio, 400);
    const guardianName = sanitizeText(b.guardianName, 80);
    const guardianRelation = sanitizeText(b.guardianRelation, 40) || 'বাবা / অভিভাবক';
    const guardianPhone = sanitizePhone(b.guardianPhone);
    const avatarUrl = sanitizeMediaUrl(b.avatarUrl) || makeAvatar(candidateName || 'Member', 'be185d');
    const guardianAvatarUrl =
      sanitizeMediaUrl(b.guardianAvatarUrl) || makeAvatar(guardianName || 'Guardian', '16a34a');
    const introVideoUrl = sanitizeMediaUrl(b.introVideoUrl);
    const videoDurationSec = clampNumber(b.videoDurationSec, 1, 60, 25);
    const nidMediaUrl = sanitizeMediaUrl(b.nidMediaUrl);

    if (!candidateName || age < 18 || !education || !profession || !district || !guardianName || guardianPhone.length < 7) {
      return res.status(400).json({
        ok: false,
        error: 'পাত্র/পাত্রী ও অভিভাবকের সব তথ্য এবং মোবাইল নাম্বার সঠিকভাবে পূরণ করুন।',
      });
    }
    if (!nidMediaUrl) {
      return res.status(400).json({
        ok: false,
        error: 'ভুয়া অ্যাকাউন্ট রোধে NID কার্ড আপলোড করা বাধ্যতামূলক।',
      });
    }
    if (videoDurationSec > 35) {
      return res.status(400).json({
        ok: false,
        error: 'পরিবারসহ পরিচয় ভিডিও সর্বোচ্চ ৩০-৩৫ সেকেন্ডের মধ্যে হতে হবে।',
      });
    }

    const record: NikahPrivateProfileRecord = {
      id: `nik-${crypto.randomUUID().slice(0, 8)}`,
      lookingFor,
      candidateName,
      age,
      education,
      profession,
      district,
      bio,
      avatarUrl,
      introVideoUrl,
      videoDurationSec,
      guardianName,
      guardianRelation,
      guardianPhone,
      guardianAvatarUrl,
      nidMediaUrl,
      verified: true,
      proposalsCount: 0,
      createdAt: new Date().toISOString(),
    };
    store.nikahProfiles.unshift(record);
    persist();
    res.json({ ok: true, profile: serializePublicNikahProfile(record) });
  });

  app.post('/api/hubs/nikah/:id/propose', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const profile = store.nikahProfiles.find((p) => p.id === id);
    if (!profile) {
      return res.status(404).json({ ok: false, error: 'Profile not found' });
    }
    const b = req.body || {};
    const senderName = sanitizeText(b.senderName, 80);
    const senderGuardianName = sanitizeText(b.senderGuardianName, 80);
    const senderDistrict = sanitizeText(b.senderDistrict, 60);
    const senderPhone = sanitizePhone(b.senderPhone);
    const message = sanitizeText(b.message, 500);

    if (!senderName || !senderGuardianName || !senderPhone || !message) {
      return res.status(400).json({
        ok: false,
        error: 'প্রস্তাব পাঠাতে আপনার ও আপনার অভিভাবকের নাম, ফোন এবং বার্তা লিখুন।',
      });
    }

    const proposal: NikahProposalItem = {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      targetProfileId: profile.id,
      routedToGuardian: `${profile.guardianName} (${profile.guardianRelation})`,
      senderName,
      senderGuardianName,
      senderDistrict,
      senderPhoneMasked: maskPhone(senderPhone),
      message,
      createdAt: new Date().toISOString(),
    };
    store.nikahProposals.unshift(proposal);
    profile.proposalsCount += 1;
    persist();

    res.json({
      ok: true,
      routedToGuardian: proposal.routedToGuardian,
      proposalsCount: profile.proposalsCount,
      confirmationText: `প্রস্তাবটি সরাসরি অভিভাবক ${profile.guardianName}-এর কাছে পাঠানো হয়েছে। পাত্র/পাত্রীর সাথে কোনো সরাসরি মেসেজ অনুমোদিত নয়।`,
    });
  });

  // =========================================================================
  // 5. LIVE FATWA + WORLD QARI LEADERBOARD (#1..#100)
  // =========================================================================
  app.get('/api/hubs/fatwa', (_req: Request, res: Response) => {
    const pinned = store.fatwaQuestions.find((q) => q.pinned && q.status === 'answered') || null;
    const library = store.fatwaQuestions.filter((q) => q.status === 'answered');
    const pending = store.fatwaQuestions.filter((q) => q.status === 'pending');
    res.json({
      ok: true,
      pinnedQuestion: pinned,
      library,
      pending,
      scholars: [
        {
          id: 'sch-bd',
          countryKey: 'বাংলাদেশ',
          flag: '🇧🇩',
          name: 'মুফতি শায়খ আহমাদুল্লাহ মাদানী',
          madrasa: 'জামিয়া দারুল উলূম মাদানিয়া, ঢাকা',
          topic: 'আধুনিক আর্থিক লেনদেন ও পারিবারিক মাসআলা',
        },
        {
          id: 'sch-sa',
          countryKey: 'সৌদি',
          flag: '🇸🇦',
          name: 'শায়খ ড. আব্দুর রহমান আল-হারবি',
          madrasa: 'মসজিদে নববী ফতোয়া ও কুরআন বিভাগ, মদিনা',
          topic: 'হজ-ওমরাহ, ইবাদত ও আক্বীদা বিষয়ক প্রশ্নোত্তর',
        },
        {
          id: 'sch-eg',
          countryKey: 'মিশর',
          flag: '🇪🇬',
          name: 'ড. মুস্তফা কামাল আল-আযহারী',
          madrasa: 'আল-আযহার বিশ্ববিদ্যালয়, কায়রো',
          topic: 'কুরআন-হাদিসের ফিকহ ও ব্যবসা-বাণিজ্যের হালাল পন্থা',
        },
        {
          id: 'sch-tr',
          countryKey: 'তুরস্ক',
          flag: '🇹🇷',
          name: 'মুফতি ইসমাইল হাক্কি ইস্তাম্বুলি',
          madrasa: 'ফাতিহ দারুল ইফতা কমপ্লেক্স, ইস্তাম্বুল',
          topic: 'যুব সমাজের নৈতিকতা, নিকাহ ও দ্বীনি জীবন',
        },
      ],
    });
  });

  app.post('/api/hubs/fatwa/question', (req: Request, res: Response) => {
    const b = req.body || {};
    const askerName = sanitizeText(b.askerName, 80) || 'প্রশ্নকারী';
    const countryFocus = sanitizeText(b.countryFocus, 40) || 'বাংলাদেশ';
    const questionText = sanitizeText(b.questionText, 600);
    if (!questionText) {
      return res.status(400).json({ ok: false, error: 'অনুগ্রহ করে আপনার প্রশ্ন লিখুন।' });
    }
    const q: FatwaQuestionItem = {
      id: `fatwa-${crypto.randomUUID().slice(0, 8)}`,
      askerName,
      countryFocus,
      questionText,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.fatwaQuestions.unshift(q);
    persist();
    res.json({ ok: true, question: q });
  });

  app.post('/api/hubs/fatwa/answer', (req: Request, res: Response) => {
    const b = req.body || {};
    const questionId = sanitizeText(b.questionId, 60);
    const answerText = sanitizeText(b.answerText, 1200);
    const scholarName = sanitizeText(b.scholarName, 100) || 'উলামায়ে কেরাম বোর্ড';
    const scholarCountry = sanitizeText(b.scholarCountry, 60) || 'বাংলাদেশ 🇧🇩';
    const scholarMadrasa = sanitizeText(b.scholarMadrasa, 120) || 'আন্তর্জাতিক ফতোয়া বোর্ড';
    const pinToTop = Boolean(b.pinToTop);

    const target = store.fatwaQuestions.find((q) => q.id === questionId);
    if (!target || !answerText) {
      return res.status(400).json({ ok: false, error: 'প্রশ্ন এবং উত্তর সঠিকভাবে দিন।' });
    }
    if (pinToTop) {
      store.fatwaQuestions.forEach((item) => {
        item.pinned = false;
      });
    }
    target.status = 'answered';
    target.answerText = answerText;
    target.scholarName = scholarName;
    target.scholarCountry = scholarCountry;
    target.scholarMadrasa = scholarMadrasa;
    target.pinned = pinToTop;
    target.answeredAt = new Date().toISOString();
    persist();
    res.json({ ok: true, question: target });
  });

  app.get('/api/hubs/leaderboard', (_req: Request, res: Response) => {
    const sorted = [...store.qariLeaderboard]
      .sort((a, b) => b.points - a.points)
      .slice(0, 100);
    res.json({ ok: true, entries: sorted });
  });

  app.post('/api/hubs/leaderboard/action', (req: Request, res: Response) => {
    const b = req.body || {};
    const actionType: 'upload_tilawat' | 'daily_tilawat' | 'vote' =
      b.actionType === 'upload_tilawat' || b.actionType === 'daily_tilawat'
        ? b.actionType
        : 'vote';
    const qariName = sanitizeText(b.qariName, 80);
    const targetId = sanitizeText(b.targetId, 60);
    const country = sanitizeText(b.country, 40) || 'Bangladesh';
    const countryFlag = sanitizeText(b.countryFlag, 10) || '🇧🇩';
    const paraCount = clampNumber(b.paraCount, 1, 30, 30);

    const deltaPoints =
      actionType === 'upload_tilawat' ? 120 : actionType === 'daily_tilawat' ? 45 : 25;

    let entry =
      (targetId && store.qariLeaderboard.find((q) => q.id === targetId)) ||
      (qariName &&
        store.qariLeaderboard.find(
          (q) => q.qariName.toLowerCase() === qariName.toLowerCase()
        ));

    if (!entry) {
      if (actionType === 'vote') {
        // Award point to top contender or second place to make leaderboard dynamic
        entry = store.qariLeaderboard[0];
      } else {
        const displayName = qariName || 'Qari Peaceverse Member';
        entry = {
          id: `qari-${crypto.randomUUID().slice(0, 8)}`,
          qariName: displayName,
          country,
          countryFlag,
          paraCount,
          points: 1850,
          avatarUrl: makeAvatar(displayName, '16a34a'),
        };
        store.qariLeaderboard.push(entry);
      }
    }

    entry.points += deltaPoints;
    store.qariLeaderboard.sort((a, b) => b.points - a.points);
    if (store.qariLeaderboard.length > 100) {
      store.qariLeaderboard.length = 100;
    }
    persist();
    res.json({
      ok: true,
      awardedPoints: deltaPoints,
      updatedEntry: entry,
      entries: store.qariLeaderboard,
    });
  });

  // =========================================================================
  // 6. GLOBAL AZAN — LIVE WORLD MAP & COMMUNITY MUZZINS
  // =========================================================================
  app.get('/api/hubs/azan', (_req: Request, res: Response) => {
    const sorted = [...store.azanRecordings].sort((a, b) => b.likes - a.likes);
    res.json({
      ok: true,
      recordings: sorted,
      worldBestMuazzin: sorted[0] || null,
    });
  });

  app.post('/api/hubs/azan', (req: Request, res: Response) => {
    const b = req.body || {};
    const mosqueName = sanitizeText(b.mosqueName, 120);
    const city = sanitizeText(b.city, 60);
    const country = sanitizeText(b.country, 60) || 'Bangladesh';
    const countryFlag = sanitizeText(b.countryFlag, 10) || '🇧🇩';
    const muazzinName = sanitizeText(b.muazzinName, 80);
    const prayerName = sanitizeText(b.prayerName, 30) || 'যোহর';
    const audioUrl = sanitizeMediaUrl(b.audioUrl);

    if (!mosqueName || !city || !muazzinName) {
      return res.status(400).json({
        ok: false,
        error: 'মসজিদের নাম, শহর এবং মুয়াজ্জিনের নাম দিন।',
      });
    }

    const rec: AzanRecordingItem = {
      id: `azan-${crypto.randomUUID().slice(0, 8)}`,
      mosqueName,
      city,
      country,
      countryFlag,
      muazzinName,
      prayerName,
      audioUrl,
      likes: 1,
      createdAt: new Date().toISOString(),
    };
    store.azanRecordings.unshift(rec);
    persist();
    const sorted = [...store.azanRecordings].sort((a, b) => b.likes - a.likes);
    res.json({ ok: true, recording: rec, worldBestMuazzin: sorted[0] || null });
  });

  app.post('/api/hubs/azan/:id/like', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const target = store.azanRecordings.find((r) => r.id === id);
    if (!target) return res.status(404).json({ ok: false, error: 'Recording not found' });
    target.likes += 1;
    persist();
    const sorted = [...store.azanRecordings].sort((a, b) => b.likes - a.likes);
    res.json({ ok: true, recording: target, worldBestMuazzin: sorted[0] || null });
  });

  // =========================================================================
  // 7. KIDS ZONE (বাচ্চাদের জগৎ)
  // =========================================================================
  app.get('/api/hubs/kids', (_req: Request, res: Response) => {
    res.json({ ok: true, storyLikes: store.kidsStoryLikes });
  });

  app.post('/api/hubs/kids/story/:storyId/like', (req: Request, res: Response) => {
    const storyId = sanitizeText(req.params.storyId, 30);
    if (!['adam', 'nuh', 'ibrahim', 'yusuf'].includes(storyId)) {
      return res.status(404).json({ ok: false, error: 'Story not found' });
    }
    store.kidsStoryLikes[storyId] = (store.kidsStoryLikes[storyId] || 0) + 1;
    persist();
    res.json({ ok: true, storyLikes: store.kidsStoryLikes });
  });
}
