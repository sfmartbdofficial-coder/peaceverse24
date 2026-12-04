export interface QuranAyatItem {
  numberInSurah: number;
  globalNumber: number;
  arabic: string;
  banglaTranslit: string;
  banglaMeaning: string;
}

export interface QuranSurahCatalogItem {
  number: number;
  arabicName: string;
  englishName: string;
  banglaName: string;
  ayatsCount: number;
  startGlobalAyah: number;
  level: 'qaida' | 'ampara' | 'full';
  ayats?: QuranAyatItem[];
}

export type ReciterVoiceId = 'mishary' | 'abdulbasit' | 'bd_hujur';

export const RECITER_VOICES: {
  id: ReciterVoiceId;
  label: string;
  subtitle: string;
  cdnPath: string;
  speechRate: number;
}[] = [
  {
    id: 'mishary',
    label: 'Mishary Rashid',
    subtitle: 'মিশারি রশিদ আল-আফাসি',
    cdnPath: 'ar.alafasy',
    speechRate: 1.0,
  },
  {
    id: 'abdulbasit',
    label: 'Abdul Basit',
    subtitle: 'ক্বারী আব্দুল বাসিত (মুরাত্তাল)',
    cdnPath: 'ar.abdulbasitmurattal',
    speechRate: 0.96,
  },
  {
    id: 'bd_hujur',
    label: 'Bangladeshi Hujur',
    subtitle: 'বাংলাদেশি হুজুর (ধীর ও স্পষ্ট মুআল্লিম)',
    cdnPath: 'ar.husarymujawwad',
    speechRate: 0.88,
  },
];

// Built-in Qaida Lessons (Level 1 — For Beginners)
export const QAIDA_LESSONS: QuranSurahCatalogItem[] = [
  {
    number: 1001,
    arabicName: 'حُرُوفُ الهِجَاء',
    englishName: 'Qaida 1: Arabic Alphabet',
    banglaName: 'কায়েদা ১: আরবি হরফ শিক্ষা',
    ayatsCount: 4,
    startGlobalAyah: 1,
    level: 'qaida',
    ayats: [
      {
        numberInSurah: 1,
        globalNumber: 1,
        arabic: 'أَلِفٌ بَاءٌ تَاءٌ ثَاءٌ',
        banglaTranslit: 'আলিফ, বা, তা, ছা',
        banglaMeaning: 'প্রথম ৪টি মৌলিক আরবি হরফ — জিহ্বার আগা ও ঠোঁট থেকে স্পষ্ট উচ্চারণ।',
      },
      {
        numberInSurah: 2,
        globalNumber: 2,
        arabic: 'جِيمٌ حَاءٌ خَاءٌ دَالٌ',
        banglaTranslit: 'জীম, হা (হলকের মধ্যভাগ), খা, দাল',
        banglaMeaning: 'হা (ح) গলার মাঝখান থেকে চাপ দিয়ে হালকা বাতাসসহ উচ্চারণ করতে হয়।',
      },
      {
        numberInSurah: 3,
        globalNumber: 3,
        arabic: 'عَيْنٌ غَيْنٌ قَافٌ كَافٌ',
        banglaTranslit: 'আইন, গাইন, ক্বাফ, কাফ',
        banglaMeaning: 'আইন (ع) গলার মধ্যভাগ এবং ক্বাফ (ق) জিহ্বার গোড়া ওপরের তালুতে লাগিয়ে পড়তে হয়।',
      },
      {
        numberInSurah: 4,
        globalNumber: 4,
        arabic: 'رَبِّ يَسِّرْ وَلَا تُعَسِّرْ',
        banglaTranslit: 'রাব্বি ইয়াসসির ওয়ালা তুআসসির',
        banglaMeaning: 'হে আমার রব, সহজ করে দিন এবং কঠিন করবেন না।',
      },
    ],
  },
  {
    number: 1002,
    arabicName: 'تَدْرِيبُ المَخَارِج',
    englishName: 'Qaida 2: Ha, Ain & Qaf Makhraj',
    banglaName: 'কায়েদা ২: হা, আইন ও ক্বাফ মাখরাজ',
    ayatsCount: 3,
    startGlobalAyah: 1,
    level: 'qaida',
    ayats: [
      {
        numberInSurah: 1,
        globalNumber: 2,
        arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
        banglaTranslit: 'আলহামদু লিল্লাহি রাব্বিল আলামীন',
        banglaMeaning: 'এখানে ح (হা) এবং ع (আইন) গলার মধ্যভাগ থেকে স্পষ্টভাবে উচ্চারণ করুন।',
      },
      {
        numberInSurah: 2,
        globalNumber: 6222,
        arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ',
        banglaTranslit: 'ক্বুল হুয়াল্লাহু আহাদ',
        banglaMeaning: 'শুরুর ق (ক্বাফ) ভারী উচ্চারণ ও শেষের ح (হা) হালকা হলক থেকে পড়ুন।',
      },
      {
        numberInSurah: 3,
        globalNumber: 6231,
        arabic: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ',
        banglaTranslit: 'ক্বুল আউযু বিরাব্বিন নাস',
        banglaMeaning: 'ক্বাফ (ق) ও আইন (ع) এর সঠিক মাখরাজ অনুশীলন।',
      },
    ],
  },
  {
    number: 1003,
    arabicName: 'قَاعِدَةُ المَدّ',
    englishName: 'Qaida 3: Madd (Stretching)',
    banglaName: 'কায়েদা ৩: মাদ্দ বা টেনে পড়া',
    ayatsCount: 3,
    startGlobalAyah: 1,
    level: 'qaida',
    ayats: [
      {
        numberInSurah: 1,
        globalNumber: 3,
        arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
        banglaTranslit: 'আর-রাহমা-নির রাহী-ম',
        banglaMeaning: 'মা- ও হী- অক্ষরে ১ আলিফ থেকে ৩ আলিফ সুন্দরভাবে টেনে পড়ুন।',
      },
      {
        numberInSurah: 2,
        globalNumber: 7,
        arabic: 'وَلَا الضَّالِّينَ',
        banglaTranslit: 'ওয়ালাদ দোআ-ল্লীন',
        banglaMeaning: 'দোআ-ল্লীন শব্দে মাদ্দে লাজিম ৪ থেকে ৬ আলিফ দীর্ঘ টান দিতে হয়।',
      },
      {
        numberInSurah: 3,
        globalNumber: 6205,
        arabic: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ',
        banglaTranslit: 'ইন্না- আ’ত্বইনা-কাল কাওছার',
        banglaMeaning: 'ইন্না- শব্দে মাদ্দে মুনফাসিল ৩ থেকে ৪ আলিফ টেনে পড়ুন।',
      },
    ],
  },
];

