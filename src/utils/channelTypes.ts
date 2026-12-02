import { ChannelTypeId } from '../types';

export interface ChannelTypeOption {
  id: ChannelTypeId;
  titleEn: string;
  titleBn: string;
  badgeLabel: string;
  taglineBn: string;
  blendFeatures: string[];
  categories: string[];
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

export const CHANNEL_TYPE_OPTIONS: ChannelTypeOption[] = [
  {
    id: 'business',
    titleEn: 'Business Channel',
    titleBn: 'বিজনেস চ্যানেল',
    badgeLabel: 'Business',
    taglineBn: 'ব্যবসা, প্রোডাক্ট, শপ প্রমোশন ও ব্র্যান্ড মার্কেটিংয়ের সব সুবিধা',
    blendFeatures: ['Shop Page + WhatsApp', 'Brand Videos (3m+)', 'Promo Shorts (1s–3m)'],
    categories: ['Halal Business & Shop', 'Islamic Brand', 'Food & Restaurant', 'Clothing & Modest Fashion', 'Tech & Services'],
    accentBg: 'bg-emerald-50',
    accentText: 'text-[#16A34A]',
    accentBorder: 'border-emerald-200',
  },
  {
    id: 'creator',
    titleEn: 'Creator Channel',
    titleBn: 'ক্রিয়েটর চ্যানেল',
    badgeLabel: 'Creator',
    taglineBn: 'লং ভিডিও (3m+), শর্টস (1s–3m), লাইভ স্ট্রিম ও গিফট আয়ের চ্যানেল',
    blendFeatures: ['Long Videos (3m+)', 'Peace Shorts (1s–3m)', 'Live Stream & Gifts'],
    categories: ['Video Creator & Vlog', 'Nasheed & Spoken Word', 'Storytelling', 'Lifestyle & Travel', 'Motivation'],
    accentBg: 'bg-red-50',
    accentText: 'text-[#DC2626]',
    accentBorder: 'border-red-200',
  },
  {
    id: 'personal',
    titleEn: 'Personal / Public Figure',
    titleBn: 'পার্সোনাল চ্যানেল',
    badgeLabel: 'Personal',
    taglineBn: 'দৈনন্দিন ভ্লগ, অনুভূতি, ফলোয়ার ও লাইভ আড্ডা একসাথে',
    blendFeatures: ['Personal Feed & Story', 'Daily Shorts (1s–3m)', 'Solo & Group Live'],
    categories: ['Personal Blog', 'Public Figure', 'Daily Life', 'Family & Parenting'],
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    accentBorder: 'border-sky-200',
  },
  {
    id: 'community',
    titleEn: 'Community & Islamic Education',
    titleBn: 'কমিউনিটি ও শিক্ষা',
    badgeLabel: 'Education',
    taglineBn: 'কুরআন, হাদিস, ওয়াজ-মাহফিল, মাদরাসা ও অনলাইন ক্লাস',
    blendFeatures: ['Group Community', 'Lectures & Tafsir (3m+)', 'Reminder Clips (1s–3m)'],
    categories: ['Quran & Tafsir', 'Hadith & Sunnah', 'Islamic Lectures', 'Madrasa & Education', 'Kids Learning'],
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-200',
  },
  {
    id: 'media',
    titleEn: 'Media & News Channel',
    titleBn: 'মিডিয়া ও নিউজ',
    badgeLabel: 'Media',
    taglineBn: 'সংবাদ, পডকাস্ট, ডকুমেন্টারি ও সরাসরি লাইভ সম্প্রচার',
    blendFeatures: ['Breaking Clips (1s–3m)', 'News Reports (3m+)', 'Live Broadcast'],
    categories: ['News & Current Affairs', 'Podcast & Talk Show', 'Documentary', 'Sports & Events'],
    accentBg: 'bg-violet-50',
    accentText: 'text-violet-700',
    accentBorder: 'border-violet-200',
  },
];

export function getChannelTypeOption(id?: ChannelTypeId): ChannelTypeOption {
  return (
    CHANNEL_TYPE_OPTIONS.find((item) => item.id === id) ||
    CHANNEL_TYPE_OPTIONS[1]
  );
}
