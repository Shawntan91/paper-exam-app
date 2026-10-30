export interface VocabWord {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  frequency: number;
  level: string;
  category: "polymeaning" | "academic" | "core";
  exam_years: string;
}

export type WordStatus = "unknown" | "fuzzy" | "mastered";

export interface WordRecord {
  status: WordStatus;
  updatedAt: number;
  reviewCount: number;
}

const VOCAB_RECORDS_KEY = "paper_vocab_records_v1";
const VOCAB_FAVORITES_KEY = "paper_vocab_favorites_v1";

export function getVocabRecords(): Record<string, WordRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(VOCAB_RECORDS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveWordStatus(word: string, status: WordStatus): void {
  if (typeof window === "undefined") return;
  try {
    const records = getVocabRecords();
    const prev = records[word] || { status: "unknown", updatedAt: Date.now(), reviewCount: 0 };
    records[word] = {
      status,
      updatedAt: Date.now(),
      reviewCount: prev.reviewCount + 1,
    };
    localStorage.setItem(VOCAB_RECORDS_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event("vocab-records-changed"));
    try {
      const { recordVocabActivity } = require("./studyTracker");
      recordVocabActivity(1);
    } catch {}
  } catch (e) {
    console.error("Failed to save word status:", e);
  }
}

export function resetWordStatus(word: string): void {
  if (typeof window === "undefined") return;
  try {
    const records = getVocabRecords();
    delete records[word];
    localStorage.setItem(VOCAB_RECORDS_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event("vocab-records-changed"));
    try {
      const { recordVocabActivity } = require("./studyTracker");
      recordVocabActivity(1);
    } catch {}
  } catch (e) {
    console.error("Failed to reset word status:", e);
  }
}

export function clearAllVocabRecords(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(VOCAB_RECORDS_KEY);
    window.dispatchEvent(new Event("vocab-records-changed"));
  } catch (e) {
    console.error("Failed to clear vocab records:", e);
  }
}

export function getVocabStats(totalWords = 1000): {
  total: number;
  mastered: number;
  fuzzy: number;
  unknown: number;
  unstudied: number;
} {
  const records = getVocabRecords();
  let mastered = 0;
  let fuzzy = 0;
  let unknown = 0;

  Object.values(records).forEach((r) => {
    if (r.status === "mastered") mastered++;
    else if (r.status === "fuzzy") fuzzy++;
    else if (r.status === "unknown") unknown++;
  });

  const studied = mastered + fuzzy + unknown;
  const unstudied = Math.max(0, totalWords - studied);

  return {
    total: totalWords,
    mastered,
    fuzzy,
    unknown,
    unstudied,
  };
}

export function getFavoriteWords(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(VOCAB_FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteWord(word: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const favs = new Set(getFavoriteWords());
    let isFav = false;
    if (favs.has(word)) {
      favs.delete(word);
      isFav = false;
    } else {
      favs.add(word);
      isFav = true;
    }
    localStorage.setItem(VOCAB_FAVORITES_KEY, JSON.stringify(Array.from(favs)));
    window.dispatchEvent(new Event("vocab-favorites-changed"));
    return isFav;
  } catch {
    return false;
  }
}

export function speakWord(word: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.warn("TTS error:", e);
  }
}