// Built-in Offline-Ready Surahs (including Surah Al-Fatiha + key Ampara Surahs)
export const OFFLINE_SURAHS_DATA: Record<number, QuranAyatItem[]> = {
  1: [
    {
      numberInSurah: 1,
      globalNumber: 1,
      arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      banglaTranslit: 'বিসমিল্লা-হির রাহমা-নির রাহীম',
      banglaMeaning: 'পরম করুণাময় অসীম দয়ালু আল্লাহর নামে শুরু করছি।',
    },
    {
      numberInSurah: 2,
      globalNumber: 2,
      arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
      banglaTranslit: 'আলহামদু লিল্লা-হি রাব্বিল আ-লামীন',
      banglaMeaning: 'সকল প্রশংসা জগতসমূহের প্রতিপালক আল্লাহর জন্য।',
    },
    {
      numberInSurah: 3,
      globalNumber: 3,
      arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
      banglaTranslit: 'আর-রাহমা-নির রাহীম',
      banglaMeaning: 'যিনি পরম করুণাময় ও অসীম দয়ালু।',
    },
    {
      numberInSurah: 4,
      globalNumber: 4,
      arabic: 'مَالِكِ يَوْمِ الدِّينِ',
      banglaTranslit: 'মা-লিকি ইয়াওমিদ্দীন',
      banglaMeaning: 'যিনি বিচার দিবসের একমাত্র মালিক।',
    },
    {
      numberInSurah: 5,
      globalNumber: 5,
      arabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
      banglaTranslit: 'ইয়্যা-কা না’বুদু ওয়া ইয়্যা-কা নাসতাঈন',
      banglaMeaning: 'আমরা কেবল আপনারই ইবাদত করি এবং কেবল আপনারই সাহায্য চাই।',
    },
    {
      numberInSurah: 6,
      globalNumber: 6,
      arabic: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ',
      banglaTranslit: 'ইহদিনাস সিরা-তাল মুসতাক্বীম',
      banglaMeaning: 'আমাদেরকে সরল ও সঠিক পথ দেখান।',
    },
    {
      numberInSurah: 7,
      globalNumber: 7,
      arabic: 'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ',
      banglaTranslit: 'সিরা-তাল্লাযীনা আনআমতা আলাইহিম গাইরিল মাগদূবি আলাইহিম ওয়ালাদ দোআ-ল্লীন',
      banglaMeaning: 'সেই সমস্ত লোকের পথ যাদেরকে আপনি নেয়ামত দান করেছেন; তাদের পথ নয় যাদের ওপর গজব পড়েছে এবং যারা পথভ্রষ্ট হয়েছে।',
    },
  ],
  103: [
    {
      numberInSurah: 1,
      globalNumber: 6177,
      arabic: 'وَالْعَصْرِ',
      banglaTranslit: 'ওয়াল আসর',
      banglaMeaning: 'সময়ের কসম।',
    },
    {
      numberInSurah: 2,
      globalNumber: 6178,
      arabic: 'إِنَّ الْإِنسَانَ لَفِي خُسْرٍ',
      banglaTranslit: 'ইন্নাল ইনসা-না লাফী খুসর',
      banglaMeaning: 'নিশ্চয় মানুষ ক্ষতির মধ্যে রয়েছে।',
    },
    {
      numberInSurah: 3,
      globalNumber: 6179,
      arabic: 'إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ',
      banglaTranslit: 'ইল্লাল্লাযীনা আ-মানু ওয়া আমিলুস সা-লিহা-তি ওয়া তাওয়া-সাও বিল হাক্কি ওয়া তাওয়া-সাও বিস সবর',
      banglaMeaning: 'তবে তারা ব্যতীত যারা ঈমান এনেছে, সৎকাজ করেছে এবং পরস্পরকে সত্য ও ধৈর্যের উপদেশ দিয়েছে।',
    },
  ],
  108: [
    {
      numberInSurah: 1,
      globalNumber: 6205,
      arabic: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ',
      banglaTranslit: 'ইন্না- আ’ত্বইনা-কাল কাওছার',
      banglaMeaning: 'নিশ্চয়ই আমি আপনাকে কাওসার (অফুরন্ত কল্যাণ) দান করেছি।',
    },
    {
      numberInSurah: 2,
      globalNumber: 6206,
      arabic: 'فَصَلِّ لِرَبِّكَ وَانْحَرْ',
      banglaTranslit: 'ফাসাল্লি লিরাব্বিকা ওয়ানহার',
      banglaMeaning: 'অতএব আপনার রবের উদ্দেশ্যে সালাত আদায় করুন এবং কুরবানী করুন।',
    },
    {
      numberInSurah: 3,
      globalNumber: 6207,
      arabic: 'إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ',
      banglaTranslit: 'ইন্না শা-নিআকা হুওয়াল আবতার',
      banglaMeaning: 'নিশ্চয় আপনার প্রতি বিদ্বেষ পোষণকারীই নির্বংশ।',
    },
  ],
  112: [
    {
      numberInSurah: 1,
      globalNumber: 6222,
      arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ',
      banglaTranslit: 'ক্বুল হুয়াল্লা-হু আহাদ',
      banglaMeaning: 'বলুন, তিনি আল্লাহ, এক ও অদ্বিতীয়।',
    },
    {
      numberInSurah: 2,
      globalNumber: 6223,
      arabic: 'اللَّهُ الصَّمَدُ',
      banglaTranslit: 'আল্লা-হুস সামাদ',
      banglaMeaning: 'আল্লাহ অমুখাপেক্ষী (সকলে তাঁর মুখাপেক্ষী)।',
    },
    {
      numberInSurah: 3,
      globalNumber: 6224,
      arabic: 'لَمْ يَلِدْ وَلَمْ يُولَدْ',
      banglaTranslit: 'লাম ইয়ালিদ ওয়া লাম ইউলাদ',
      banglaMeaning: 'তিনি কাউকে জন্ম দেননি এবং কারও থেকে জন্ম নেননি।',
    },
    {
      numberInSurah: 4,
      globalNumber: 6225,
      arabic: 'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
      banglaTranslit: 'ওয়া লাম ইয়াকুল্লাহু কুফুওয়ান আহাদ',
      banglaMeaning: 'এবং তাঁর সমতুল্য কেউ নেই।',
    },
  ],
  113: [
    {
      numberInSurah: 1,
      globalNumber: 6226,
      arabic: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ',
      banglaTranslit: 'ক্বুল আউযু বিরাব্বিল ফালাক্ব',
      banglaMeaning: 'বলুন, আমি আশ্রয় চাই ভোরের রবের কাছে।',
    },
    {
      numberInSurah: 2,
      globalNumber: 6227,
      arabic: 'مِن شَرِّ مَا خَلَقَ',
      banglaTranslit: 'মিন শাররি মা- খালাক্ব',
      banglaMeaning: 'তিনি যা সৃষ্টি করেছেন তার অনিষ্ট থেকে।',
    },
    {
      numberInSurah: 3,
      globalNumber: 6228,
      arabic: 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ',
      banglaTranslit: 'ওয়া মিন শাররি গা-সিক্বিন ইযা- ওয়াক্বাব',
      banglaMeaning: 'এবং অন্ধকার রাতের অনিষ্ট থেকে যখন তা গভীর হয়।',
    },
    {
      numberInSurah: 4,
      globalNumber: 6229,
      arabic: 'وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ',
      banglaTranslit: 'ওয়া মিন শাররিন নাফফা-ছা-তি ফিল উক্বাদ',
      banglaMeaning: 'এবং গিঁটে ফুঁকদানকারী জাদুকরদের অনিষ্ট থেকে।',
    },
    {
      numberInSurah: 5,
      globalNumber: 6230,
      arabic: 'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ',
      banglaTranslit: 'ওয়া মিন শাররি হা-সিদিন ইযা- হাসাদ',
      banglaMeaning: 'এবং হিংসুকের অনিষ্ট থেকে যখন সে হিংসা করে।',
    },
  ],
  114: [
    {
      numberInSurah: 1,
      globalNumber: 6231,
      arabic: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ',
      banglaTranslit: 'ক্বুল আউযু বিরাব্বিন না-স',
      banglaMeaning: 'বলুন, আমি আশ্রয় চাই মানুষের রবের কাছে।',
    },
    {
      numberInSurah: 2,
      globalNumber: 6232,
      arabic: 'مَلِكِ النَّاسِ',
      banglaTranslit: 'মালিকিন না-স',
      banglaMeaning: 'মানুষের অধিপতির কাছে।',
    },
    {
      numberInSurah: 3,
      globalNumber: 6233,
      arabic: 'إِلَٰهِ النَّاسِ',
      banglaTranslit: 'ইলা-হিন না-স',
      banglaMeaning: 'মানুষের উপাস্যের কাছে।',
    },
    {
      numberInSurah: 4,
      globalNumber: 6234,
      arabic: 'مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ',
      banglaTranslit: 'মিন শাররিল ওয়াসওয়া-সিল খান্না-স',
      banglaMeaning: 'আত্মগোপনকারী কুমন্ত্রণাদাতার অনিষ্ট থেকে।',
    },
    {
      numberInSurah: 5,
      globalNumber: 6235,
      arabic: 'الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ',
      banglaTranslit: 'আল্লাযী ইউওয়াসউইসু ফী সুদূরিন না-স',
      banglaMeaning: 'যে মানুষের অন্তরে কুমন্ত্রণা দেয়।',
    },
    {
      numberInSurah: 6,
      globalNumber: 6236,
      arabic: 'مِنَ الْجِنَّةِ وَالنَّاسِ',
      banglaTranslit: 'মিনাল জিন্নাতি ওয়ান না-স',
      banglaMeaning: 'জিন এবং মানুষের মধ্য থেকে।',
    },
  ],
};

