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

export type WordStatus = "unknown" | "fuzzy" | "mastered" | "known";

export interface WordRecord {
  status: WordStatus;
  ease: number; // SM-2 ease factor, default 2.5, min 1.3
  interval: number; // in days, default 0
  reps: number; // consecutive correct count, default 0
  nextReview: string | null; // "YYYY-MM-DD"
  firstKnownDate: string | null; // "YYYY-MM-DD"
  lastReviewed: string | null; // "YYYY-MM-DD"
  reviewCount: number;
  updatedAt: number;
}

export interface DailyQueueData {
  date: string; // "YYYY-MM-DD"
  filter: string; // "all", "polymeaning", etc.
  queue: string[]; // array of word strings
  position: number; // current card index in queue
  reviewCount: number; // count of due review words
  newCount: number; // count of new words
  dailyTarget: number; // target setting, default 20
  completed: boolean; // whether queue is finished
  historyToday: {
    learnedNew: number;
    reviewedDue: number;
    correctCount: number;
    totalAttempts: number;
  };
}

export const VOCAB_RECORDS_KEY = "paper_vocab_records_v1";
export const VOCAB_FAVORITES_KEY = "paper_vocab_favorites_v1";
export const VOCAB_DAILY_QUEUE_KEY = "paper_vocab_daily_queue_v1";
export const VOCAB_POSITION_KEY = "paper_vocab_position_v1";
export const VOCAB_SHUFFLE_KEY = "paper_vocab_shuffle_order_v1";
export const VOCAB_TARGET_KEY = "paper_vocab_target_v1";

/**
 * 格式化本地日期 YYYY-MM-DD
 */
export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 日期加天数计算
 */
export function addDays(dateStr: string, days: number): string {
  const parts = dateStr.split("-").map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 对旧记录做安全平滑升级（补齐 SM-2 字段，不丢弃已有掌握状态）
 */
export function normalizeRecord(r: any, todayStr = getTodayDateStr()): WordRecord {
  const isMastered = r.status === "mastered" || r.status === "known";
  const isFuzzy = r.status === "fuzzy";
  const isUnknown = r.status === "unknown";

  const ease = typeof r.ease === "number" ? Math.max(1.3, r.ease) : 2.5;
  // 老数据如果是 mastered，赋予 reps: 3, interval: 30，确保平滑继承已掌握分类
  const reps = typeof r.reps === "number" ? r.reps : isMastered ? 3 : 0;
  const interval = typeof r.interval === "number" ? r.interval : isMastered ? 30 : isFuzzy ? 1 : 0;
  const nextReview = r.nextReview || (isMastered ? addDays(todayStr, 30) : todayStr);
  const firstKnownDate = r.firstKnownDate || (isMastered ? todayStr : null);
  const lastReviewed = r.lastReviewed || todayStr;

  return {
    status: isMastered ? "mastered" : isFuzzy ? "fuzzy" : isUnknown ? "unknown" : "unknown",
    ease,
    interval,
    reps,
    nextReview,
    firstKnownDate,
    lastReviewed,
    reviewCount: typeof r.reviewCount === "number" ? r.reviewCount : 1,
    updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : Date.now(),
  };
}

/**
 * 严格四分类判断口径（相加恒等于总数）
 * 1. 已掌握 (mastered)：status = 认识/掌握 且 (reps >= 3 或 interval >= 30)
 * 2. 待巩固 (fuzzy)：status = 模糊，或 status = 认识但处于初期阶段 (reps < 3)
 * 3. 未掌握 (unknown)：status = 不认识
 * 4. 待学新词 (unstudied)：无任何评价记录
 */
export function classifyWord(record: WordRecord | undefined): "mastered" | "fuzzy" | "unknown" | "unstudied" {
  if (!record || !record.status) return "unstudied";
  if (record.status === "mastered" || record.status === "known") {
    if (record.reps >= 3 || record.interval >= 30 || record.status === "mastered") {
      return "mastered";
    }
    return "fuzzy";
  }
  if (record.status === "fuzzy") return "fuzzy";
  if (record.status === "unknown") return "unknown";
  return "unstudied";
}

/**
 * SM-2 艾宾浩斯间隔记忆更新算法 (q: 1 不认识, 3 模糊, 5 认识)
 */
export function calculateSM2(
  prevRecord: Partial<WordRecord> | undefined,
  quality: 1 | 3 | 5,
  todayStr: string = getTodayDateStr()
): WordRecord {
  const currentEase = typeof prevRecord?.ease === "number" ? prevRecord.ease : 2.5;
  const currentReps = typeof prevRecord?.reps === "number" ? prevRecord.reps : 0;
  const currentInterval = typeof prevRecord?.interval === "number" ? prevRecord.interval : 0;
  const currentFirstKnown = prevRecord?.firstKnownDate || null;
  const prevReviewCount = prevRecord?.reviewCount || 0;

  let ease = currentEase;
  let reps = currentReps;
  let interval = currentInterval;
  let nextReview = todayStr;
  let firstKnownDate = currentFirstKnown;

  if (quality >= 3) {
    // ease 更新
    ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    ease = Math.max(1.3, ease);
  }

  if (quality === 1) {
    // ❌ 不认识: 间隔归零，当天仍需复习，ease 降低 0.2
    reps = 0;
    interval = 0;
    nextReview = todayStr;
    ease = Math.max(1.3, ease - 0.2);
  } else if (quality === 3) {
    // 🤔 模糊: 间隔减半，最小 1 天，reps 保持
    interval = Math.max(1, Math.floor(interval * 0.5));
    nextReview = addDays(todayStr, interval);
  } else {
    // ✅ 认识: reps 累加，拉长间隔
    reps += 1;
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ease);
    nextReview = addDays(todayStr, interval);
    if (!firstKnownDate) {
      firstKnownDate = todayStr;
    }
  }

  const status: WordStatus = quality === 1 ? "unknown" : quality === 3 ? "fuzzy" : "mastered";

  return {
    status,
    ease: Math.round(ease * 100) / 100,
    interval,
    reps,
    nextReview,
    firstKnownDate,
    lastReviewed: todayStr,
    reviewCount: prevReviewCount + 1,
    updatedAt: Date.now(),
  };
}

