"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import Header from "@/components/common/Header";
import {
  VocabWord,
  WordStatus,
  WordRecord,
  DailyQueueData,
  getVocabRecords,
  saveWordStatus,
  getVocabStats,
  getFavoriteWords,
  toggleFavoriteWord,
  speakWord,
  clearAllVocabRecords,
  getDailyQueue,
  saveDailyQueue,
  advanceDailyQueue,
  addMoreNewWordsToQueue,
  getVocabPosition,
  saveVocabPosition,
  getShuffledWords,
  getVocabTarget,
  saveVocabTarget,
  getTodayKnownWordCount,
} from "@/utils/vocabStorage";
import {
  Volume2,
  RotateCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Star,
  Search,
  Filter,
  Sparkles,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Download,
  RotateCcw,
  Trophy,
  SlidersHorizontal,
  Flame,
  Target,
  Settings,
  Shuffle,
  Check,
  Clock,
  ChevronRight,
  HelpCircle,
  Calendar,
} from "lucide-react";

type Mode = "today" | "card" | "spelling" | "list";
type CategoryFilter = "all" | "polymeaning" | "academic" | "core" | "favorite";
type StatusFilter = "all" | "mastered" | "fuzzy" | "unknown" | "unstudied";

export default function VocabPage() {
  // 模式：默认为"今日任务" (今日到期复习 + 每日新词队列)
  const [allWords, setAllWords] = useState<VocabWord[]>([]);
  const [wordsLoading, setWordsLoading] = useState(true);
  const [mode, setMode] = useState<Mode>("today");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 30;

  // 词表映射 Map
  const wordMap = useMemo(() => {
    const map = new Map<string, VocabWord>();
    allWords.forEach((w) => map.set(w.word, w));
    return map;
  }, [allWords]);

  // 各分类词数统计
  const polymeaningCount = useMemo(() => allWords.filter((w) => w.category === "polymeaning").length, [allWords]);
  const academicCount = useMemo(() => allWords.filter((w) => w.category === "academic").length, [allWords]);
  const coreCount = useMemo(() => allWords.filter((w) => w.category === "core").length, [allWords]);

  // LocalStorage 状态同步（初始空状态确保 SSR 与客户端首帧一致）
  const [records, setRecords] = useState<Record<string, WordRecord>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [stats, setStats] = useState({ total: 0, mastered: 0, fuzzy: 0, unknown: 0, unstudied: 0 });
  const [dailyTarget, setDailyTarget] = useState<number>(20);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [newTargetInput, setNewTargetInput] = useState<number>(20);
  const [todayKnownCount, setTodayKnownCount] = useState<number>(0);

  // 今日任务队列状态
  const [dailyQueue, setDailyQueue] = useState<DailyQueueData>({
    date: "",
    filter: "all",
    queue: [],
    position: 0,
    reviewCount: 0,
    newCount: 0,
    dailyTarget: 20,
    completed: false,
    historyToday: { learnedNew: 0, reviewedDue: 0, correctCount: 0, totalAttempts: 0 },
  });

  // 自由卡片模式状态
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isRandomMode, setIsRandomMode] = useState(false);
  const [expandedExamples, setExpandedExamples] = useState<Record<string, boolean>>({});
  const [spellingSource, setSpellingSource] = useState<"today" | "all">("today");

  const toggleExampleExpand = (word: string) => {
    setExpandedExamples((prev) => ({ ...prev, [word]: !prev[word] }));
  };

  // 拼写默写模式状态
  const [spellInput, setSpellInput] = useState("");
  const [spellFeedback, setSpellFeedback] = useState<"idle" | "correct" | "wrong">("idle");
  const spellInputRef = useRef<HTMLInputElement>(null);

  // Toast 提示
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  // 拉取词库 JSON（避免 550KB 词库被打包进客户端主 JS）
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/vocab");
        if (res.ok) {
          const data = await res.json();
          if (active && Array.isArray(data.words)) {
            const words: VocabWord[] = data.words;
            const target = getVocabTarget();
            setAllWords(words);
            setStats(getVocabStats(words));
            setDailyQueue(getDailyQueue(words, "all", target));
          }
        }
      } catch (e) {
        console.error("Failed to fetch vocab", e);
      } finally {
        if (active) setWordsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, categoryFilter, statusFilter, mode]);

  useEffect(() => {
    if (!showTargetModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowTargetModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showTargetModal]);

  // 刷新全站词库记录
  const refreshData = useCallback(() => {
    setRecords(getVocabRecords());
    setFavorites(getFavoriteWords());
    setStats(getVocabStats(allWords));
    setTodayKnownCount(getTodayKnownWordCount());
    const target = getVocabTarget();
    setDailyTarget(target);
    setNewTargetInput(target);
  }, [allWords]);

  // 初始化加载与事件监听
  useEffect(() => {
    refreshData();
    if (allWords.length === 0) return;

    const target = getVocabTarget();
    const queue = getDailyQueue(allWords, categoryFilter, target);
    setDailyQueue(queue);

    const onVocabChange = () => {
      refreshData();
      setDailyQueue((prev) => {
        if (prev.queue.length > 0) return prev;
        return getDailyQueue(allWords, categoryFilter, target);
      });
    };

    window.addEventListener("vocab-records-changed", onVocabChange);
    window.addEventListener("vocab-favorites-changed", refreshData);
    return () => {
      window.removeEventListener("vocab-records-changed", onVocabChange);
      window.removeEventListener("vocab-favorites-changed", refreshData);
    };
  }, [categoryFilter, refreshData, allWords]);

  // 基础分类与筛选单词
  const baseFilteredWords = useMemo(() => {
    return allWords.filter((item) => {
      // 类别筛选
      if (categoryFilter === "favorite") {
        if (!favorites.includes(item.word)) return false;
      } else if (categoryFilter !== "all") {
        if (item.category !== categoryFilter) return false;
      }

      // 掌握状态筛选
      const record = records[item.word];
      if (statusFilter === "unstudied") {
        if (record && record.status) return false;
      } else if (statusFilter === "mastered") {
        if (!record || (record.status !== "mastered" && record.status !== "known")) return false;
      } else if (statusFilter !== "all") {
        if (!record || record.status !== statusFilter) return false;
      }

      // 关键词搜索（仅在词表模式下生效，避免切到默写或刷词卡片模式时因残留关键字导致队列异常）
      if (mode === "list" && searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchWord = item.word.toLowerCase().includes(q);
        const matchMeaning = item.meaning.toLowerCase().includes(q);
        if (!matchWord && !matchMeaning) return false;
      }

      return true;
    });
  }, [allWords, categoryFilter, statusFilter, searchQuery, favorites, records, mode]);

  // 卡片/默写展示列表（默写模式优先使用今日任务队列，支持洗牌顺序持久化）
  const currentCardWords = useMemo(() => {
    if (mode === "spelling" && spellingSource === "today" && dailyQueue.queue.length > 0) {
      const todayWords = dailyQueue.queue
        .map((w) => wordMap.get(w))
        .filter(Boolean) as VocabWord[];
      if (todayWords.length > 0) return todayWords;
    }
    if (isRandomMode && (mode === "card" || mode === "spelling")) {
      return getShuffledWords(baseFilteredWords, categoryFilter);
    }
    return baseFilteredWords;
  }, [baseFilteredWords, isRandomMode, mode, categoryFilter, spellingSource, dailyQueue.queue, wordMap]);

  // 断点恢复：切换模式或筛选时恢复对应断点位置 (5.3)
  useEffect(() => {
    setIsFlipped(false);
    setSpellInput("");
    setSpellFeedback("idle");

    if (allWords.length === 0) return;

    if (mode === "today") {
      // 今日任务队列以全量任务为基准，各筛选标签仅过滤展示视图，不重写清空主队列
      const q = getDailyQueue(allWords, "all", dailyTarget);
      setDailyQueue(q);
    } else if (mode === "card" || mode === "spelling") {
      const saved = getVocabPosition(mode, categoryFilter);
      if (saved >= 0 && saved < currentCardWords.length) {
        setCardIndex(saved);
      } else {
        setCardIndex(0);
      }
    }
  }, [mode, categoryFilter, currentCardWords.length, dailyTarget, allWords]);

  // 断点保存：自由模式下卡片翻页时实时持久化 (5.3)
  useEffect(() => {
    if (mode === "card" || mode === "spelling") {
      saveVocabPosition(mode, categoryFilter, cardIndex);
    }
  }, [cardIndex, mode, categoryFilter]);

  // 当前卡片词对象
  const currentCard: VocabWord | null = useMemo(() => {
    if (mode === "today") {
      if (dailyQueue.completed || dailyQueue.position >= dailyQueue.queue.length) {
        return null;
      }
      if (categoryFilter === "all") {
        const wordStr = dailyQueue.queue[dailyQueue.position];
        return wordMap.get(wordStr) || null;
      }
      // 筛选仅过滤展示视图：在未完成队列中寻找符合筛选条件的下一个词
      const remainingWords = dailyQueue.queue.slice(dailyQueue.position);
      const matchWord = remainingWords.find((w) => {
        if (categoryFilter === "favorite") return favorites.includes(w);
        const obj = wordMap.get(w);
        return obj ? obj.category === categoryFilter : false;
      });
      return matchWord ? wordMap.get(matchWord) || null : null;
    }
    return currentCardWords[cardIndex] || null;
  }, [mode, dailyQueue, currentCardWords, cardIndex, wordMap, categoryFilter, favorites]);

  // 翻转卡片自动发音
  useEffect(() => {
    if ((mode === "today" || mode === "card") && currentCard && isFlipped && autoSpeak) {
      speakWord(currentCard.word);
    }
  }, [mode, currentCard, isFlipped, autoSpeak]);

  // 核心评价处理 (q: 1 不认识, 3 模糊, 5 认识)
  const handleGrade = (quality: 1 | 3 | 5) => {
    if (!currentCard) return;

    // 1. 执行 SM-2 艾宾浩斯更新并持久化
    saveWordStatus(currentCard.word, quality);

    // 2. 根据模式推进
    if (mode === "today") {
      let activeQueue = dailyQueue;
      if (dailyQueue.queue[dailyQueue.position] !== currentCard.word) {
        const targetIdx = dailyQueue.queue.indexOf(currentCard.word, dailyQueue.position);
        if (targetIdx > dailyQueue.position) {
          const newQ = [...dailyQueue.queue];
          const [pulled] = newQ.splice(targetIdx, 1);
          newQ.splice(dailyQueue.position, 0, pulled);
          activeQueue = { ...dailyQueue, queue: newQ };
        }
      }
      const updatedQueue = advanceDailyQueue(activeQueue, quality, currentCard.word);
      setDailyQueue(updatedQueue);
      setIsFlipped(false);
      if (updatedQueue.completed) {
        showToast("🎉 恭喜！今日考研背词任务已达成！");
      }
    } else {
      // 自由卡片模式
      if (cardIndex + 1 < currentCardWords.length) {
        setCardIndex((prev) => prev + 1);
        setIsFlipped(false);
      } else {
        showToast("🎉 本组词汇学习完毕！");
        setIsFlipped(false);
      }
    }
  };

  // 键盘快捷键监听 (空格翻面, 1/2/3 评价, P/V 朗读)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (mode !== "today" && mode !== "card") return;
      if (!currentCard) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === "p" || e.key === "P" || e.key === "v" || e.key === "V") {
        e.preventDefault();
        speakWord(currentCard.word);
      } else if (isFlipped) {
        if (e.key === "1") {
          e.preventDefault();
          handleGrade(1);
        } else if (e.key === "2") {
          e.preventDefault();
          handleGrade(3);
        } else if (e.key === "3") {
          e.preventDefault();
          handleGrade(5);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, currentCard, isFlipped, dailyQueue, cardIndex, currentCardWords.length]);

  // 拼写默写校验
  const handleCheckSpelling = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentCard) return;

    const target = currentCard.word.trim().toLowerCase();
    const input = spellInput.trim().toLowerCase();

    if (input === target) {
      setSpellFeedback("correct");
      speakWord(target);
      // 拼对 = 认识 (q = 5)
      saveWordStatus(currentCard.word, 5);
      setTimeout(() => {
        setSpellInput("");
        setSpellFeedback("idle");
        if (cardIndex + 1 < currentCardWords.length) {
          setCardIndex((prev) => prev + 1);
        } else {
          showToast("🎉 本组拼写测试全部通关！");
        }
        spellInputRef.current?.focus();
      }, 800);
    } else {
      setSpellFeedback("wrong");
      // 拼错 = 不认识 (q = 1)
      saveWordStatus(currentCard.word, 1);
    }
  };

  // 导出单词表
  const handleExport = (type: "anki" | "csv" | "json") => {
    const dataToExport = baseFilteredWords;
    if (dataToExport.length === 0) {
      showToast("当前没有可导出的单词");
      return;
    }

    let blob: Blob;
    let filename: string;

    if (type === "json") {
      blob = new Blob([JSON.stringify(dataToExport, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      filename = `考研英语一真题${allWords.length}核心词.json`;
    } else if (type === "csv") {
      let csv = "\uFEFF单词,音标,词性及释义,真题例句,考察年份,类别\n";
      dataToExport.forEach((w) => {
        const cleanMeaning = `"${w.meaning.replace(/"/g, '""')}"`;
        const cleanExample = `"${w.example.replace(/"/g, '""')}"`;
        csv += `${w.word},"${w.phonetic}",${cleanMeaning},${cleanExample},"${w.exam_years}",${w.category}\n`;
      });
      blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      filename = `考研英语一真题${allWords.length}核心词.csv`;
    } else {
      let anki = "";
      dataToExport.forEach((w) => {
        const front = `${w.word} <br><span style="color:#666">${w.phonetic}</span>`;
        const back = `<b>释义：</b>${w.meaning}<br><br><b>真题例句：</b>${w.example}<br><b>真题年份：</b>${w.exam_years}`;
        anki += `${front}\t${back}\n`;
      });
      blob = new Blob([anki], { type: "text/plain;charset=utf-8" });
      filename = `考研英语一真题${allWords.length}核心词_Anki.txt`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`✅ 已成功导出 ${dataToExport.length} 个单词`);
  };

  // 重置全部学习进度（包含所有新旧进度键）
  const handleResetProgress = () => {
    if (confirm(`确定要彻底清空全部 ${allWords.length} 词的学习进度、每日任务队列与断点记录吗？此操作不可撤销。`)) {
      clearAllVocabRecords();
      setCardIndex(0);
      setIsFlipped(false);
      setDailyQueue(getDailyQueue(allWords, categoryFilter, dailyTarget));
      showToast("学习进度已全部重置归零");
    }
  };

  // 保存每日目标
  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    saveVocabTarget(newTargetInput);
    setDailyTarget(newTargetInput);
    setShowTargetModal(false);
    showToast(`每日新词目标已调整为 ${newTargetInput} 词/天`);
  };

  // 今日任务达成后追加新词
  const handleAddMoreWords = (count = 20) => {
    const updated = addMoreNewWordsToQueue(dailyQueue, allWords, count);
    setDailyQueue(updated);
    setIsFlipped(false);
    showToast(`已追加 ${count} 个新词进入今日任务！`);
  };

  // 上次卡片模式断点
  const savedCardPos = useMemo(() => getVocabPosition("card", categoryFilter), [categoryFilter, mode]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header
        title="在线选择题考试系统"
        subtitle={
          wordsLoading
            ? "2010-2026 考研英语真题核心高频与学术词库加载中..."
            : `2010-2026 考研英语真题 ${allWords.length} 核心高频与学术词库`
        }
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-slate-900/90 text-white text-sm rounded-full shadow-lg backdrop-blur flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
        {/* Banner Card */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 rounded-3xl p-5 sm:p-8 text-white shadow-xl shadow-indigo-900/10 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-blue-100 text-xs font-semibold mb-3">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>艾宾浩斯 SM-2 间隔复习 · 智能断点续背 · 每日精选队列</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                考研真题核心词库 ({wordsLoading ? "加载中..." : `${allWords.length} 词`})
              </h1>
              <p className="text-blue-100 text-xs sm:text-sm mt-2 max-w-2xl leading-relaxed">
                包含{" "}
                <span className="text-amber-300 font-bold">
                  {wordsLoading ? "—" : polymeaningCount} 个熟词僻义
                </span>
                、
                <span className="text-purple-300 font-bold">
                  {wordsLoading ? "—" : academicCount} 个学术翻译考点词
                </span>
                及高频核心真题词汇。每日智能调度到期复习与新学任务。
              </p>
            </div>

            {/* Quick Stats Grid (严格四类统计相加恒等于总词数) */}
            <div className="grid grid-cols-4 gap-2 bg-white/10 backdrop-blur rounded-2xl p-3 sm:p-4 border border-white/15 text-center min-w-[280px]">
              <div>
                <div className="text-lg sm:text-xl font-black text-emerald-300">
                  {wordsLoading ? "—" : stats.mastered}
                </div>
                <div className="text-[10px] sm:text-[11px] text-blue-200 mt-0.5">已掌握</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-black text-amber-300">
                  {wordsLoading ? "—" : stats.fuzzy}
                </div>
                <div className="text-[10px] sm:text-[11px] text-blue-200 mt-0.5">待巩固</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-black text-rose-300">
                  {wordsLoading ? "—" : stats.unknown}
                </div>
                <div className="text-[10px] sm:text-[11px] text-blue-200 mt-0.5">未掌握</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-black text-white">
                  {wordsLoading ? "—" : stats.unstudied}
                </div>
                <div className="text-[10px] sm:text-[11px] text-blue-200 mt-0.5">待学新词</div>
              </div>
            </div>
          </div>

          {/* Progress Bar & Quick Goal Entry */}
          <div className="mt-5 pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <span className="text-blue-200 whitespace-nowrap">整体掌握度:</span>
              <div className="flex-1 h-2 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500 rounded-full"
                  style={{ width: `${(stats.mastered / Math.max(1, allWords.length)) * 100}%` }}
                />
              </div>
              <span className="font-bold text-white font-mono">
                {((stats.mastered / Math.max(1, allWords.length)) * 100).toFixed(1)}%
              </span>
            </div>

            <div className="flex items-center gap-3 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setShowTargetModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold transition"
                title="自定义每日新词背诵量"
              >
                <Target className="w-3.5 h-3.5 text-amber-300" />
                <span>每日目标: {dailyTarget} 词/天</span>
                <Settings className="w-3 h-3 opacity-70" />
              </button>
              <button
                type="button"
                onClick={handleResetProgress}
                className="text-white/60 hover:text-rose-200 text-xs transition"
                title="清空重置"
              >
                重置进度
              </button>
            </div>
          </div>
        </div>

        {/* Top Control Bar: Modes & Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
          {/* Mode Switcher (今日任务 / 自由卡片 / 拼写默写 / 词表) */}
          <div className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex rounded-xl bg-slate-200/80 p-1 text-center shrink-0">
            <button
              onClick={() => setMode("today")}
              className={`px-2 sm:px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "today"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span>今日任务</span>
              {!dailyQueue.completed && dailyQueue.queue.length > 0 && (
                <span
                  title={`今日队列待学 ${Math.max(0, dailyQueue.queue.length - dailyQueue.position)} 词`}
                  className="hidden sm:inline-block ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-100 text-indigo-700 font-mono"
                >
                  待学 {Math.max(0, dailyQueue.queue.length - dailyQueue.position)}
                </span>
              )}
            </button>
            <button
              onClick={() => setMode("card")}
              className={`px-2 sm:px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "card"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" />
              <span>自由卡片</span>
            </button>
            <button
              onClick={() => setMode("spelling")}
              className={`px-2 sm:px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "spelling"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0 text-orange-500" />
              <span>拼写默写</span>
            </button>
            <button
              onClick={() => {
                setMode("list");
                setCategoryFilter("all");
              }}
              className={`px-2 sm:px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "list"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>全部词表 ({wordsLoading ? "…" : allWords.length})</span>
            </button>
          </div>

          {/* Category Filter Pills (熟词僻义、学术概念、核心高频、收藏) */}
          <div className="flex items-center flex-wrap gap-1.5 text-xs w-full sm:w-auto">
            {categoryFilter !== "all" && (
              <button
                onClick={() => setCategoryFilter("all")}
                className="px-2.5 py-1.5 rounded-full font-medium transition whitespace-nowrap shrink-0 bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200"
                title="清除分类筛选，显示全部词汇"
              >
                × 清除筛选
              </button>
            )}
            <button
              onClick={() => setCategoryFilter(categoryFilter === "polymeaning" ? "all" : "polymeaning")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap shrink-0 ${
                categoryFilter === "polymeaning"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
              }`}
            >
              🎯 熟词僻义 ({wordsLoading ? "…" : polymeaningCount})
            </button>
            <button
              onClick={() => setCategoryFilter(categoryFilter === "academic" ? "all" : "academic")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap shrink-0 ${
                categoryFilter === "academic"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100"
              }`}
            >
              🏛️ 学术概念 ({wordsLoading ? "…" : academicCount})
            </button>
            <button
              onClick={() => setCategoryFilter(categoryFilter === "core" ? "all" : "core")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap shrink-0 ${
                categoryFilter === "core"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              🔥 高频核心 ({wordsLoading ? "…" : coreCount})
            </button>
            <button
              onClick={() => setCategoryFilter(categoryFilter === "favorite" ? "all" : "favorite")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap shrink-0 flex items-center gap-1 ${
                categoryFilter === "favorite"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
              }`}
            >
              <Star className="w-3 h-3 fill-current" />
              <span>收藏 ({favorites.length})</span>
            </button>
          </div>
        </div>

        {/* ----------------- MODE 1: 今日任务 (TODAY TASK QUEUE) ----------------- */}
        {mode === "today" && (
          <div className="max-w-xl mx-auto">
            {wordsLoading || (allWords.length > 0 && !dailyQueue.date) ? (
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-8 sm:p-10 min-h-[380px] flex flex-col justify-between animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-28 bg-slate-200 rounded-full" />
                  <div className="h-4 w-24 bg-slate-200 rounded-full" />
                </div>
                <div className="my-auto py-8 flex flex-col items-center gap-4">
                  <div className="h-10 w-48 bg-slate-200 rounded-2xl" />
                  <div className="h-4 w-28 bg-slate-100 rounded-full" />
                  <p className="text-xs text-slate-400 mt-4">正在加载词库并生成今日学习队列…</p>
                </div>
                <div className="h-11 w-full bg-slate-200 rounded-2xl" />
              </div>
            ) : dailyQueue.completed && dailyQueue.queue.length > 0 ? (
              /* 今日任务达成完成态卡片 */
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-8 sm:p-10 text-center animate-in zoom-in-95 duration-200">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/25">
                  <Trophy className="w-8 h-8" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-3">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>今日任务已圆满达成</span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  🎉 考研英语核心词打卡完成！
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
                  艾宾浩斯记忆模型已根据你的掌握表现安排好下次复习周期。保持稳定节奏，每天坚持 20 词！
                </p>

                {/* 学习成果统计 */}
                <div className="grid grid-cols-3 gap-3 my-6 p-4 bg-slate-50 rounded-2xl border border-slate-100 text-center">
                  <div>
                    <div className="text-2xl font-black text-indigo-600 font-mono">
                      {dailyQueue.historyToday?.learnedNew || dailyQueue.newCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">今日新学词</div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-blue-600 font-mono">
                      {dailyQueue.historyToday?.reviewedDue || dailyQueue.reviewCount}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">到期复习词</div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-emerald-600 font-mono">
                      {Math.round(
                        ((dailyQueue.historyToday?.correctCount || 0) /
                          Math.max(1, dailyQueue.historyToday?.totalAttempts || 1)) *
                          100
                      )}%
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">本次识别率</div>
                  </div>
                </div>

                {/* 操作引导 */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    onClick={() => handleAddMoreWords(20)}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm transition shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2"
                  >
                    <Flame className="w-4 h-4 text-amber-300" />
                    <span>再背一组新词 (+20)</span>
                  </button>
                  <button
                    onClick={() => setMode("card")}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2"
                  >
                    <RotateCw className="w-4 h-4 text-slate-500" />
                    <span>自由浏览模式</span>
                  </button>
                  <button
                    onClick={() => setMode("list")}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2"
                  >
                    <BookOpen className="w-4 h-4 text-blue-600" />
                    <span>查阅完整词表</span>
                  </button>
                </div>
              </div>
            ) : !currentCard ? (
              /* 当前筛选下今日任务无待学词 */
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-8 sm:p-10 text-center animate-in zoom-in-95 duration-200">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-500 border border-amber-200 flex items-center justify-center mx-auto mb-4">
                  <Star className="w-7 h-7 fill-current" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold mb-3">
                  <span>筛选提示</span>
                </div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">
                  该筛选下今日任务暂无待学单词
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
                  当前筛选【{categoryFilter === "favorite" ? "已收藏" : categoryFilter === "core" ? "高频核心" : categoryFilter === "polymeaning" ? "熟词僻义" : "学术概念"}】在今日任务中已无待学词。整条任务队列仍有 {Math.max(0, dailyQueue.queue.length - dailyQueue.position)} 词待学习。
                </p>
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition shadow-md shadow-blue-500/20 cursor-pointer"
                  >
                    切回全部继续背词 ({Math.min(dailyQueue.position + 1, dailyQueue.queue.length)} / {dailyQueue.queue.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("list")}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition cursor-pointer"
                  >
                    前往词表模式查看
                  </button>
                </div>
              </div>
            ) : (
              /* 今日任务卡片背诵区 */
              <div>
                {/* 任务进度条与标签 */}
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 font-mono">
                      今日队列: 第 {Math.min(dailyQueue.position + 1, dailyQueue.queue.length)} / 共 {dailyQueue.queue.length} 词
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
                      (今日已背 {todayKnownCount} / 目标 {dailyQueue.dailyTarget} 词)
                    </span>
                    {dailyQueue.position < dailyQueue.reviewCount ? (
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                        到期复习
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        今日新词
                      </span>
                    )}
                    {currentCard.category === "polymeaning" && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        熟词僻义
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setAutoSpeak(!autoSpeak)}
                      className={`text-[11px] flex items-center gap-1 ${
                        autoSpeak ? "text-blue-600 font-semibold" : "text-slate-400"
                      }`}
                      title="翻转卡片时自动朗读发音"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{autoSpeak ? "发音开" : "发音关"}</span>
                    </button>
                    <button
                      onClick={() => toggleFavoriteWord(currentCard.word)}
                      className="p-1 rounded hover:bg-slate-100 transition"
                      title="收藏单词"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          favorites.includes(currentCard.word)
                            ? "text-amber-500 fill-amber-500"
                            : "text-slate-400"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* 单词卡片本体 */}
                <div
                  onClick={() => setIsFlipped(!isFlipped)}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-8 sm:p-10 cursor-pointer select-none transition-all hover:border-indigo-400 min-h-[380px] flex flex-col justify-between relative group"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-400 uppercase tracking-wider font-bold">
                    <span className="whitespace-nowrap shrink-0">考研真题核心词</span>
                    {currentCard.exam_years && (
                      <span
                        className="bg-slate-100 px-2.5 py-0.5 rounded-full text-slate-500 font-normal leading-relaxed break-words"
                        title={`考查年份: ${currentCard.exam_years}`}
                      >
                        考查年份: {currentCard.exam_years}
                      </span>
                    )}
                  </div>

                  {/* 正面: 英文 + 音标 */}
                  {!isFlipped ? (
                    <div className="my-auto text-center py-6">
                      <div className="flex items-center justify-center gap-3">
                        <h2 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
                          {currentCard.word}
                        </h2>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(currentCard.word);
                          }}
                          className="w-10 h-10 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 flex items-center justify-center transition"
                          title="点击发音 (快捷键 P)"
                        >
                          <Volume2 className="w-5 h-5" />
                        </button>
                      </div>
                      <div className="text-slate-400 text-base mt-2 font-mono">
                        {currentCard.phonetic}
                      </div>
                      <div className="text-xs text-slate-400 mt-8 flex items-center justify-center gap-1">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>点击卡片或按空格键翻面查看释义</span>
                      </div>
                    </div>
                  ) : (
                    /* 背面: 释义 + 历年真题例句 */
                    <div className="my-auto py-2 animate-in fade-in zoom-in-95 duration-200">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-bold text-slate-900">{currentCard.word}</span>
                          <span className="text-slate-400 font-mono text-sm">{currentCard.phonetic}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakWord(currentCard.word);
                            }}
                            className="p-1 text-blue-600 hover:text-blue-700"
                            title="朗读"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                        {records[currentCard.word]?.status && (
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                              records[currentCard.word].status === "mastered" || records[currentCard.word].status === "known"
                                ? "bg-emerald-100 text-emerald-800"
                                : records[currentCard.word].status === "fuzzy"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {records[currentCard.word].status === "mastered" || records[currentCard.word].status === "known"
                              ? "已掌握"
                              : records[currentCard.word].status === "fuzzy"
                              ? "待巩固"
                              : "未掌握"}
                          </span>
                        )}
                      </div>

                      <div className="text-base text-slate-800 leading-relaxed font-medium mb-4">
                        {currentCard.meaning}
                      </div>

                      {currentCard.example && (
                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs">
                          <div className="text-slate-400 font-bold mb-1 flex items-center gap-1">
                            <BookOpen className="w-3 h-3 text-blue-600" />
                            <span>真题语境原句:</span>
                          </div>
                          <p className="text-slate-700 leading-relaxed italic">
                            &ldquo;{currentCard.example}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-center text-[11px] text-slate-300">
                    {isFlipped ? "快捷键: 1 不认识 · 2 模糊 · 3 认识" : "考研核心词汇记忆卡"}
                  </div>
                </div>

                {/* 三档评价按钮 (SM-2 调度) */}
                {isFlipped ? (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5">
                    <button
                      onClick={() => handleGrade(1)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                      title="重排至 5 张卡片后再次复习"
                    >
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>不认识 <span className="hidden sm:inline">(1)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade(3)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>模糊 <span className="hidden sm:inline">(2)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade(5)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-md shadow-emerald-600/20"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>认识 <span className="hidden sm:inline">(3)</span></span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-5 text-center">
                    <button
                      onClick={() => setIsFlipped(true)}
                      className="w-full py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>查看释义 (空格键)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ----------------- MODE 2: 自由卡片模式 (FREE FLASHCARD) ----------------- */}
        {mode === "card" && (
          <div className="max-w-xl mx-auto">
            {wordsLoading ? (
              <div className="bg-white rounded-3xl p-10 min-h-[380px] border border-slate-200 flex flex-col items-center justify-center gap-3 animate-pulse">
                <div className="h-9 w-44 bg-slate-200 rounded-2xl" />
                <div className="h-4 w-28 bg-slate-100 rounded-full" />
                <p className="text-xs text-slate-400 mt-2">正在加载词汇卡片…</p>
              </div>
            ) : currentCard ? (
              <div>
                {/* 模式操作栏：断点位置 + 乱序切换 */}
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700 font-mono">
                      当前: {cardIndex + 1} / {currentCardWords.length}
                    </span>
                    {/* 上次断点提醒 */}
                    {savedCardPos > 0 && savedCardPos !== cardIndex && (
                      <button
                        onClick={() => setCardIndex(savedCardPos)}
                        className="text-xs text-blue-600 hover:underline flex items-center gap-0.5"
                      >
                        <span>上次背到 {savedCardPos + 1} 题，继续 →</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsRandomMode(!isRandomMode)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border font-semibold flex items-center gap-1 transition ${
                        isRandomMode
                          ? "bg-purple-50 text-purple-700 border-purple-200"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                      title="当天的乱序只洗牌一次并持久化"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>{isRandomMode ? "随机乱序" : "真题顺序"}</span>
                    </button>
                    <button
                      onClick={() => setAutoSpeak(!autoSpeak)}
                      className={`text-[11px] flex items-center gap-1 ${
                        autoSpeak ? "text-blue-600 font-semibold" : "text-slate-400"
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{autoSpeak ? "开" : "关"}</span>
                    </button>
                  </div>
                </div>

                {/* 卡片主体 */}
                <div
                  onClick={() => setIsFlipped(!isFlipped)}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-8 sm:p-10 cursor-pointer select-none transition-all hover:border-blue-400 min-h-[380px] flex flex-col justify-between relative group"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-widest font-bold">
                    <span>自由背诵模式</span>
                    {currentCard.exam_years && (
                      <span className="bg-slate-100 px-2.5 py-0.5 rounded-full text-slate-500 font-normal">
                        考查年份: {currentCard.exam_years}
                      </span>
                    )}
                  </div>

                  {/* 正面 */}
                  {!isFlipped ? (
                    <div className="my-auto text-center py-6">
                      <div className="flex items-center justify-center gap-3">
                        <h2 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
                          {currentCard.word}
                        </h2>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakWord(currentCard.word);
                          }}
                          className="w-10 h-10 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 flex items-center justify-center transition"
                          title="点击发音 (快捷键 P)"
                        >
                          <Volume2 className="w-5 h-5" />
                        </button>
                      </div>
                      <div className="text-slate-400 text-base mt-2 font-mono">
                        {currentCard.phonetic}
                      </div>
                      <div className="text-xs text-slate-400 mt-8 flex items-center justify-center gap-1">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>点击卡片或空格键翻看释义</span>
                      </div>
                    </div>
                  ) : (
                    /* 背面 */
                    <div className="my-auto py-2 animate-in fade-in zoom-in-95 duration-200">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-bold text-slate-900">{currentCard.word}</span>
                          <span className="text-slate-400 font-mono text-sm">{currentCard.phonetic}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakWord(currentCard.word);
                            }}
                            className="p-1 text-blue-600 hover:text-blue-700"
                            title="朗读"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                        {records[currentCard.word]?.status && (
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                              records[currentCard.word].status === "mastered" || records[currentCard.word].status === "known"
                                ? "bg-emerald-100 text-emerald-800"
                                : records[currentCard.word].status === "fuzzy"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {records[currentCard.word].status === "mastered" || records[currentCard.word].status === "known"
                              ? "已掌握"
                              : records[currentCard.word].status === "fuzzy"
                              ? "模糊"
                              : "未掌握"}
                          </span>
                        )}
                      </div>

                      <div className="text-base text-slate-800 leading-relaxed font-medium mb-4">
                        {currentCard.meaning}
                      </div>

                      {currentCard.example && (
                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs">
                          <div className="text-slate-400 font-bold mb-1 flex items-center gap-1">
                            <BookOpen className="w-3 h-3 text-blue-600" />
                            <span>历年考场真题例句:</span>
                          </div>
                          <p className="text-slate-700 leading-relaxed italic">
                            &ldquo;{currentCard.example}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-center text-[11px] text-slate-300">
                    {isFlipped ? "快捷键: 1 不认识 · 2 模糊 · 3 认识" : "考研词汇自由记忆卡"}
                  </div>
                </div>

                {/* 翻开评价 / 翻面与前后导航 */}
                {isFlipped ? (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5">
                    <button
                      onClick={() => handleGrade(1)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                    >
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>不认识 <span className="hidden sm:inline">(1)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade(3)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>模糊 <span className="hidden sm:inline">(2)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade(5)}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-md shadow-emerald-600/20"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>认识 <span className="hidden sm:inline">(3)</span></span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 mt-5">
                    <button
                      onClick={() => {
                        if (cardIndex > 0) {
                          setCardIndex((prev) => prev - 1);
                          setIsFlipped(false);
                        }
                      }}
                      disabled={cardIndex === 0}
                      className="flex-1 py-3 px-4 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>上一词</span>
                    </button>
                    <button
                      onClick={() => setIsFlipped(true)}
                      className="flex-1 py-3 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>查看释义</span>
                    </button>
                    <button
                      onClick={() => {
                        if (cardIndex + 1 < currentCardWords.length) {
                          setCardIndex((prev) => prev + 1);
                          setIsFlipped(false);
                        }
                      }}
                      disabled={cardIndex + 1 >= currentCardWords.length}
                      className="flex-1 py-3 px-4 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <span>下一词</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
                <Trophy className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-800">当前分类下暂无单词</h3>
                <p className="text-xs text-slate-400 mt-1">请尝试切换顶部的分类过滤器</p>
                <button
                  onClick={() => {
                    setCategoryFilter("all");
                    setStatusFilter("all");
                    setSearchQuery("");
                  }}
                  className="mt-4 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                >
                  重置筛选
                </button>
              </div>
            )}
          </div>
        )}

        {/* ----------------- MODE 3: 拼写默写测试 (SPELLING TEST) ----------------- */}
        {mode === "spelling" && (
          <div className="max-w-xl mx-auto">
            {/* 默写词库队列切换 */}
            {dailyQueue.queue.length > 0 && (
              <div className="flex items-center justify-center gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setSpellingSource("today");
                    setCardIndex(0);
                    setSpellFeedback("idle");
                    setSpellInput("");
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    spellingSource === "today"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  📅 今日任务词 ({dailyQueue.queue.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpellingSource("all");
                    setCardIndex(0);
                    setSpellFeedback("idle");
                    setSpellInput("");
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    spellingSource === "all"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  📚 分类词库 ({baseFilteredWords.length})
                </button>
              </div>
            )}

            {wordsLoading ? (
              <div className="bg-white rounded-3xl p-10 min-h-[340px] border border-slate-200 flex flex-col items-center justify-center gap-3 animate-pulse">
                <div className="h-7 w-48 bg-slate-200 rounded-xl" />
                <div className="h-12 w-full max-w-xs bg-slate-100 rounded-2xl" />
                <p className="text-xs text-slate-400">正在加载默写词库…</p>
              </div>
            ) : currentCard ? (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 p-8 sm:p-10">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-6">
                  <span className="font-mono">
                    测试进度: {cardIndex + 1} / {currentCardWords.length}
                  </span>
                  <span className="font-mono">{currentCard.phonetic}</span>
                </div>

                <div className="text-center mb-6">
                  <div className="text-xs font-bold text-slate-400 uppercase mb-2">
                    根据中文释义默写英文单词
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 leading-relaxed">
                    {currentCard.meaning}
                  </h3>
                </div>

                {/* 真题例句填空提示 */}
                {currentCard.example && (
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs text-slate-600 mb-6 leading-relaxed">
                    <span className="font-bold text-slate-400 block mb-1">真题例句填空:</span>
                    {currentCard.example.replace(
                      new RegExp(`\\b${currentCard.word}\\b`, "gi"),
                      "___________"
                    )}
                  </div>
                )}

                {/* 拼写输入表单 */}
                <form onSubmit={handleCheckSpelling} className="space-y-4">
                  <div className="relative">
                    <input
                      ref={spellInputRef}
                      type="text"
                      autoFocus
                      value={spellInput}
                      onChange={(e) => {
                        setSpellInput(e.target.value);
                        setSpellFeedback("idle");
                      }}
                      placeholder="在此键入英文单词…"
                      className={`w-full text-center text-2xl font-bold py-3.5 px-4 rounded-2xl border-2 transition focus:outline-none ${
                        spellFeedback === "correct"
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                          : spellFeedback === "wrong"
                          ? "border-rose-500 bg-rose-50 text-rose-900"
                          : "border-slate-200 bg-white focus:border-blue-600 text-slate-900"
                      }`}
                    />
                  </div>

                  {spellFeedback === "wrong" && (
                    <div className="text-center text-xs text-rose-600 animate-in fade-in">
                      正确拼写是: <span className="font-bold font-mono text-sm underline">{currentCard.word}</span>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSpellInput(currentCard.word);
                        setSpellFeedback("wrong");
                      }}
                      className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition"
                    >
                      提示答案
                    </button>
                    <button
                      type="submit"
                      disabled={!spellInput.trim()}
                      className="flex-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/20 disabled:opacity-50"
                    >
                      验证拼写 (Enter)
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
                <Trophy className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-800">全部拼写测试已完成！</h3>
              </div>
            )}
          </div>
        )}

        {/* ----------------- MODE 4: 完整词表总览 (FULL WORD LIST) ----------------- */}
        {mode === "list" && (
          <div className="space-y-4">
            {/* 搜索与过滤工具栏 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`在 ${allWords.length} 词库中搜索英文或中文…`}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* 掌握状态下拉与导出按钮组 */}
              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white text-slate-700 focus:outline-none"
                  >
                    <option value="all">掌握状态: 全部</option>
                    <option value="mastered">✅ 已掌握</option>
                    <option value="fuzzy">⚠️ 待巩固</option>
                    <option value="unknown">❌ 未掌握</option>
                    <option value="unstudied">⚪ 待学新词</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 ml-auto sm:ml-2 sm:border-l sm:border-slate-200 sm:pl-3">
                  <span className="text-[11px] text-slate-400 hidden sm:inline">导出:</span>
                  <button
                    onClick={() => handleExport("anki")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    title="导出为 Anki 格式卡片包"
                  >
                    Anki
                  </button>
                  <button
                    onClick={() => handleExport("csv")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    title="导出为 Excel/墨墨兼容 CSV 表格"
                  >
                    CSV
                  </button>
                  <button
                    onClick={() => handleExport("json")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    title="导出为 JSON"
                  >
                    JSON
                  </button>
                </div>
              </div>
            </div>

            {/* 单词列表卡片 */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {wordsLoading ? (
                <div className="p-10 space-y-4 animate-pulse">
                  <div className="h-5 w-40 bg-slate-200 rounded" />
                  <div className="h-14 bg-slate-100 rounded-xl" />
                  <div className="h-14 bg-slate-100 rounded-xl" />
                  <div className="h-14 bg-slate-100 rounded-xl" />
                </div>
              ) : baseFilteredWords.length === 0 ? (
                <div className="p-12 text-center">
                  <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-800">未找到匹配单词</h3>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {searchQuery.trim()
                      ? `未找到与「${searchQuery.trim()}」相关的单词，请检查拼写或放宽筛选条件。`
                      : "当前分类与掌握状态筛选下暂无匹配单词。"}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setCategoryFilter("all");
                      setStatusFilter("all");
                    }}
                    className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    清除筛选与搜索
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {baseFilteredWords
                    .slice((page - 1) * pageSize, page * pageSize)
                    .map((item) => {
                      const record = records[item.word];
                      const isFav = favorites.includes(item.word);
                      const isKnown = record?.status === "mastered" || record?.status === "known";
                      return (
                        <div
                          key={item.word}
                          className="p-4 sm:p-5 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="font-black text-slate-900 text-lg">{item.word}</span>
                              <button
                                type="button"
                                onClick={() => speakWord(item.word)}
                                className="text-slate-400 hover:text-blue-600 transition"
                                title="发音"
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>
                              <span className="text-xs text-slate-400 font-mono">{item.phonetic}</span>

                              {item.category === "polymeaning" && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  熟词僻义
                                </span>
                              )}
                              {item.category === "academic" && (
                                <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                  学术考点
                                </span>
                              )}
                              {item.exam_years && (
                                <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                                  年份: {item.exam_years}
                                </span>
                              )}
                            </div>

                            <p className="text-xs sm:text-sm text-slate-700 mt-1.5 leading-relaxed">
                              {item.meaning}
                            </p>

                            {item.example && (
                              <div className="mt-1">
                                <p
                                  onClick={() => toggleExampleExpand(item.word)}
                                  className={`text-xs text-slate-500 italic cursor-pointer transition ${
                                    expandedExamples[item.word] ? "whitespace-normal break-words" : "line-clamp-1"
                                  }`}
                                  title="点击展开/收起例句全文"
                                >
                                  &ldquo;{item.example}&rdquo;
                                </p>
                                {item.example.length > 50 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleExampleExpand(item.word)}
                                    className="text-[10px] text-blue-500 hover:text-blue-700 font-medium select-none mt-0.5 cursor-pointer"
                                  >
                                    {expandedExamples[item.word] ? "收起全文" : "展开全文"}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* 操作栏：收藏与三档快速标星 */}
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <button
                              onClick={() => toggleFavoriteWord(item.word)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 transition"
                              title="收藏单词"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  isFav ? "text-amber-500 fill-amber-500" : "text-slate-300"
                                }`}
                              />
                            </button>

                            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                              <button
                                onClick={() => saveWordStatus(item.word, 1)}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                                  record?.status === "unknown"
                                    ? "bg-rose-500 text-white shadow-xs"
                                    : "text-slate-500 hover:text-slate-900"
                                }`}
                                title="标记为不认识"
                              >
                                不认
                              </button>
                              <button
                                onClick={() => saveWordStatus(item.word, 3)}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                                  record?.status === "fuzzy"
                                    ? "bg-amber-500 text-white shadow-xs"
                                    : "text-slate-500 hover:text-slate-900"
                                }`}
                                title="标记为模糊"
                              >
                                模糊
                              </button>
                              <button
                                onClick={() => saveWordStatus(item.word, 5)}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                                  isKnown
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : "text-slate-500 hover:text-slate-900"
                                }`}
                                title="标记为认识"
                              >
                                认识
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* 分页控制器 */}
              {!wordsLoading && baseFilteredWords.length > pageSize && (
                <div className="p-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <div>
                    共 {baseFilteredWords.length} 词 · 第 {page} /{" "}
                    {Math.ceil(baseFilteredWords.length / pageSize)} 页
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      上一页
                    </button>
                    <button
                      onClick={() =>
                        setPage((p) =>
                          Math.min(Math.ceil(baseFilteredWords.length / pageSize), p + 1)
                        )
                      }
                      disabled={page >= Math.ceil(baseFilteredWords.length / pageSize)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 设定每日背词目标弹窗 */}
      {showTargetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vocab-target-modal-title"
          onClick={() => setShowTargetModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-600" />
                <h3 id="vocab-target-modal-title" className="font-bold text-slate-900 text-sm">设定每日背词目标</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTargetModal(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTarget} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  每日新词背诵量 (5 ~ 50 词)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="5"
                    max="50"
                    step="5"
                    value={newTargetInput}
                    onChange={(e) => setNewTargetInput(parseInt(e.target.value, 10))}
                    className="flex-1 accent-indigo-600"
                  />
                  <span className="font-mono font-bold text-indigo-600 text-lg w-12 text-right">
                    {newTargetInput}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  修改后次日队列将按此目标自动生成，当日未背完的队列不受影响。
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTargetModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-md shadow-indigo-600/20"
                >
                  保存目标
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