// Complete 114-Surah Compact Directory [arabicName, englishName, banglaName, ayatsCount]
const RAW_114_SURAHS: [string, string, string, number][] = [
  ['الفاتحة', 'Al-Fatiha', 'সূরা আল-ফাতিহা', 7],
  ['البقرة', 'Al-Baqarah', 'সূরা আল-বাকারা', 286],
  ['آل عمران', 'Ali Imran', 'সূরা আলে ইমরান', 200],
  ['النساء', 'An-Nisa', 'সূরা আন-নিসা', 176],
  ['المائدة', 'Al-Maidah', 'সূরা আল-মায়িদাহ', 120],
  ['الأنعام', 'Al-Anam', 'সূরা আল-আনআম', 165],
  ['الأعراف', 'Al-Araf', 'সূরা আল-আরাফ', 206],
  ['الأنفال', 'Al-Anfal', 'সূরা আল-আনফাল', 75],
  ['التوبة', 'At-Tawbah', 'সূরা আত-তাওবাহ', 129],
  ['يونس', 'Yunus', 'সূরা ইউনুস', 109],
  ['هود', 'Hud', 'সূরা হুদ', 123],
  ['يوسف', 'Yusuf', 'সূরা ইউসুফ', 111],
  ['الرعد', 'Ar-Rad', 'সূরা আর-রাদ', 43],
  ['إبراهيم', 'Ibrahim', 'সূরা ইব্রাহিম', 52],
  ['الحجر', 'Al-Hijr', 'সূরা আল-হিজর', 99],
  ['النحل', 'An-Nahl', 'সূরা আন-নাহল', 128],
  ['الإسراء', 'Al-Isra', 'সূরা বনি ইসরাঈল', 111],
  ['الكهف', 'Al-Kahf', 'সূরা আল-কাহফ', 110],
  ['مريم', 'Maryam', 'সূরা মারইয়াম', 98],
  ['طه', 'Taha', 'সূরা ত্বা-হা', 135],
  ['الأنبياء', 'Al-Anbya', 'সূরা আল-আম্বিয়া', 112],
  ['الحج', 'Al-Hajj', 'সূরা আল-হজ্জ', 78],
  ['المؤمنون', 'Al-Muminun', 'সূরা আল-মুমিনুন', 118],
  ['النور', 'An-Nur', 'সূরা আন-নূর', 64],
  ['الفرقان', 'Al-Furqan', 'সূরা আল-ফুরকান', 77],
  ['الشعراء', 'Ash-Shuara', 'সূরা আশ-শুআরা', 227],
  ['النمل', 'An-Naml', 'সূরা আন-নামল', 93],
  ['القصص', 'Al-Qasas', 'সূরা আল-কাসাস', 88],
  ['العنكبوت', 'Al-Ankabut', 'সূরা আল-আনকাবুত', 69],
  ['الروم', 'Ar-Rum', 'সূরা আর-রূম', 60],
  ['لقمان', 'Luqman', 'সূরা লুকমান', 34],
  ['السجدة', 'As-Sajdah', 'সূরা আস-সাজদাহ', 30],
  ['الأحزاب', 'Al-Ahzab', 'সূরা আল-আহযাব', 73],
  ['سبأ', 'Saba', 'সূরা সাবা', 54],
  ['فاطر', 'Fatir', 'সূরা ফাতির', 45],
  ['يس', 'Ya-Sin', 'সূরা ইয়াসিন', 83],
  ['الصافات', 'As-Saffat', 'সূরা আস-সাফফাত', 182],
  ['ص', 'Sad', 'সূরা ছোয়াদ', 88],
  ['الزمر', 'Az-Zumar', 'সূরা আয-যুমার', 75],
  ['غافر', 'Ghafir', 'সূরা আল-মুমিন', 85],
  ['فصلت', 'Fussilat', 'সূরা হা-মীম সাজদাহ', 54],
  ['الشورى', 'Ash-Shuraa', 'সূরা আশ-শূরা', 53],
  ['الزخرف', 'Az-Zukhruf', 'সূরা আয-যুখরুফ', 89],
  ['الدخان', 'Ad-Dukhan', 'সূরা আদ-দুখান', 59],
  ['الجاثية', 'Al-Jathiyah', 'সূরা আল-জাসিয়াহ', 37],
  ['الأحقاف', 'Al-Ahqaf', 'সূরা আল-আহকাফ', 35],
  ['محمد', 'Muhammad', 'সূরা মুহাম্মদ', 38],
  ['الفتح', 'Al-Fath', 'সূরা আল-ফাতহ', 29],
  ['الحجرات', 'Al-Hujurat', 'সূরা আল-হুজুরাত', 18],
  ['ق', 'Qaf', 'সূরা ক্বাফ', 45],
  ['الذاريات', 'Adh-Dhariyat', 'সূরা আয-যারিয়াত', 60],
  ['الطور', 'At-Tur', 'সূরা আত-তূর', 49],
  ['النجم', 'An-Najm', 'সূরা আন-নাজম', 62],
  ['القمر', 'Al-Qamar', 'সূরা আল-কামার', 55],
  ['الرحمن', 'Ar-Rahman', 'সূরা আর-রহমান', 78],
  ['الواقعة', 'Al-Waqiah', 'সূরা আল-ওয়াকিয়াহ', 96],
  ['الحديد', 'Al-Hadid', 'সূরা আল-হাদীদ', 29],
  ['المجادلة', 'Al-Mujadila', 'সূরা আল-মুজাদালাহ', 22],
  ['الحشر', 'Al-Hashr', 'সূরা আল-হাশর', 24],
  ['الممتحنة', 'Al-Mumtahanah', 'সূরা আল-মুমতাহিনাহ', 13],
  ['الصف', 'As-Saf', 'সূরা আস-সাফ', 14],
  ['الجمعة', 'Al-Jumuah', 'সূরা আল-জুমুআহ', 11],
  ['المنافقون', 'Al-Munafiqun', 'সূরা আল-মুনাফিকুন', 11],
  ['التغابن', 'At-Taghabun', 'সূরা আত-তাগাবুন', 18],
  ['الطلاق', 'At-Talaq', 'সূরা আত-তালাক', 12],
  ['التحريم', 'At-Tahrim', 'সূরা আত-তাহরীম', 12],
  ['الملك', 'Al-Mulk', 'সূরা আল-মুলক', 30],
  ['القلم', 'Al-Qalam', 'সূরা আল-ক্বালাম', 52],
  ['الحاقة', 'Al-Haqqah', 'সূরা আল-হাক্কাহ', 52],
  ['المعارج', 'Al-Maarij', 'সূরা আল-মাআরিজ', 44],
  ['نوح', 'Nuh', 'সূরা নূহ', 28],
  ['الجن', 'Al-Jinn', 'সূরা আল-জিন', 28],
  ['المزمل', 'Al-Muzzammil', 'সূরা আল-মুযযাম্মিল', 20],
  ['المدثر', 'Al-Muddaththir', 'সূরা আল-মুদ্দাসসির', 56],
  ['القيامة', 'Al-Qiyamah', 'সূরা আল-ক্বিয়ামাহ', 40],
  ['الإنسان', 'Al-Insan', 'সূরা আদ-দাহর', 31],
  ['المرسلات', 'Al-Mursalat', 'সূরা আল-মুরসালাত', 50],
  ['النبأ', 'An-Naba', 'সূরা আন-নাবা', 40],
  ['النازعات', 'An-Naziat', 'সূরা আন-নাযিআত', 46],
  ['عبس', 'Abasa', 'সূরা আবাসা', 42],
  ['التكوير', 'At-Takwir', 'সূরা আত-তাকভীর', 29],
  ['الانفطار', 'Al-Infitar', 'সূরা আল-ইনফিতার', 19],
  ['المطففين', 'Al-Mutaffifin', 'সূরা আল-মুতাফফিফীন', 36],
  ['الانشقاق', 'Al-Inshiqaq', 'সূরা আল-ইনশিকাক', 25],
  ['البروج', 'Al-Buruj', 'সূরা আল-বুরূজ', 22],
  ['الطارق', 'At-Tariq', 'সূরা আত-তারিক', 17],
  ['الأعلى', 'Al-Ala', 'সূরা আল-আলা', 19],
  ['الغاشية', 'Al-Ghashiyah', 'সূরা আল-গাশিয়াহ', 26],
  ['الفجر', 'Al-Fajr', 'সূরা আল-ফাজর', 30],
  ['البلد', 'Al-Balad', 'সূরা আল-বালাদ', 20],
  ['الشمس', 'Ash-Shams', 'সূরা আশ-শামস', 15],
  ['الليل', 'Al-Layl', 'সূরা আল-লাইল', 21],
  ['الضحى', 'Ad-Duhaa', 'সূরা আদ-দুহা', 11],
  ['الشرح', 'Ash-Sharh', 'সূরা আল-ইনশিরাহ', 8],
  ['التين', 'At-Tin', 'সূরা আত-তীন', 8],
  ['العلق', 'Al-Alaq', 'সূরা আল-আলাক', 19],
  ['القدر', 'Al-Qadr', 'সূরা আল-কাদর', 5],
  ['البينة', 'Al-Bayyinah', 'সূরা আল-বাইয়্যিনাহ', 8],
  ['الزلزلة', 'Az-Zalzalah', 'সূরা আয-যিলযাল', 8],
  ['العاديات', 'Al-Adiyat', 'সূরা আল-আদিয়াত', 11],
  ['القارعة', 'Al-Qariah', 'সূরা আল-কারিয়াহ', 11],
  ['التكاثر', 'At-Takathur', 'সূরা আত-তাকাসুর', 8],
  ['العصر', 'Al-Asr', 'সূরা আল-আসর', 3],
  ['الهمزة', 'Al-Humazah', 'সূরা আল-হুমাযাহ', 9],
  ['الفيل', 'Al-Fil', 'সূরা আল-ফীল', 5],
  ['قريش', 'Quraysh', 'সূরা কুরাইশ', 4],
  ['الماعون', 'Al-Maun', 'সূরা আল-মাউন', 7],
  ['الكوثر', 'Al-Kawthar', 'সূরা আল-কাওসার', 3],
  ['الكافرون', 'Al-Kafirun', 'সূরা আল-কাফিরুন', 6],
  ['النصر', 'An-Nasr', 'সূরা আন-নাসর', 3],
  ['المسد', 'Al-Masad', 'সূরা আল-লাহাব', 5],
  ['الإخلاص', 'Al-Ikhlas', 'সূরা আল-ইখলাস', 4],
  ['الفلق', 'Al-Falaq', 'সূরা আল-ফালাক', 5],
  ['الناس', 'An-Nas', 'সূরা আন-নাস', 6],
];