/**
 * 获取所有词汇记录（自动平滑迁移）
 */
export function getVocabRecords(): Record<string, WordRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(VOCAB_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const result: Record<string, WordRecord> = {};
    let needsResave = false;

    for (const [w, r] of Object.entries(parsed)) {
      if (r && typeof r === "object") {
        const norm = normalizeRecord(r);
        result[w] = norm;
        if (norm.ease !== (r as any).ease || norm.interval !== (r as any).interval) {
          needsResave = true;
        }
      }
    }

    if (needsResave) {
      localStorage.setItem(VOCAB_RECORDS_KEY, JSON.stringify(result));
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * 保存单个单词的掌握状态与 SM-2 评价
 */
export function saveWordStatus(
  word: string,
  statusOrQuality: WordStatus | 1 | 3 | 5
): WordRecord {
  if (typeof window === "undefined") {
    return {
      status: "mastered",
      ease: 2.5,
      interval: 1,
      reps: 1,
      nextReview: null,
      firstKnownDate: null,
      lastReviewed: null,
      reviewCount: 1,
      updatedAt: Date.now(),
    };
  }

  try {
    const records = getVocabRecords();
    const prev = records[word];
    const todayStr = getTodayDateStr();

    let quality: 1 | 3 | 5 = 5;
    if (typeof statusOrQuality === "number") {
      quality = statusOrQuality;
    } else if (statusOrQuality === "unknown") {
      quality = 1;
    } else if (statusOrQuality === "fuzzy") {
      quality = 3;
    } else {
      quality = 5;
    }

    const updated = calculateSM2(prev, quality, todayStr);
    records[word] = updated;

    localStorage.setItem(VOCAB_RECORDS_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event("vocab-records-changed"));

    // 同步今日去重背词打卡
    try {
      const { syncVocabActivityForToday } = require("./studyTracker");
      if (typeof syncVocabActivityForToday === "function") {
        syncVocabActivityForToday();
      }
    } catch {}

    return updated;
  } catch (e) {
    console.error("Failed to save word status:", e);
    return {
      status: "mastered",
      ease: 2.5,
      interval: 1,
      reps: 1,
      nextReview: null,
      firstKnownDate: null,
      lastReviewed: null,
      reviewCount: 1,
      updatedAt: Date.now(),
    };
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
      const { syncVocabActivityForToday } = require("./studyTracker");
      if (typeof syncVocabActivityForToday === "function") {
        syncVocabActivityForToday();
      }
    } catch {}
  } catch (e) {
    console.error("Failed to reset word status:", e);
  }
}

/**
 * 清空并重置全部词汇学习记录与断点进度
 */
export function clearAllVocabRecords(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(VOCAB_RECORDS_KEY);
    localStorage.removeItem(VOCAB_DAILY_QUEUE_KEY);
    localStorage.removeItem(VOCAB_POSITION_KEY);
    localStorage.removeItem(VOCAB_SHUFFLE_KEY);
    window.dispatchEvent(new Event("vocab-records-changed"));

    try {
      const { syncVocabActivityForToday } = require("./studyTracker");
      if (typeof syncVocabActivityForToday === "function") {
        syncVocabActivityForToday();
      }
    } catch {}
  } catch (e) {
    console.error("Failed to clear vocab records:", e);
  }
}

