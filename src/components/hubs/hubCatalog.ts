import liveKaabaImg from '../../assets/images/card_live_kaaba_1796374993537.jpg';
import sadaqahDonateImg from '../../assets/images/card_sadaqah_donate_1796374996646.jpg';
import tilawatQuranImg from '../../assets/images/card_tilawat_quran_1796374996652.jpg';
import nikahMatchImg from '../../assets/images/card_nikah_match_1796374993987.jpg';
import fatwaScholarImg from '../../assets/images/card_fatwa_scholar_1796374994443.jpg';
import kidsZoneImg from '../../assets/images/card_kids_zone_1796374993216.jpg';

export type HubPageId =
  | 'live_haram'
  | 'sadaqah'
  | 'tilawat'
  | 'nikah'
  | 'fatwa_qari'
  | 'global_azan'
  | 'kids_zone'
  | 'quran_teacher';

export interface HubCardDefinition {
  id: HubPageId;
  title: string;
  subtitle: string;
  image?: string;
  customVisual?: 'global_azan_map' | 'quran_teacher_card';
  accentClass: string;
  titleBgClass: string;
}

export const HUB_CARDS: HubCardDefinition[] = [
  {
    id: 'live_haram',
    title: '24 Hours Live',
    subtitle: 'মক্কা · মদিনা · আল-আকসা',
    image: liveKaabaImg,
    accentClass: 'border-amber-500/40 bg-zinc-950 text-amber-100',
    titleBgClass: 'bg-zinc-950 text-amber-100',
  },
  {
    id: 'sadaqah',
    title: 'Live Sadaqah / Donate',
    subtitle: 'সহায়তা করুন বা নিন',
    image: sadaqahDonateImg,
    accentClass: 'border-emerald-200 bg-white text-zinc-950',
    titleBgClass: 'bg-white text-zinc-950',
  },
  {
    id: 'tilawat',
    title: 'লাইভ তেলাওয়াত প্রতিযোগিতা',
    subtitle: 'প্রতি শুক্রবার রাত ৯টা',
    image: tilawatQuranImg,
    accentClass: 'border-emerald-500/30 bg-emerald-950 text-amber-50',
    titleBgClass: 'bg-emerald-950 text-amber-50',
  },
  {
    id: 'nikah',
    title: 'নিকাহ - ফ্যামিলি সহ পাত্র / পাত্রী খুঁজুন',
    subtitle: 'NID ভেরিফাইড ফ্যামিলি ম্যাচ',
    image: nikahMatchImg,
    accentClass: 'border-rose-200 bg-rose-50/70 text-zinc-950',
    titleBgClass: 'bg-white text-zinc-950',
  },
  {
    id: 'fatwa_qari',
    title: 'লাইভ ফতোয়া + World Qari Leaderboard',
    subtitle: 'দৈনিক আলেম · টপ ১০০ ক্বারী',
    image: fatwaScholarImg,
    accentClass: 'border-emerald-200 bg-white text-zinc-950',
    titleBgClass: 'bg-white text-zinc-950',
  },
  {
    id: 'global_azan',
    title: 'Global Azan - Live World Map',
    subtitle: 'বিশ্বমানচিত্রে লাইভ আজান',
    customVisual: 'global_azan_map',
    accentClass: 'border-amber-500/35 bg-[#061224] text-amber-50',
    titleBgClass: 'bg-[#061224] text-amber-50',
  },
  {
    id: 'kids_zone',
    title: 'বাচ্চাদের জগৎ',
    subtitle: 'নবীদের গল্প · কুইজ · স্টার',
    image: kidsZoneImg,
    accentClass: 'border-sky-200 bg-sky-50 text-zinc-950',
    titleBgClass: 'bg-sky-50 text-zinc-950',
  },
  {
    id: 'quran_teacher',
    title: 'AI Quran Teacher - Learn with AI',
    subtitle: 'শুদ্ধ তেলাওয়াত · মাখরাজ · সার্টিফিকেট',
    customVisual: 'quran_teacher_card',
    accentClass: 'border-[#D4AF37]/60 bg-[#0E5A3D] text-white',
    titleBgClass: 'bg-[#0E5A3D] text-white',
  },
];