export const ALL_114_SURAHS: QuranSurahCatalogItem[] = (() => {
  let cursor = 1;
  return RAW_114_SURAHS.map(([arabicName, englishName, banglaName, ayatsCount], idx) => {
    const number = idx + 1;
    const item: QuranSurahCatalogItem = {
      number,
      arabicName,
      englishName,
      banglaName,
      ayatsCount,
      startGlobalAyah: cursor,
      level: number >= 78 || number === 1 ? 'ampara' : 'full',
      ayats: OFFLINE_SURAHS_DATA[number],
    };
    cursor += ayatsCount;
    return item;
  });
})();

// Level 2 — 37 Small Surahs (Ampara Juz 30: Surah 78..114, plus Surah Al-Fatiha #1 at top for easy start)
export const AMPARA_SURAHS: QuranSurahCatalogItem[] = [
  ALL_114_SURAHS[0], // Surah Al-Fatiha
  ...ALL_114_SURAHS.slice(77), // Surahs 78..114 (37 Surahs)
];

export interface RecitationEvaluationResult {
  score: number;
  spokenText: string;
  wordStatuses: { word: string; status: 'correct' | 'close' | 'wrong' }[];
  missingWords: string[];
  makhrajIssues: string[];
  maddIssue: string | null;
  summaryBangla: string;
}