/**
 * 统计四类词汇数量（已掌握 + 待巩固 + 未掌握 + 待学新词 === 总数）
 */
export function getVocabStats(wordsListOrTotal: VocabWord[] | number): {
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
  let unstudied = 0;

  if (Array.isArray(wordsListOrTotal)) {
    wordsListOrTotal.forEach((w) => {
      const r = records[w.word];
      const cat = classifyWord(r);
      if (cat === "mastered") mastered++;
      else if (cat === "fuzzy") fuzzy++;
      else if (cat === "unknown") unknown++;
      else unstudied++;
    });

    return {
      total: wordsListOrTotal.length,
      mastered,
      fuzzy,
      unknown,
      unstudied,
    };
  }

  // 数字形式备用
  const total = wordsListOrTotal || 1308;
  Object.values(records).forEach((r) => {
    const cat = classifyWord(r);
    if (cat === "mastered") mastered++;
    else if (cat === "fuzzy") fuzzy++;
    else if (cat === "unknown") unknown++;
  });
  unstudied = Math.max(0, total - (mastered + fuzzy + unknown));

  return {
    total,
    mastered,
    fuzzy,
    unknown,
    unstudied,
  };
}

/**
 * 获取今天第一次变为"认识"的去重词汇数
 */
export function getTodayKnownWordCount(todayStr = getTodayDateStr()): number {
  const records = getVocabRecords();
  let count = 0;
  for (const r of Object.values(records)) {
    if (r.firstKnownDate === todayStr) {
      count++;
    }
  }
  return count;
}

/**
 * 每日背词目标读取与设置（默认 20）
 */
export function getVocabTarget(): number {
  if (typeof window === "undefined") return 20;
  try {
    const raw = localStorage.getItem(VOCAB_TARGET_KEY);
    if (raw) {
      const num = parseInt(raw, 10);
      if (!isNaN(num) && num >= 5 && num <= 100) return num;
    }
    // 兼容 studyTracker 的目标
    const goalRaw = localStorage.getItem("paper_study_goal_v1");
    if (goalRaw) {
      const g = JSON.parse(goalRaw);
      if (g.dailyWordGoal) return g.dailyWordGoal;
    }
    return 20;
  } catch {
    return 20;
  }
}

export function saveVocabTarget(target: number): void {
  if (typeof window === "undefined") return;
  try {
    const val = Math.max(5, Math.min(100, target));
    localStorage.setItem(VOCAB_TARGET_KEY, String(val));
    window.dispatchEvent(new Event("vocab-records-changed"));

    // 同步到学习总目标
    try {
      const { saveStudyGoal } = require("./studyTracker");
      if (typeof saveStudyGoal === "function") {
        saveStudyGoal({ dailyWordGoal: val });
      }
    } catch {}
  } catch {}
}

/**
 * 每日任务队列生成与获取
 * 队列结构：到期复习 (nextReview <= 今天，按逾期排序) + 当日新词 (前 N 个未学词)
 */
export function getDailyQueue(
  allWords: VocabWord[],
  filter = "all",
  targetCount = getVocabTarget()
): DailyQueueData {
  const todayStr = getTodayDateStr();

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(VOCAB_DAILY_QUEUE_KEY);
      if (raw) {
        const data: DailyQueueData = JSON.parse(raw);
        // 如果是当天的有效队列，保持主任务队列，避免因筛选切换或空筛选覆盖已存进度
        if (data.date === todayStr && Array.isArray(data.queue) && data.queue.length > 0) {
          return data;
        }
      }
    } catch {}
  }

  // 重新生成今日队列
  const records = getVocabRecords();
  const dueReviewItems: { word: string; nextReview: string }[] = [];
  const unstudiedWords: string[] = [];
  const favList = filter === "favorite" ? getFavoriteWords() : [];

  for (const item of allWords) {
    if (filter === "favorite") {
      if (!favList.includes(item.word)) continue;
    } else if (filter !== "all" && item.category !== filter) {
      continue;
    }
    const r = records[item.word];
    if (r && r.status) {
      if (r.nextReview && r.nextReview <= todayStr) {
        dueReviewItems.push({ word: item.word, nextReview: r.nextReview });
      }
    } else {
      unstudiedWords.push(item.word);
    }
  }

  // 到期复习按 nextReview 升序排序（越逾期越靠前）
  dueReviewItems.sort((a, b) => a.nextReview.localeCompare(b.nextReview));
  const reviewQueue = dueReviewItems.map((d) => d.word);
  const newWordsQueue = unstudiedWords.slice(0, targetCount);

  const fullQueue = [...reviewQueue, ...newWordsQueue];

  const queueData: DailyQueueData = {
    date: todayStr,
    filter,
    queue: fullQueue,
    position: 0,
    reviewCount: reviewQueue.length,
    newCount: newWordsQueue.length,
    dailyTarget: targetCount,
    // 任务是否完成：仅当有词且全部被评价完时才为 true，空队列绝不触发完成
    completed: false,
    historyToday: {
      learnedNew: 0,
      reviewedDue: 0,
      correctCount: 0,
      totalAttempts: 0,
    },
  };

  saveDailyQueue(queueData);
  return queueData;
}

