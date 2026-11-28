// Auto-filter profanity, gambling, and non-Halal words in Peaceverse24 Live Chat (English & Bengali)

const BLOCKED_TERMS = [
  // English profanity / abuse / adult / gambling
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'dick',
  'pussy',
  'slut',
  'whore',
  'porn',
  'xxx',
  'sex',
  'nude',
  'naked',
  'gamble',
  'gambling',
  'betting',
  'casino',
  'jackpot',
  'poker',
  'alcohol',
  'vodka',
  'beer',
  'scam',
  // Common Banglish / Bengali abusive & gambling terms
  'magi',
  'khanki',
  'chuda',
  'choda',
  'bokachoda',
  'madarchod',
  'bainchod',
  'haramjada',
  'kuttar baccha',
  'shala',
  'jua',
  'জুয়া',
  'জুয়া',
  'বাজি',
  'মদ',
  'গালি',
  'খানকি',
  'মাগি',
  'চোদা',
  'বোকাচোদা',
  'মাদারচোদ',
  'হারামজাদা',
];

export interface ChatFilterResult {
  allowed: boolean;
  sanitizedText: string;
  flaggedTerm?: string;
}

export function filterHalalChatText(rawText: string): ChatFilterResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { allowed: false, sanitizedText: '' };
  }

  const normalized = trimmed.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isAscii = /^[a-z0-9\s]+$/i.test(term);
    const regex = isAscii
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(escaped, 'i');

    if (regex.test(normalized)) {
      return {
        allowed: false,
        sanitizedText: trimmed.replace(new RegExp(escaped, 'gi'), '***'),
        flaggedTerm: term,
      };
    }
  }

  return {
    allowed: true,
    sanitizedText: trimmed,
  };
}