export function normalizeArabicWord(word: string): string {
  return word
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '') // strip tashkeel, dagger alef, Quranic marks
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = Math.min(prev, dp[j - 1], dp[j]) + 1;
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

export function evaluateQuranRecitation(
  expectedArabic: string,
  spokenRawText: string,
  durationSeconds: number
): RecitationEvaluationResult {
  const expectedDisplayWords = expectedArabic.trim().split(/\s+/).filter(Boolean);
  const expectedNorm = expectedDisplayWords.map(normalizeArabicWord);
  const cleanSpoken = spokenRawText.trim();
  const spokenNorm = cleanSpoken
    .split(/\s+/)
    .map(normalizeArabicWord)
    .filter(Boolean);

  if (!cleanSpoken || spokenNorm.length === 0) {
    // Check if user recited with real mic duration but speech recognition gave empty transcript
    return {
      score: 35,
      spokenText: '',
      wordStatuses: expectedDisplayWords.map((w) => ({ word: w, status: 'wrong' })),
      missingWords: expectedDisplayWords,
      makhrajIssues: ['স্পষ্টভাবে আরবি হরফের মাখরাজ (ح / ع / ق) উচ্চারণ করুন'],
      maddIssue: null,
      summaryBangla: 'কোনো স্পষ্ট তেলাওয়াত শনাক্ত হয়নি — দয়া করে আবার শুনে চেষ্টা করুন।',
    };
  }

  const missingWords: string[] = [];
  const makhrajIssues: string[] = [];
  const wordStatuses: { word: string; status: 'correct' | 'close' | 'wrong' }[] = [];

  let matchedWeight = 0;

  expectedDisplayWords.forEach((origWord, idx) => {
    const exp = expectedNorm[idx];
    if (!exp) {
      wordStatuses.push({ word: origWord, status: 'correct' });
      matchedWeight += 1;
      return;
    }

    let bestScore = 0;
    let bestSpokenWord = '';

    for (const sp of spokenNorm) {
      if (sp === exp) {
        bestScore = 1;
        bestSpokenWord = sp;
        break;
      }
      const dist = levenshtein(exp, sp);
      const maxLen = Math.max(exp.length, sp.length);
      const sim = Math.max(0, 1 - dist / maxLen);
      if (sim > bestScore) {
        bestScore = sim;
        bestSpokenWord = sp;
      }
    }

    // Criteria B: Check Heavy / Throat Makhraj confusion (Ha ح, Ain ع, Qaf ق)
    if (bestScore >= 0.45 && bestScore < 1 && bestSpokenWord) {
      if (exp.includes('ح') && (bestSpokenWord.includes('ه') || !bestSpokenWord.includes('ح'))) {
        makhrajIssues.push(`"${origWord}" শব্দে হরফ ح (হা) গলার মধ্যভাগ থেকে পড়ুন`);
      }
      if (exp.includes('ع') && !bestSpokenWord.includes('ع')) {
        makhrajIssues.push(`"${origWord}" শব্দে হরফ ع (আইন) গভীরভাবে উচ্চারণ করুন`);
      }
      if (exp.includes('ق') && (bestSpokenWord.includes('ك') || !bestSpokenWord.includes('ق'))) {
        makhrajIssues.push(`"${origWord}" শব্দে হরফ ق (ক্বাফ) মোটা করে পড়ুন`);
      }
    }

    if (bestScore >= 0.78) {
      wordStatuses.push({ word: origWord, status: 'correct' });
      matchedWeight += 1;
    } else if (bestScore >= 0.48) {
      wordStatuses.push({ word: origWord, status: 'close' });
      matchedWeight += 0.65;
    } else {
      wordStatuses.push({ word: origWord, status: 'wrong' });
      missingWords.push(origWord);
    }
  });

  // Criteria C: Madd duration analysis
  const expectedMaddMatches = expectedArabic.match(/[اوي]\u0653|[\u0670]|[اوي](?=\s|$)/g) || [];
  const expectedMinDuration = Math.max(1.8, expectedDisplayWords.length * 0.55 + expectedMaddMatches.length * 0.35);
  const expectedMaxDuration = Math.max(9.0, expectedDisplayWords.length * 2.4 + expectedMaddMatches.length * 1.6);

  let maddIssue: string | null = null;
  let maddPenalty = 0;

  if (durationSeconds > 0.5 && spokenNorm.length >= Math.max(1, Math.floor(expectedDisplayWords.length * 0.5))) {
    if (durationSeconds < expectedMinDuration * 0.7) {
      maddIssue = 'মাদ্দ (টান) খুব তাড়াতাড়ি শেষ হয়েছে — দীর্ঘ স্বরবর্ণ অন্তত ১-৩ আলিফ টানুন';
      maddPenalty = 8;
    } else if (durationSeconds > expectedMaxDuration) {
      maddIssue = 'মাদ্দ (টান) প্রয়োজনের চেয়ে বেশি দীর্ঘ হয়েছে — পরিমিত টানে পড়ুন';
      maddPenalty = 6;
    }
  }

  const makhrajPenalty = Math.min(14, makhrajIssues.length * 5);
  const rawPct = (matchedWeight / Math.max(1, expectedDisplayWords.length)) * 100;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawPct - maddPenalty - makhrajPenalty)));

  let summaryBangla = 'মাশাআল্লাহ! আপনার তেলাওয়াত চমৎকার হয়েছে।';
  if (finalScore < 50) {
    summaryBangla = 'এই শব্দটি সঠিক হয়নি — দয়া করে আবার মনোযোগ দিয়ে শুনে চেষ্টা করুন।';
  } else if (finalScore < 90) {
    summaryBangla = 'ভালো হয়েছে! হলুদ চিহ্নিত শব্দগুলো ও মাখরাজ/মাদ্দ আরেকটু ঠিক করুন।';
  }

  return {
    score: finalScore,
    spokenText: cleanSpoken,
    wordStatuses,
    missingWords,
    makhrajIssues: Array.from(new Set(makhrajIssues)).slice(0, 3),
    maddIssue,
    summaryBangla,
  };
}
