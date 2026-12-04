import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { evaluateQuranRecitation } from '../src/data/quranTeacherData';

interface QuranLeaderboardLearner {
  id: string;
  name: string;
  avatarUrl: string;
  peaceCoins: number;
  streakDays: number;
  surahsFinished: number;
  minutesLearned: number;
}

interface QuranTeacherStore {
  weeklyLeaderboard: QuranLeaderboardLearner[];
}

function sanitizeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function makeAvatar(name: string): string {
  return `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=0E5A3D`;
}

function createInitialQuranStore(): QuranTeacherStore {
  return {
    weeklyLeaderboard: [
      {
        id: 'ql-1',
        name: 'আব্দুল্লাহ আল-মাহমুদ',
        avatarUrl: makeAvatar('Abdullah Mahmud'),
        peaceCoins: 420,
        streakDays: 14,
        surahsFinished: 8,
        minutesLearned: 95,
      },
      {
        id: 'ql-2',
        name: 'ফাতিমা বিনতে সাঈদ',
        avatarUrl: makeAvatar('Fatima Saeed'),
        peaceCoins: 350,
        streakDays: 11,
        surahsFinished: 6,
        minutesLearned: 78,
      },
      {
        id: 'ql-3',
        name: 'মোঃ তাওহীদ ইসলাম',
        avatarUrl: makeAvatar('Tawhid Islam'),
        peaceCoins: 290,
        streakDays: 9,
        surahsFinished: 5,
        minutesLearned: 64,
      },
      {
        id: 'ql-4',
        name: 'আয়েশা সিদ্দিকা',
        avatarUrl: makeAvatar('Ayesha Siddika'),
        peaceCoins: 240,
        streakDays: 7,
        surahsFinished: 4,
        minutesLearned: 52,
      },
      {
        id: 'ql-5',
        name: 'যুবায়ের হাসান',
        avatarUrl: makeAvatar('Zubayer Hasan'),
        peaceCoins: 185,
        streakDays: 5,
        surahsFinished: 3,
        minutesLearned: 41,
      },
    ],
  };
}

export function registerQuranTeacherRoutes(app: Express, dataDir: string) {
  const storePath = path.resolve(dataDir, 'peaceverse-quran-teacher.json');
  let store: QuranTeacherStore = createInitialQuranStore();

  try {
    if (fs.existsSync(storePath)) {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (Array.isArray(parsed?.weeklyLeaderboard) && parsed.weeklyLeaderboard.length > 0) {
        store = { weeklyLeaderboard: parsed.weeklyLeaderboard };
      }
    } else {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(storePath, JSON.stringify(store, null, 2), 'utf8');
    }
  } catch {}

  function persist() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${storePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, storePath);
    } catch {}
  }

  app.get('/api/hubs/quran-teacher', (_req: Request, res: Response) => {
    const sorted = [...store.weeklyLeaderboard]
      .sort((a, b) => b.peaceCoins - a.peaceCoins)
      .slice(0, 25);
    res.json({ ok: true, weeklyLeaderboard: sorted });
  });

  app.post('/api/hubs/quran-teacher/progress', (req: Request, res: Response) => {
    const b = req.body || {};
    const userId = sanitizeStr(b.userId, 80) || 'learner-guest';
    const name = sanitizeStr(b.name, 80) || 'Peaceverse Learner';
    const coinsEarned = Math.max(0, Math.min(500, Math.round(Number(b.coinsEarned) || 0)));
    const minutesAdded = Math.max(0, Math.min(180, Number(b.minutesAdded) || 0));
    const surahsFinished = Math.max(0, Math.min(114, Math.round(Number(b.surahsFinished) || 0)));
    const streakDays = Math.max(0, Math.min(3650, Math.round(Number(b.streakDays) || 0)));

    let entry = store.weeklyLeaderboard.find(
      (item) => item.id === userId || item.name.toLowerCase() === name.toLowerCase()
    );

    if (!entry) {
      entry = {
        id: userId,
        name,
        avatarUrl: makeAvatar(name),
        peaceCoins: coinsEarned,
        streakDays,
        surahsFinished,
        minutesLearned: Math.round(minutesAdded),
      };
      store.weeklyLeaderboard.push(entry);
    } else {
      entry.name = name;
      entry.peaceCoins += coinsEarned;
      entry.streakDays = Math.max(entry.streakDays, streakDays);
      entry.surahsFinished = Math.max(entry.surahsFinished, surahsFinished);
      entry.minutesLearned = Math.round(entry.minutesLearned + minutesAdded);
    }

    store.weeklyLeaderboard.sort((a, b) => b.peaceCoins - a.peaceCoins);
    if (store.weeklyLeaderboard.length > 50) store.weeklyLeaderboard.length = 50;
    persist();

    res.json({
      ok: true,
      weeklyLeaderboard: store.weeklyLeaderboard.slice(0, 25),
    });
  });

  // Server AI Tajweed & Recitation Verification (Speech-to-Text + optional Gemini audio analysis)
  app.post('/api/hubs/quran-teacher/evaluate', async (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const expectedArabic = sanitizeStr(b.expectedArabic, 1200);
      let spokenText = sanitizeStr(b.spokenText, 1200);
      const durationSeconds = Math.max(0, Math.min(30, Number(b.durationSeconds) || 0));
      const audioBase64 =
        typeof b.audioBase64 === 'string' && b.audioBase64.length < 4_000_000
          ? b.audioBase64
          : '';
      const audioMimeType = sanitizeStr(b.audioMimeType, 40) || 'audio/webm';

      if (!expectedArabic) {
        return res.status(400).json({ ok: false, error: 'Expected Ayat Arabic text is required.' });
      }

      // If browser STT yielded empty text but recorded audio is available and GEMINI_API_KEY is configured, transcribe & evaluate cleanly server-side
      const geminiKey =
        process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '';
      if (!spokenText && audioBase64 && geminiKey && !geminiKey.includes('YOUR_')) {
        try {
          const ai = new GoogleGenAI({ apiKey: geminiKey });
          const resp = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Listen carefully to the user's Arabic Quran recitation audio and transcribe ONLY the exact Arabic words spoken (no commentary). Expected Ayat for reference context: "${expectedArabic}". If silence/unintelligible, return EMPTY.`,
                  },
                  {
                    inlineData: {
                      mimeType: audioMimeType,
                      data: audioBase64,
                    },
                  },
                ],
              },
            ],
          });
          const transcript = sanitizeStr(resp.text || '', 1000);
          if (transcript && transcript.toUpperCase() !== 'EMPTY') {
            spokenText = transcript;
          }
        } catch (aiErr) {
          console.warn('[QuranTeacher] Gemini fallback skipped:', aiErr);
        }
      }

      const evaluation = evaluateQuranRecitation(expectedArabic, spokenText, durationSeconds);
      return res.json({ ok: true, evaluation });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to evaluate recitation.',
      });
    }
  });
}