export function saveDailyQueue(queueData: DailyQueueData): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(VOCAB_DAILY_QUEUE_KEY, JSON.stringify(queueData));
    window.dispatchEvent(new Event("vocab-daily-queue-changed"));
  } catch {}
}

/**
 * 推进今日任务队列并处理"不认识重现" (4.3.1)
 */
export function advanceDailyQueue(
  queueData: DailyQueueData,
  quality: 1 | 3 | 5,
  currentWord: string
): DailyQueueData {
  const isCorrect = quality === 5;
  const history = queueData.historyToday || {
    learnedNew: 0,
    reviewedDue: 0,
    correctCount: 0,
    totalAttempts: 0,
  };

  history.totalAttempts += 1;
  if (isCorrect) history.correctCount += 1;

  // 判断是否为到期复习
  if (queueData.position < queueData.reviewCount) {
    history.reviewedDue += 1;
  } else {
    history.learnedNew += 1;
  }

  const newQueue = [...queueData.queue];

  // 4.3.1 当天内的"不认识"重现：把该词排到当前队列后 5 张卡之后或末尾
  if (quality === 1) {
    const insertAt = Math.min(newQueue.length, queueData.position + 5);
    newQueue.splice(insertAt, 0, currentWord);
  }

  const nextPos = queueData.position + 1;
  const updated: DailyQueueData = {
    ...queueData,
    queue: newQueue,
    position: nextPos,
    completed: nextPos >= newQueue.length,
    historyToday: history,
  };

  saveDailyQueue(updated);
  return updated;
}

/**
 * 今日任务完成后追加一组新词 (+N)
 */
export function addMoreNewWordsToQueue(
  queueData: DailyQueueData,
  allWords: VocabWord[],
  count = 20
): DailyQueueData {
  const records = getVocabRecords();
  const queueSet = new Set(queueData.queue);

  const moreNew: string[] = [];
  for (const item of allWords) {
    if (queueData.filter !== "all" && item.category !== queueData.filter) continue;
    if (!records[item.word] && !queueSet.has(item.word)) {
      moreNew.push(item.word);
      if (moreNew.length >= count) break;
    }
  }

  const updated: DailyQueueData = {
    ...queueData,
    queue: [...queueData.queue, ...moreNew],
    newCount: queueData.newCount + moreNew.length,
    completed: false,
  };

  saveDailyQueue(updated);
  return updated;
}

/**
 * 获取自由浏览断点位置 (mode|filter)
 */
export function getVocabPosition(mode: string, filter: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(VOCAB_POSITION_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw);
    const key = `${mode}|${filter}`;
    return typeof map[key] === "number" ? Math.max(0, map[key]) : 0;
  } catch {
    return 0;
  }
}

/**
 * 保存自由浏览断点位置
 */
export function saveVocabPosition(mode: string, filter: string, position: number): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(VOCAB_POSITION_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[`${mode}|${filter}`] = Math.max(0, position);
    localStorage.setItem(VOCAB_POSITION_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * 随机模式乱序持久化（当天刷新不重新洗牌）
 */
export function getShuffledWords(
  words: VocabWord[],
  filter: string,
  forceReshuffle = false
): VocabWord[] {
  if (typeof window === "undefined") return words;
  const todayStr = getTodayDateStr();

  try {
    const raw = localStorage.getItem(VOCAB_SHUFFLE_KEY);
    const cache = raw ? JSON.parse(raw) : {};

    if (!forceReshuffle && cache[filter] && cache[filter].date === todayStr) {
      const order: string[] = cache[filter].words;
      const wordMap = new Map<string, VocabWord>();
      words.forEach((w) => wordMap.set(w.word, w));
      const restored: VocabWord[] = [];
      order.forEach((w) => {
        const item = wordMap.get(w);
        if (item) restored.push(item);
      });
      // 补全可能漏掉的新词
      words.forEach((w) => {
        if (!order.includes(w.word)) restored.push(w);
      });
      if (restored.length === words.length) {
        return restored;
      }
    }

    // 执行洗牌 (Fisher-Yates)
    const shuffled = [...words];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    cache[filter] = {
      date: todayStr,
      words: shuffled.map((w) => w.word),
    };
    localStorage.setItem(VOCAB_SHUFFLE_KEY, JSON.stringify(cache));
    return shuffled;
  } catch {
    return words;
  }
}

/**
 * 收藏夹功能
 */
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

/**
 * 浏览器真人发音
 */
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
