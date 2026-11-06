"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import Header from "@/components/common/Header";
import kaoyanWordsData from "@/data/kaoyan1000Words.json";
import {
  VocabWord,
  WordStatus,
  getVocabRecords,
  saveWordStatus,
  getVocabStats,
  getFavoriteWords,
  toggleFavoriteWord,
  speakWord,
  clearAllVocabRecords,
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
} from "lucide-react";

type Mode = "card" | "spelling" | "list";
type CategoryFilter = "all" | "polymeaning" | "academic" | "core" | "favorite";
type StatusFilter = "all" | "mastered" | "fuzzy" | "unknown" | "unstudied";

const ALL_WORDS = kaoyanWordsData as VocabWord[];

export default function VocabPage() {
  const [mode, setMode] = useState<Mode>("card");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 30;

  // Category counts
  const polymeaningCount = useMemo(() => ALL_WORDS.filter((w) => w.category === "polymeaning").length, []);
  const academicCount = useMemo(() => ALL_WORDS.filter((w) => w.category === "academic").length, []);
  const coreCount = useMemo(() => ALL_WORDS.filter((w) => w.category === "core").length, []);

  // LocalStorage-synced records & favorites
  const [records, setRecords] = useState(getVocabRecords());
  const [favorites, setFavorites] = useState<string[]>([]);
  const [stats, setStats] = useState(getVocabStats(ALL_WORDS.length));

  // Card mode state
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  // Spelling mode state
  const [spellInput, setSpellInput] = useState("");
  const [spellFeedback, setSpellFeedback] = useState<"idle" | "correct" | "wrong">("idle");
  const spellInputRef = useRef<HTMLInputElement>(null);

  // Toast notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const refreshData = useCallback(() => {
    setRecords(getVocabRecords());
    setFavorites(getFavoriteWords());
    setStats(getVocabStats(ALL_WORDS.length));
  }, []);

  useEffect(() => {
    refreshData();
    window.addEventListener("vocab-records-changed", refreshData);
    window.addEventListener("vocab-favorites-changed", refreshData);
    return () => {
      window.removeEventListener("vocab-records-changed", refreshData);
      window.removeEventListener("vocab-favorites-changed", refreshData);
    };
  }, [refreshData]);

  // Filter words
  const filteredWords = useMemo(() => {
    return ALL_WORDS.filter((item) => {
      // Category filter
      if (categoryFilter === "favorite") {
        if (!favorites.includes(item.word)) return false;
      } else if (categoryFilter !== "all") {
        if (item.category !== categoryFilter) return false;
      }

      // Status filter
      const record = records[item.word];
      if (statusFilter === "unstudied") {
        if (record && record.status) return false;
      } else if (statusFilter !== "all") {
        if (!record || record.status !== statusFilter) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchWord = item.word.toLowerCase().includes(q);
        const matchMeaning = item.meaning.toLowerCase().includes(q);
        if (!matchWord && !matchMeaning) return false;
      }

      return true;
    });
  }, [categoryFilter, statusFilter, searchQuery, favorites, records]);

  // Reset pagination on filter change
  useEffect(() => {
    setPage(1);
    setCardIndex(0);
    setIsFlipped(false);
    setSpellInput("");
    setSpellFeedback("idle");
  }, [categoryFilter, statusFilter, searchQuery, mode]);

  const currentCard = filteredWords[cardIndex] || null;

  // Speak word when card flips or changes
  useEffect(() => {
    if (mode === "card" && currentCard && isFlipped && autoSpeak) {
      speakWord(currentCard.word);
    }
  }, [mode, currentCard, isFlipped, autoSpeak]);

  // Handle grade in card mode
  const handleGrade = (status: WordStatus) => {
    if (!currentCard) return;
    saveWordStatus(currentCard.word, status);

    if (cardIndex + 1 < filteredWords.length) {
      setCardIndex((prev) => prev + 1);
      setIsFlipped(false);
    } else {
      showToast("🎉 本组词汇学习完毕！");
      setIsFlipped(false);
    }
  };

  // Keyboard navigation for card mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (mode !== "card" || !currentCard) return;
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
          handleGrade("unknown");
        } else if (e.key === "2") {
          e.preventDefault();
          handleGrade("fuzzy");
        } else if (e.key === "3") {
          e.preventDefault();
          handleGrade("mastered");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, currentCard, isFlipped]);

  // Handle spelling check
  const handleCheckSpelling = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentCard) return;

    const target = currentCard.word.trim().toLowerCase();
    const input = spellInput.trim().toLowerCase();

    if (input === target) {
      setSpellFeedback("correct");
      speakWord(target);
      saveWordStatus(currentCard.word, "mastered");
      setTimeout(() => {
        setSpellInput("");
        setSpellFeedback("idle");
        if (cardIndex + 1 < filteredWords.length) {
          setCardIndex((prev) => prev + 1);
        } else {
          showToast("🎉 本组拼写测试全部通关！");
        }
        spellInputRef.current?.focus();
      }, 900);
    } else {
      setSpellFeedback("wrong");
      saveWordStatus(currentCard.word, "unknown");
    }
  };

  // Export word list
  const handleExport = (type: "anki" | "csv" | "json") => {
    const dataToExport = filteredWords;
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
      filename = `考研英语一真题${ALL_WORDS.length}核心词.json`;
    } else if (type === "csv") {
      let csv = "\uFEFF单词,音标,词性及释义,真题例句,考察年份,类别\n";
      dataToExport.forEach((w) => {
        const cleanMeaning = `"${w.meaning.replace(/"/g, '""')}"`;
        const cleanExample = `"${w.example.replace(/"/g, '""')}"`;
        csv += `${w.word},"${w.phonetic}",${cleanMeaning},${cleanExample},"${w.exam_years}",${w.category}\n`;
      });
      blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      filename = `考研英语一真题${ALL_WORDS.length}核心词.csv`;
    } else {
      // Anki format: Front \t Back
      let anki = "";
      dataToExport.forEach((w) => {
        const front = `${w.word} <br><span style="color:#666">${w.phonetic}</span>`;
        const back = `<b>释义：</b>${w.meaning}<br><br><b>真题例句：</b>${w.example}<br><b>真题年份：</b>${w.exam_years}`;
        anki += `${front}\t${back}\n`;
      });
      blob = new Blob([anki], { type: "text/plain;charset=utf-8" });
      filename = `考研英语一真题${ALL_WORDS.length}核心词_Anki.txt`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`✅ 已成功导出 ${dataToExport.length} 个单词`);
  };

  // Reset all study progress
  const handleResetProgress = () => {
    if (confirm(`确定要重置全部 ${ALL_WORDS.length} 词的学习进度吗？此操作不可撤销。`)) {
      clearAllVocabRecords();
      showToast("学习进度已重置");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header
        title="在线选择题考试系统"
        subtitle={`2010-2026 考研英语真题 ${ALL_WORDS.length} 高频与翻译重难点词库`}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-slate-900/90 text-white text-sm rounded-full shadow-lg backdrop-blur flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Banner Card */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-900/10 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-blue-100 text-xs font-semibold mb-3">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>2010–2026 考研英语（一）官方阅读与翻译真题语料</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                考研真题核心词库 ({ALL_WORDS.length} 词)
              </h1>
              <p className="text-blue-100 text-sm mt-2 max-w-2xl leading-relaxed">
                全面涵盖 <span className="text-amber-300 font-bold">{polymeaningCount} 个考研核心熟词僻义</span>
                、<span className="text-purple-300 font-bold">{academicCount} 个学术概念与翻译真题难词</span>及高频核心考点词。配带历年考场真题原句、英美标准真人发音与艾宾浩斯间隔记忆。
              </p>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-3 gap-3 bg-white/10 backdrop-blur rounded-2xl p-4 border border-white/15 text-center min-w-[280px]">
              <div>
                <div className="text-xl font-black text-emerald-300">{stats.mastered}</div>
                <div className="text-[11px] text-blue-200 mt-0.5">已掌握</div>
              </div>
              <div>
                <div className="text-xl font-black text-amber-300">{stats.fuzzy}</div>
                <div className="text-[11px] text-blue-200 mt-0.5">待巩固</div>
              </div>
              <div>
                <div className="text-xl font-black text-white">{stats.unstudied}</div>
                <div className="text-[11px] text-blue-200 mt-0.5">待学新词</div>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-6 pt-4 border-t border-white/15 flex items-center gap-4 text-xs">
            <span className="text-blue-200 whitespace-nowrap">整体掌握度:</span>
            <div className="flex-1 h-2 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500 rounded-full"
                style={{ width: `${(stats.mastered / ALL_WORDS.length) * 100}%` }}
              />
            </div>
            <span className="font-bold text-white">
              {((stats.mastered / ALL_WORDS.length) * 100).toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Top Control Bar: Modes & Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
          {/* Mode Switcher */}
          <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex rounded-xl bg-slate-200/80 p-1 text-center shrink-0">
            <button
              onClick={() => setMode("card")}
              className={`px-2 sm:px-4 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "card"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" />
              <span>卡片记忆</span>
            </button>
            <button
              onClick={() => setMode("spelling")}
              className={`px-2 sm:px-4 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "spelling"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>拼写默写</span>
            </button>
            <button
              onClick={() => setMode("list")}
              className={`px-2 sm:px-4 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 sm:gap-1.5 ${
                mode === "list"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>词表 ({filteredWords.length})</span>
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0 text-xs w-full sm:w-auto -mx-1 px-1">
            <button
              onClick={() => setCategoryFilter("all")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap ${
                categoryFilter === "all"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              全部 ({ALL_WORDS.length})
            </button>
            <button
              onClick={() => setCategoryFilter("polymeaning")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap ${
                categoryFilter === "polymeaning"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
              }`}
            >
              🎯 熟词僻义 ({polymeaningCount})
            </button>
            <button
              onClick={() => setCategoryFilter("academic")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap ${
                categoryFilter === "academic"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100"
              }`}
            >
              🏛️ 学术概念 ({academicCount})
            </button>
            <button
              onClick={() => setCategoryFilter("core")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap ${
                categoryFilter === "core"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              🔥 高频核心 ({coreCount})
            </button>
            <button
              onClick={() => setCategoryFilter("favorite")}
              className={`px-3 py-1.5 rounded-full font-medium transition whitespace-nowrap flex items-center gap-1 ${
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

        {/* ----------------- MODE 1: FLASHCARDS ----------------- */}
        {mode === "card" && (
          <div className="max-w-xl mx-auto">
            {currentCard ? (
              <div>
                {/* Progress & Card Index */}
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">
                      {cardIndex + 1} / {filteredWords.length}
                    </span>
                    {currentCard.category === "polymeaning" && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        熟词僻义重点
                      </span>
                    )}
                    {currentCard.category === "academic" && (
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                        学科专业术语
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setAutoSpeak(!autoSpeak)}
                      className={`text-[11px] flex items-center gap-1 ${
                        autoSpeak ? "text-blue-600 font-semibold" : "text-slate-400"
                      }`}
                      title="翻转卡片时自动播放发音"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{autoSpeak ? "自动发音: 开" : "自动发音: 关"}</span>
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

                {/* Card Container */}
                <div
                  onClick={() => setIsFlipped(!isFlipped)}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-8 sm:p-10 cursor-pointer select-none transition-all hover:border-blue-400 min-h-[380px] flex flex-col justify-between relative group"
                >
                  {/* Top Meta */}
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] text-slate-400 uppercase tracking-widest font-bold">
                      考研真题核心词
                    </div>
                    {currentCard.exam_years && (
                      <div className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">
                        考察年份: {currentCard.exam_years}
                      </div>
                    )}
                  </div>

                  {/* Front Side */}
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
                    /* Back Side */
                    <div className="my-auto py-2 animate-in fade-in zoom-in-95 duration-200">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-bold text-slate-900">
                            {currentCard.word}
                          </span>
                          <span className="text-slate-400 font-mono text-sm">
                            {currentCard.phonetic}
                          </span>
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
                              records[currentCard.word].status === "mastered"
                                ? "bg-emerald-100 text-emerald-800"
                                : records[currentCard.word].status === "fuzzy"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {records[currentCard.word].status === "mastered"
                              ? "已掌握"
                              : records[currentCard.word].status === "fuzzy"
                              ? "模糊"
                              : "未掌握"}
                          </span>
                        )}
                      </div>

                      {/* Meaning Display */}
                      <div className="text-base text-slate-800 leading-relaxed font-medium mb-4">
                        {currentCard.meaning}
                      </div>

                      {/* Example Sentence */}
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

                  {/* Card Bottom / Flip Tip */}
                  <div className="text-center text-[11px] text-slate-300">
                    {isFlipped ? "快捷键: 1 不认识 · 2 模糊 · 3 掌握" : "词舟考研核心记忆卡"}
                  </div>
                </div>

                {/* Rating Buttons */}
                {isFlipped ? (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5">
                    <button
                      onClick={() => handleGrade("unknown")}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                    >
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>不认识 <span className="hidden sm:inline">(1)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade("fuzzy")}
                      className="py-3 px-2 sm:px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>模糊 <span className="hidden sm:inline">(2)</span></span>
                    </button>
                    <button
                      onClick={() => handleGrade("mastered")}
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
                        if (cardIndex + 1 < filteredWords.length) {
                          setCardIndex((prev) => prev + 1);
                          setIsFlipped(false);
                        }
                      }}
                      disabled={cardIndex + 1 >= filteredWords.length}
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

        {/* ----------------- MODE 2: SPELLING TEST ----------------- */}
        {mode === "spelling" && (
          <div className="max-w-xl mx-auto">
            {currentCard ? (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 p-8 sm:p-10">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-6">
                  <span>
                    测试进度: {cardIndex + 1} / {filteredWords.length}
                  </span>
                  <span className="font-mono">{currentCard.phonetic}</span>
                </div>

                <div className="text-center mb-6">
                  <div className="text-xs font-bold text-slate-400 uppercase mb-2">
                    根据中文释义默写单词
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 leading-relaxed">
                    {currentCard.meaning}
                  </h3>
                </div>

                {/* Example sentence hint with blank */}
                {currentCard.example && (
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs text-slate-600 mb-6 leading-relaxed">
                    <span className="font-bold text-slate-400 block mb-1">真题例句填空:</span>
                    {currentCard.example.replace(
                      new RegExp(currentCard.word, "gi"),
                      "___________"
                    )}
                  </div>
                )}

                {/* Input form */}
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

        {/* ----------------- MODE 3: FULL WORD LIST ----------------- */}
        {mode === "list" && (
          <div className="space-y-4">
            {/* Search and Action Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`在 ${ALL_WORDS.length} 词库中搜索英文或中文…`}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Status Filter */}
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
                    <option value="fuzzy">⚠️ 模糊</option>
                    <option value="unknown">❌ 未掌握</option>
                    <option value="unstudied">⚪ 待学新词</option>
                  </select>
                </div>

                {/* Export Dropdown buttons */}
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

            {/* Words Table / Cards */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="divide-y divide-slate-100">
                {filteredWords
                  .slice((page - 1) * pageSize, page * pageSize)
                  .map((item, idx) => {
                    const record = records[item.word];
                    const isFav = favorites.includes(item.word);
                    return (
                      <div
                        key={item.word}
                        className="p-4 sm:p-5 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-black text-slate-900 text-lg">
                              {item.word}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakWord(item.word)}
                              className="text-slate-400 hover:text-blue-600 transition"
                              title="发音"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                            <span className="text-xs text-slate-400 font-mono">
                              {item.phonetic}
                            </span>

                            {item.category === "polymeaning" && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                熟词僻义
                              </span>
                            )}
                            {item.category === "academic" && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                学科专业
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
                            <p className="text-xs text-slate-400 italic mt-1 truncate">
                              &ldquo;{item.example}&rdquo;
                            </p>
                          )}
                        </div>

                        {/* Actions */}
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

                          {/* Quick Status Mark */}
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                            <button
                              onClick={() => saveWordStatus(item.word, "unknown")}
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
                              onClick={() => saveWordStatus(item.word, "fuzzy")}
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
                              onClick={() => saveWordStatus(item.word, "mastered")}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                                record?.status === "mastered"
                                  ? "bg-emerald-600 text-white shadow-xs"
                                  : "text-slate-500 hover:text-slate-900"
                              }`}
                              title="标记为掌握"
                            >
                              掌握
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                {filteredWords.length === 0 && (
                  <div className="p-12 text-center text-slate-400 text-sm">
                    未找到符合条件的词汇
                  </div>
                )}
              </div>

              {/* Pagination */}
              {filteredWords.length > pageSize && (
                <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <div>
                    显示 {(page - 1) * pageSize + 1} -{" "}
                    {Math.min(page * pageSize, filteredWords.length)} / 共{" "}
                    {filteredWords.length} 词
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      上一页
                    </button>
                    <span>
                      {page} / {Math.ceil(filteredWords.length / pageSize)}
                    </span>
                    <button
                      onClick={() =>
                        setPage((p) =>
                          Math.min(Math.ceil(filteredWords.length / pageSize), p + 1)
                        )
                      }
                      disabled={page >= Math.ceil(filteredWords.length / pageSize)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="flex justify-end pt-2">
              <button
                onClick={handleResetProgress}
                className="text-xs text-slate-400 hover:text-rose-600 flex items-center gap-1 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>清空重置背诵进度记录</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
