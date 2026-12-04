export interface DailyAyatEntry {
  ref: string;
  surahName: string;
  arabic: string;
  english: string;
  bangla: string;
}

export const DAILY_QURAN_AYATS: DailyAyatEntry[] = [
  {
    ref: '2:286',
    surahName: 'Al-Baqarah',
    arabic: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا',
    english: 'Allah does not burden a soul beyond that it can bear.',
    bangla: 'আল্লাহ কাউকে তার সাধ্যের অতিরিক্ত বোঝা চাপিয়ে দেন না।',
  },
  {
    ref: '94:5-6',
    surahName: 'Ash-Sharh',
    arabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
    english: 'Indeed, with hardship comes ease. Indeed, with hardship comes ease.',
    bangla: 'নিশ্চয়ই কষ্টের সাথেই স্বস্তি আছে।',
  },
  {
    ref: '13:28',
    surahName: "Ar-Ra'd",
    arabic: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
    english: 'Verily, in the remembrance of Allah do hearts find rest.',
    bangla: 'জেনে রাখো, আল্লাহর স্মরণেই অন্তর প্রশান্ত হয়।',
  },
  {
    ref: '2:152',
    surahName: 'Al-Baqarah',
    arabic: 'فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ',
    english: 'So remember Me; I will remember you. And be grateful to Me.',
    bangla: 'অতএব তোমরা আমাকে স্মরণ করো, আমিও তোমাদের স্মরণ করবো।',
  },
  {
    ref: '3:139',
    surahName: 'Ali Imran',
    arabic: 'وَلَا تَهِنُوا وَلَا تَحْزَنُوا وَأَنتُمُ الْأَعْلَوْنَ إِن كُنتُم مُّؤْمِنِينَ',
    english: 'Do not weaken and do not grieve; you will be superior if you are believers.',
    bangla: 'তোমরা দুর্বল হয়ো না এবং দুঃখ করো না, যদি তোমরা মুমিন হও তবে তোমরাই বিজয়ী হবে।',
  },
  {
    ref: '65:3',
    surahName: 'At-Talaq',
    arabic: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ',
    english: 'Whoever relies upon Allah — then He is sufficient for him.',
    bangla: 'যে আল্লাহর ওপর ভরসা করে, তার জন্য আল্লাহই যথেষ্ট।',
  },
  {
    ref: '2:153',
    surahName: 'Al-Baqarah',
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
    english: 'Seek help through patience and prayer. Indeed, Allah is with the patient.',
    bangla: 'হে ঈমানদারগণ! ধৈর্য ও নামাজের মাধ্যমে সাহায্য প্রার্থনা করো।',
  },
  {
    ref: '14:7',
    surahName: 'Ibrahim',
    arabic: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ',
    english: 'If you are grateful, I will surely increase you in favor.',
    bangla: 'তোমরা যদি কৃতজ্ঞতা প্রকাশ করো, আমি অবশ্যই তোমাদের নেয়ামত বাড়িয়ে দেবো।',
  },
  {
    ref: '39:53',
    surahName: 'Az-Zumar',
    arabic: 'لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا',
    english: 'Do not despair of the mercy of Allah. Indeed, Allah forgives all sins.',
    bangla: 'তোমরা আল্লাহর রহমত থেকে নিরাশ হয়ো না। নিশ্চয় আল্লাহ সব গুনাহ ক্ষমা করেন।',
  },
  {
    ref: '29:69',
    surahName: 'Al-Ankabut',
    arabic: 'وَالَّذِينَ جَاهَدُوا فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا',
    english: 'And those who strive for Us — We will surely guide them to Our ways.',
    bangla: 'যারা আমার পথে সাধনা করে, আমি অবশ্যই তাদের আমার পথ দেখাবো।',
  },
  {
    ref: '3:173',
    surahName: 'Ali Imran',
    arabic: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
    english: 'Sufficient for us is Allah, and He is the best Disposer of affairs.',
    bangla: 'আমাদের জন্য আল্লাহই যথেষ্ট, আর তিনি কতই না উত্তম কর্মবিধায়ক।',
  },
  {
    ref: '40:60',
    surahName: 'Ghafir',
    arabic: 'ادْعُونِي أَسْتَجِبْ لَكُمْ',
    english: 'Call upon Me; I will respond to you.',
    bangla: 'তোমরা আমাকে ডাকো, আমি তোমাদের ডাকে সাড়া দেবো।',
  },
  {
    ref: '2:45',
    surahName: 'Al-Baqarah',
    arabic: 'وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ',
    english: 'And seek help through patience and prayer.',
    bangla: 'আর তোমরা ধৈর্য ও সালাতের মাধ্যমে সাহায্য চাও।',
  },
  {
    ref: '93:5',
    surahName: 'Ad-Duhaa',
    arabic: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ',
    english: 'And your Lord is going to give you, and you will be satisfied.',
    bangla: 'অচিরেই আপনার রব আপনাকে এতো দেবেন যে আপনি সন্তুষ্ট হয়ে যাবেন।',
  },
  {
    ref: '8:46',
    surahName: 'Al-Anfal',
    arabic: 'وَاصْبِرُوا ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
    english: 'And be patient. Indeed, Allah is with the patient.',
    bangla: 'আর ধৈর্য ধারণ করো, নিশ্চয়ই আল্লাহ ধৈর্যশীলদের সাথে আছেন।',
  },
  {
    ref: '16:97',
    surahName: 'An-Nahl',
    arabic: 'مَنْ عَمِلَ صَالِحًا مِّن ذَكَرٍ أَوْ أُنثَىٰ وَهُوَ مُؤْمِنٌ فَلَنُحْيِيَنَّهُ حَيَاةً طَيِّبَةً',
    english: 'Whoever does righteousness while being a believer — We will surely cause him to live a good life.',
    bangla: 'ঈমানদার হয়ে যে সৎকাজ করবে, আমি তাকে পবিত্র ও প্রশান্ত জীবন দান করবো।',
  },
  {
    ref: '55:13',
    surahName: 'Ar-Rahman',
    arabic: 'فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ',
    english: 'So which of the favors of your Lord would you deny?',
    bangla: 'অতএব তোমরা তোমাদের রবের কোন কোন নেয়ামতকে অস্বীকার করবে?',
  },
  {
    ref: '17:80',
    surahName: 'Al-Isra',
    arabic: 'رَّبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ',
    english: 'My Lord, cause me to enter a sound entrance and exit a sound exit.',
    bangla: 'হে আমার রব! আমাকে সত্য ও কল্যাণের সাথে প্রবেশ করাও ও বের করো।',
  },
  {
    ref: '20:114',
    surahName: 'Ta-Ha',
    arabic: 'رَّبِّ زِدْنِي عِلْمًا',
    english: 'My Lord, increase me in knowledge.',
    bangla: 'হে আমার রব! আমার জ্ঞান বৃদ্ধি করে দাও।',
  },
  {
    ref: '28:24',
    surahName: 'Al-Qasas',
    arabic: 'رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ',
    english: 'My Lord, indeed I am, for whatever good You send down to me, in need.',
    bangla: 'হে আমার রব! আপনি আমার প্রতি যে অনুগ্রহ নাযিল করেন, আমি তার মুখাপেক্ষী।',
  },
  {
    ref: '3:8',
    surahName: 'Ali Imran',
    arabic: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً',
    english: 'Our Lord, let not our hearts deviate after You have guided us and grant us mercy.',
    bangla: 'হে আমাদের রব! হেদায়াত দানের পর আমাদের অন্তরকে বক্র করো না এবং রহমত দান করো।',
  },
  {
    ref: '21:87',
    surahName: 'Al-Anbya',
    arabic: 'لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ',
    english: 'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.',
    bangla: 'আপনি ব্যতীত কোনো উপাস্য নেই, আপনি পবিত্র; নিশ্চয় আমি অন্যায়কারীদের অন্তর্ভুক্ত ছিলাম।',
  },
  {
    ref: '65:2',
    surahName: 'At-Talaq',
    arabic: 'وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا',
    english: 'And whoever fears Allah — He will make for him a way out.',
    bangla: 'যে আল্লাহকে ভয় করে, আল্লাহ তার জন্য উত্তরণের পথ বের করে দেন।',
  },
  {
    ref: '2:186',
    surahName: 'Al-Baqarah',
    arabic: 'وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ',
    english: 'And when My servants ask you concerning Me — indeed I am near.',
    bangla: 'আমার বান্দারা যখন আমার সম্পর্কে জিজ্ঞাসা করে, নিশ্চয়ই আমি নিকটেই আছি।',
  },
  {
    ref: '49:10',
    surahName: 'Al-Hujurat',
    arabic: 'إِنَّمَا الْمُؤْمِنُونَ إِخْوَةٌ فَأَصْلِحُوا بَيْنَ أَخَوَيْكُمْ',
    english: 'The believers are but brothers, so make settlement between your brothers.',
    bangla: 'মুমিনগণ তো পরস্পর ভাই ভাই, অতএব তোমরা তোমাদের ভাইদের মধ্যে মীমাংসা করে দাও।',
  },
  {
    ref: '5:2',
    surahName: 'Al-Maidah',
    arabic: 'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ',
    english: 'And cooperate in righteousness and piety.',
    bangla: 'সৎকর্ম ও তাকওয়ার কাজে একে অপরকে সহযোগিতা করো।',
  },
  {
    ref: '17:23',
    surahName: 'Al-Isra',
    arabic: 'وَبِالْوَالِدَيْنِ إِحْسَانًا',
    english: 'And to parents, good treatment.',
    bangla: 'আর পিতা-মাতার প্রতি উত্তম সদ্ব্যবহার করো।',
  },
  {
    ref: '31:17',
    surahName: 'Luqman',
    arabic: 'يَا بُنَيَّ أَقِمِ الصَّلَاةَ وَأْمُرْ بِالْمَعْرُوفِ وَانْهَ عَنِ الْمُنكَرِ',
    english: 'O my son, establish prayer, enjoin what is right, and forbid what is wrong.',
    bangla: 'হে বৎস! সালাত কায়েম করো, সৎ কাজের আদেশ দাও ও অসৎ কাজ থেকে নিষেধ করো।',
  },
  {
    ref: '103:1-3',
    surahName: 'Al-Asr',
    arabic: 'وَالْعَصْرِ ۝ إِنَّ الْإِنسَانَ لَفِي خُسْرٍ ۝ إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ',
    english: 'By time, indeed mankind is in loss — except those who have believed and done righteous deeds.',
    bangla: 'সময়ের কসম, মানুষ ক্ষতির মধ্যে রয়েছে — তবে তারা নয় যারা ঈমান এনেছে ও সৎকর্ম করেছে।',
  },
  {
    ref: '1:5',
    surahName: 'Al-Fatihah',
    arabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
    english: 'It is You we worship and You we ask for help.',
    bangla: 'আমরা একমাত্র আপনারই ইবাদত করি এবং একমাত্র আপনারই সাহায্য চাই।',
  },
];

export function getDailyAyatForDate(date = new Date()): DailyAyatEntry {
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - start.getTime()) / 86400000);
  const idx = Math.abs(dayOfYear) % DAILY_QURAN_AYATS.length;
  return DAILY_QURAN_AYATS[idx];
}
