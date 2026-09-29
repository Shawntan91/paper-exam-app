"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ExportMistakesButton from "@/components/common/ExportMistakesButton";
import MathText from "@/utils/katexRenderer";
import {
  MistakeItem,
  getMistakeBank,
  toggleMistakeMastered,
  updateMistakeNote,
  deleteMistakeItem,
  clearMasteredMistakes,
  clearAllMistakes,
} from "@/utils/mistakeBank";
import { saveActiveExam } from "@/utils/storage";
import { Exam } from "@/types/exam";
import {
  BookX,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  Trash2,
  Play,
  RotateCcw,
  Sparkles,
  BookOpen,
  ArrowRight,
  Edit3,
  Check,
  ChevronDown,
  Layers,
  GraduationCap,
} from "lucide-react";

export default function MistakesBankPage() {
  const router = useRouter();
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [activeTab, setActiveTab] = useState<"all" | "unmastered" | "mastered">("unmastered");
  const [selectedExam, setSelectedExam] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [expandedPassageId, setExpandedPassageId] = useState<string | null>(null);

  const loadData = () => {
    setMistakes(getMistakeBank());
  };

  useEffect(() => {
    loadData();
    window.addEventListener("mistake-bank-changed", loadData);
    return () => window.removeEventListener("mistake-bank-changed", loadData);
  }, []);

  // Unique exams list
  const examTitles = useMemo(() => {
    const set = new Set<string>();
    mistakes.forEach((m) => {
      if (m.examTitle) set.add(m.examTitle);
    });
    return Array.from(set);
  }, [mistakes]);

  // Filtered mistakes
  const filteredMistakes = useMemo(() => {
    return mistakes.filter((item) => {
      // Tab filter
      if (activeTab === "unmastered" && item.mastered) return false;
      if (activeTab === "mastered" && !item.mastered) return false;

      // Exam filter
      if (selectedExam !== "all" && item.examTitle !== selectedExam) return false;

      // Type filter
      if (selectedType === "multi" && item.question.type !== "multiple_choice") return false;
      if (selectedType === "single" && (item.question.type !== "single_choice" || item.question.isCloze)) return false;
      if (selectedType === "cloze" && !item.question.isCloze) return false;
      if (selectedType === "part_b" && !(item.question as any).isPartB) return false;

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const contentMatch = item.question.content.toLowerCase().includes(query);
        const examMatch = item.examTitle.toLowerCase().includes(query);
        const noteMatch = (item.notes || "").toLowerCase().includes(query);
        const optionsMatch = item.question.options
          ? Object.values(item.question.options).some((v) => (v || "").toLowerCase().includes(query))
          : false;
        if (!contentMatch && !examMatch && !noteMatch && !optionsMatch) return false;
      }

      return true;
    });
  }, [mistakes, activeTab, selectedExam, selectedType, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = mistakes.length;
    const mastered = mistakes.filter((m) => m.mastered).length;
    const unmastered = total - mastered;
    const rate = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { total, mastered, unmastered, rate };
  }, [mistakes]);

  // Toggle Mastered
  const handleToggleMastered = (id: string) => {
    toggleMistakeMastered(id);
    loadData();
  };

  // Delete
  const handleDelete = (id: string) => {
    if (window.confirm("确定将这道错题从错题库中移除吗？")) {
      deleteMistakeItem(id);
      loadData();
    }
  };

  // Clear Mastered
  const handleClearMastered = () => {
    if (window.confirm("确定清空所有已攻克的错题吗？未掌握的错题将保留。")) {
      clearMasteredMistakes();
      loadData();
    }
  };

  // Clear All
  const handleClearAll = () => {
    if (window.confirm("确定要清空全部错题库吗？此操作不可撤销。")) {
      clearAllMistakes();
      loadData();
    }
  };

  // Start Retest with Filtered Mistakes
  const handleStartRetest = () => {
    if (filteredMistakes.length === 0) {
      alert("当前筛选下没有错题可供重练！");
      return;
    }

    const testQuestions = filteredMistakes.map((m, idx) => ({
      ...m.question,
      number: idx + 1,
      id: `retest-${m.id}`,
    }));

    const durationMinutes = Math.max(10, Math.ceil(testQuestions.length * 1.5));
    const retestExamId = `retest-${Date.now().toString(36)}`;
    const activeExam: Exam = {
      id: retestExamId,
      title: `错题强化专项重练 (${testQuestions.length}题)`,
      questions: testQuestions,
      duration: durationMinutes * 60,
      startTime: Date.now(),
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "in_progress",
      answerMode: "official",
      settings: {
        title: `错题强化专项重练 (${testQuestions.length}题)`,
        questionCount: testQuestions.length,
        durationMinutes,
        allowPrev: true,
        allowMark: true,
        autoSubmit: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        answerMode: "official",
      },
    };

    saveActiveExam(activeExam);
    router.push(`/exam/${retestExamId}`);
  };

  const handleSaveNote = (id: string) => {
    updateMistakeNote(id, noteText);
    setEditingNoteId(null);
    loadData();
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      <Header
        title="我的错题库"
        subtitle="智能归纳 · 错因反思 · 专项重练 · 一键导出"
        rightElement={
          <div className="flex items-center gap-2">
            <ExportMistakesButton
              items={filteredMistakes}
              title={`考研错题复习本 (${filteredMistakes.length}题)`}
              variant="subtle"
            />
          </div>
        }
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8">
        {/* Banner with Stats */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl mb-8 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur text-indigo-200 text-xs font-semibold mb-3 border border-white/10">
                <GraduationCap className="w-4 h-4 text-amber-400" />
                <span>靶向查漏补缺 · 攻克薄弱盲区</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">考研错题全景归纳库</h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-xl leading-relaxed">
                每次模考或真题交卷后，做错和未答题目会自动同步入库。你可以随时复习、记录错因、一键导出打印或打包重练。
              </p>
            </div>

            {/* Quick Stat Counter */}
            <div className="flex items-center gap-4 bg-white/10 backdrop-blur rounded-2xl p-4 border border-white/10 flex-shrink-0">
              <div className="text-center px-2">
                <div className="text-2xl sm:text-3xl font-black text-red-400">{stats.unmastered}</div>
                <div className="text-[11px] text-slate-300 font-medium">待攻克错题</div>
              </div>
              <div className="w-px h-10 bg-white/20" />
              <div className="text-center px-2">
                <div className="text-2xl sm:text-3xl font-black text-emerald-400">{stats.mastered}</div>
                <div className="text-[11px] text-slate-300 font-medium">已攻克掌握</div>
              </div>
              <div className="w-px h-10 bg-white/20" />
              <div className="text-center px-2">
                <div className="text-2xl sm:text-3xl font-black text-amber-400">{stats.rate}%</div>
                <div className="text-[11px] text-slate-300 font-medium">掌握率</div>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="relative z-10 flex items-center justify-between gap-3 pt-6 mt-6 border-t border-white/15 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStartRetest}
                disabled={filteredMistakes.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition cursor-pointer disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>错题专项重练 ({filteredMistakes.length} 题)</span>
              </button>

              <ExportMistakesButton
                items={filteredMistakes}
                title={`考研错题复习本 (${filteredMistakes.length}题)`}
                variant="primary"
              />
            </div>

            <div className="flex items-center gap-2">
              {stats.mastered > 0 && (
                <button
                  type="button"
                  onClick={handleClearMastered}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  清理已攻克题目
                </button>
              )}
              {stats.total > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-300 hover:text-red-200 hover:bg-red-500/20 transition cursor-pointer"
                >
                  清空错题库
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filters and Controls */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm mb-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Status Tabs */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => setActiveTab("unmastered")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "unmastered"
                    ? "bg-white text-red-600 shadow-sm font-extrabold"
                    : "hover:text-slate-900"
                }`}
              >
                待攻克 ({stats.unmastered})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("mastered")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "mastered"
                    ? "bg-white text-emerald-600 shadow-sm font-extrabold"
                    : "hover:text-slate-900"
                }`}
              >
                已攻克 ({stats.mastered})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "all" ? "bg-white text-slate-900 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                全部错题 ({stats.total})
              </button>
            </div>

            {/* Keyword Search */}
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索题干、选项、错因笔记..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
              />
            </div>
          </div>

          {/* Secondary Filters */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 flex-wrap text-xs">
            <span className="text-slate-400 font-semibold flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              <span>筛选：</span>
            </span>

            {/* Exam selector */}
            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">全部试卷来源 ({mistakes.length})</option>
              {examTitles.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>

            {/* Question Type selector */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">全部题型</option>
              <option value="single">单项选择题</option>
              <option value="multi">多项选择题</option>
              <option value="cloze">完形填空</option>
              <option value="part_b">Part B 新题型</option>
            </select>

            <span className="text-slate-400 ml-auto text-[11px]">
              当前显示 <strong className="text-slate-700 font-bold">{filteredMistakes.length}</strong> 道题目
            </span>
          </div>
        </div>

        {/* Mistake Cards List */}
        {filteredMistakes.length > 0 ? (
          <div className="space-y-4">
            {filteredMistakes.map((item, idx) => {
              const q = item.question;
              const isEditingNote = editingNoteId === item.id;
              const hasPassage = !!q.passageContent;
              const isPassageExpanded = expandedPassageId === item.id;

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border transition-all p-5 shadow-sm ${
                    item.mastered
                      ? "border-emerald-200 bg-emerald-50/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-mono font-bold">
                        #{idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-700 max-w-sm truncate" title={item.examTitle}>
                        《{item.examTitle}》
                      </span>
                      {q.isCloze && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          完形填空
                        </span>
                      )}
                      {q.type === "multiple_choice" && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                          多选题
                        </span>
                      )}
                      {(q as any).isPartB && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                          新题型
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Mastered Toggle */}
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          item.mastered
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                        }`}
                        title={item.mastered ? "已攻克，点击标记为未掌握" : "点击标记为已攻克"}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{item.mastered ? "已攻克" : "标为已攻克"}</span>
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-300 hover:text-red-600 transition rounded hover:bg-red-50 cursor-pointer"
                        title="从错题库删除此题"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Passage Toggle if exists */}
                  {hasPassage && (
                    <div className="mb-3">
                      <button
                        type="button"
                        onClick={() => setExpandedPassageId(isPassageExpanded ? null : item.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{q.passageTitle || "查看对应长文篇章"}</span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPassageExpanded ? "rotate-180" : ""}`} />
                      </button>

                      {isPassageExpanded && (
                        <div className="mt-2 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed max-h-80 overflow-y-auto whitespace-pre-wrap font-serif">
                          {q.passageContent}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Question Stem */}
                  <div className="text-sm font-bold text-slate-900 leading-relaxed mb-3">
                    <MathText content={q.content} />
                  </div>

                  {/* Options List */}
                  {q.options && (
                    <div className="space-y-1.5 mb-4">
                      {Object.entries(q.options).map(([key, value]) => {
                        const isUserAnswer = item.userAnswer?.includes(key);
                        const isCorrectAnswer = item.correctAnswer?.includes(key);

                        let borderClass = "border-slate-200 bg-white text-slate-700";
                        if (isCorrectAnswer) {
                          borderClass = "border-emerald-300 bg-emerald-50/80 text-emerald-900 font-semibold";
                        } else if (isUserAnswer) {
                          borderClass = "border-red-300 bg-red-50/80 text-red-900 line-through";
                        }

                        return (
                          <div
                            key={key}
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs transition ${borderClass}`}
                          >
                            <span className="font-bold font-mono px-1.5 py-0.5 rounded bg-black/5 flex-shrink-0">
                              {key}
                            </span>
                            <div className="flex-1">
                              <MathText content={value} />
                            </div>
                            {isCorrectAnswer && (
                              <span className="text-[10px] font-bold text-emerald-600 px-1.5 py-0.5 rounded bg-emerald-100 flex-shrink-0">
                                正确答案
                              </span>
                            )}
                            {isUserAnswer && !isCorrectAnswer && (
                              <span className="text-[10px] font-bold text-red-600 px-1.5 py-0.5 rounded bg-red-100 flex-shrink-0">
                                你的选择
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Answers & Explanation */}
                  <div className="p-3 bg-slate-50 border-l-4 border-blue-500 rounded-r-xl text-xs text-slate-700 mb-3 space-y-1">
                    <div className="flex items-center gap-4 flex-wrap">
                      <div>
                        <strong className="text-red-600">你的作答：</strong>
                        <span className="font-mono font-bold text-red-700">{item.userAnswer || "未作答"}</span>
                      </div>
                      <div>
                        <strong className="text-emerald-600">正确答案：</strong>
                        <span className="font-mono font-bold text-emerald-700">{item.correctAnswer || "详见解析"}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 ml-auto">
                        做错于: {new Date(item.recordedAt).toLocaleString()}
                      </div>
                    </div>

                    {q.explanation && (
                      <div className="pt-2 border-t border-slate-200/60 mt-2 text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">【官方深度解析】：</strong>
                        <MathText content={q.explanation} />
                      </div>
                    )}
                  </div>

                  {/* User Note Section */}
                  <div className="pt-2 border-t border-slate-100">
                    {isEditingNote ? (
                      <div className="space-y-2">
                        <textarea
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="写下你的错因反思、考点笔记或盲区归纳..."
                          className="w-full p-2.5 bg-amber-50/50 border border-amber-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          rows={2}
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNote(item.id)}
                            className="px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                          >
                            保存笔记
                          </button>
                        </div>
                      </div>
                    ) : item.notes ? (
                      <div
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteText(item.notes || "");
                        }}
                        className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer hover:bg-amber-100/60 transition group flex items-start justify-between gap-2"
                        title="点击编辑笔记"
                      >
                        <div className="leading-relaxed">
                          <strong className="text-amber-800">【错因笔记】：</strong>
                          {item.notes}
                        </div>
                        <Edit3 className="w-3.5 h-3.5 text-amber-600 opacity-60 group-hover:opacity-100 flex-shrink-0 mt-0.5" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteText("");
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-amber-700 transition cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>添加错因反思笔记</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
              <BookX className="w-8 h-8 opacity-60" />
            </div>
            <h3 className="text-base font-bold text-slate-700 mb-1">
              {mistakes.length === 0 ? "暂无错题记录" : "当前筛选条件下无匹配错题"}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mb-6">
              {mistakes.length === 0
                ? "平时模考或真题交卷后，做错与未作答的题目会自动在此归类收录，方便你靶向突击提分！"
                : "你可以调整上方的筛选标签或清空搜索关键词查看其他错题。"}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition"
            >
              <span>前往首页挑选试卷开练</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
