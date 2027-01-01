"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  FilePlus2,
  Play,
  BookmarkPlus,
  Shuffle,
  SlidersHorizontal,
  Clock,
  Layers,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Award,
  RefreshCw,
  FilterX,
  PlusCircle,
} from "lucide-react";
import { MistakeItem, inferSubject } from "@/utils/mistakeBank";
import { Exam } from "@/types/exam";
import { Question } from "@/types/question";
import { classifyExamSubject, createNamespacedExamId } from "@/utils/examSubject";
import { saveActiveExam } from "@/utils/storage";
import { shuffleQuestionOptionsAndRemap } from "@/utils/questionShuffle";
import { POLITICS_FIVE_DIMENSIONS } from "@/utils/examDiagnosis";
import {
  MistakePaperStrategy,
  POLITICS_FULL_DEFAULT_DURATION_MIN,
  POLITICS_FULL_MULTI_COUNT,
  POLITICS_FULL_SINGLE_COUNT,
  POLITICS_FULL_TOTAL_COUNT,
  POLITICS_FULL_TOTAL_POINTS,
  buildPoliticsFullPaperPlan,
  collectComposedMistakeHistory,
  filterOutComposedMistakes,
  rankMistakesByStrategy,
} from "@/utils/mistakePaperBuilder";

export type MistakePaperSource = "selected" | "filtered" | "rule";
export type { MistakePaperStrategy };
export type MistakePaperMastery = "unmastered" | "mastered" | "all";
export type MistakePaperTypeFilter = "all" | "single" | "multi" | "fill" | "cloze" | "part_b";
export type PoliticsPaperMode = "full_paper" | "custom";

interface MistakePaperBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  allMistakes: MistakeItem[];
  filteredMistakes: MistakeItem[];
  selectedMistakes: MistakeItem[];
  initialSubject: string;
  initialSource?: MistakePaperSource;
  onExamCreated: (exam: Exam, action: "start" | "save" | "save_and_next") => void;
}

const SUBJECT_OPTIONS = [
  { key: "all", label: "全部科目" },
  { key: "雅思听力", label: "雅思听力" },
  { key: "雅思阅读", label: "雅思阅读" },
  { key: "858材料学", label: "苏大858材料学" },
  { key: "考研英语", label: "考研英语" },
  { key: "考研政治", label: "考研政治" },
  { key: "考研数学", label: "考研数学" },
  { key: "综合与其他", label: "综合与其他" },
] as const;

const STRATEGY_OPTIONS: Array<{ key: MistakePaperStrategy; label: string; desc: string }> = [
  { key: "weakest", label: "薄弱优先", desc: "优先抽取连对次数最少、最久未复习的错题" },
  { key: "latest", label: "最新错题", desc: "优先按最近做错时间倒序组卷" },
  { key: "random", label: "随机抽题", desc: "从候选错题池中均匀随机抽取" },
];

const QUICK_COUNTS = [10, 20, 30, 50] as const;

function getDefaultTitle(
  subject: string,
  count: number,
  source: MistakePaperSource,
  seqNum?: number
): string {
  const prefix = subject !== "all" ? `【${subject}】` : "【全科】";
  const tag = source === "selected" ? "自选错题组卷" : "错题精选组卷";
  const seqSuffix = seqNum && seqNum >= 1 && source !== "selected" ? ` #${seqNum}` : "";
  return `${prefix}${tag}${seqSuffix}（${count}题）`;
}

function matchesQuestionType(q: Question, typeFilter: MistakePaperTypeFilter): boolean {
  if (typeFilter === "all") return true;
  if (typeFilter === "multi") return q.type === "multiple_choice";
  if (typeFilter === "single") return q.type === "single_choice" && !q.isCloze;
  if (typeFilter === "fill") return q.type === "fill_in_blank";
  if (typeFilter === "cloze") return Boolean(q.isCloze);
  if (typeFilter === "part_b") return Boolean((q as { isPartB?: boolean }).isPartB);
  return true;
}

/**
 * Modal for assembling custom practice or mock exams from the mistake bank.
 */
export default function MistakePaperBuilderModal({
  isOpen,
  onClose,
  allMistakes,
  filteredMistakes,
  selectedMistakes,
  initialSubject,
  initialSource,
  onExamCreated,
}: MistakePaperBuilderModalProps) {
  const [source, setSource] = useState<MistakePaperSource>("filtered");
  const [subject, setSubject] = useState<string>("all");
  const [mastery, setMastery] = useState<MistakePaperMastery>("unmastered");
  const [typeFilter, setTypeFilter] = useState<MistakePaperTypeFilter>("all");
  const [politicsPaperMode, setPoliticsPaperMode] = useState<PoliticsPaperMode>("full_paper");
  const [excludeComposed, setExcludeComposed] = useState<boolean>(true);
  const [composedRefreshVersion, setComposedRefreshVersion] = useState<number>(0);
  const [savedBannerMsg, setSavedBannerMsg] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<MistakePaperStrategy>("weakest");
  const [randomRollSeed, setRandomRollSeed] = useState<number>(0);
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [title, setTitle] = useState<string>("");
  const [isCustomTitle, setIsCustomTitle] = useState<boolean>(false);
  const [durationMinutes, setDurationMinutes] = useState<number>(40);
  const [isCustomDuration, setIsCustomDuration] = useState<boolean>(false);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(false);
  const [allowPrev, setAllowPrev] = useState<boolean>(true);
  const [autoSubmit, setAutoSubmit] = useState<boolean>(true);
  const [answerMode, setAnswerMode] = useState<"official" | "practice">("official");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset sensible defaults whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    const resolvedSource: MistakePaperSource =
      initialSource ||
      (selectedMistakes.length > 0 ? "selected" : filteredMistakes.length > 0 ? "filtered" : "rule");
    setSource(resolvedSource);
    setSubject(initialSubject || "all");
    setMastery("unmastered");
    setTypeFilter("all");
    setPoliticsPaperMode("full_paper");
    setExcludeComposed(true);
    setComposedRefreshVersion((v) => v + 1);
    setSavedBannerMsg(null);
    setStrategy("weakest");
    setRandomRollSeed((s) => s + 1);
    setIsCustomTitle(false);
    setIsCustomDuration(false);
    setErrorMsg(null);
  }, [isOpen, initialSource, initialSubject, selectedMistakes.length, filteredMistakes.length]);

  // Refresh composed history if background cloud hydration completes while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const refresh = () => setComposedRefreshVersion((v) => v + 1);
    window.addEventListener("paper-recent-exams-changed", refresh);
    return () => window.removeEventListener("paper-recent-exams-changed", refresh);
  }, [isOpen]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const composedHistory = useMemo(() => {
    void composedRefreshVersion;
    if (!isOpen) {
      return { papers: [], usedQuestionIds: new Set<string>() };
    }
    return collectComposedMistakeHistory();
  }, [isOpen, composedRefreshVersion]);

  const inferredFilteredSubject = useMemo(() => {
    if (initialSubject && initialSubject !== "all") return initialSubject;
    if (filteredMistakes.length === 0) return "all";
    const subjects = new Set(
      filteredMistakes.map((m) => m.subject || inferSubject(m.examTitle, m.examId))
    );
    return subjects.size === 1 ? Array.from(subjects)[0] : "all";
  }, [initialSubject, filteredMistakes]);

  const effectiveSubjectLabel = useMemo(() => {
    if (source === "rule") return subject;
    if (source === "filtered") return inferredFilteredSubject;
    const subjects = new Set(
      selectedMistakes.map((m) => m.subject || inferSubject(m.examTitle, m.examId))
    );
    return subjects.size === 1 ? Array.from(subjects)[0] : "all";
  }, [source, subject, inferredFilteredSubject, selectedMistakes]);

  const canUsePoliticsFullPaper =
    effectiveSubjectLabel === "考研政治" && source !== "selected";
  const isPoliticsFullMode =
    canUsePoliticsFullPaper && politicsPaperMode === "full_paper";

  const baseCandidatePool = useMemo(() => {
    if (source === "selected") {
      return selectedMistakes;
    }
    if (source === "filtered") {
      return filteredMistakes;
    }
    return allMistakes.filter((item) => {
      const itemSub = item.subject || inferSubject(item.examTitle, item.examId);
      if (subject !== "all" && itemSub !== subject) return false;
      if (mastery === "unmastered" && item.mastered) return false;
      if (mastery === "mastered" && !item.mastered) return false;
      if (!isPoliticsFullMode && !matchesQuestionType(item.question, typeFilter)) {
        return false;
      }
      return true;
    });
  }, [
    source,
    selectedMistakes,
    filteredMistakes,
    allMistakes,
    subject,
    mastery,
    typeFilter,
    isPoliticsFullMode,
  ]);

  const exclusionAnalysis = useMemo(
    () => filterOutComposedMistakes(baseCandidatePool, composedHistory.usedQuestionIds),
    [baseCandidatePool, composedHistory]
  );

  const candidatePool = useMemo(() => {
    if (source !== "selected" && excludeComposed) {
      return exclusionAnalysis.remaining;
    }
    return baseCandidatePool;
  }, [source, excludeComposed, exclusionAnalysis.remaining, baseCandidatePool]);

  const usedInPoolCount = exclusionAnalysis.excludedCount;

  const nextPaperSeq = useMemo(() => {
    const targetSub = classifyExamSubject(
      effectiveSubjectLabel === "all" ? "custom" : effectiveSubjectLabel,
      effectiveSubjectLabel === "all" ? "全科" : effectiveSubjectLabel
    );
    const matching = composedHistory.papers.filter((p) => {
      if (p.subject !== targetSub) return false;
      if (isPoliticsFullMode) {
        return p.title.includes("全真整卷") || p.title.includes("仿真整卷");
      }
      return true;
    });
    return matching.length + 1;
  }, [composedHistory.papers, effectiveSubjectLabel, isPoliticsFullMode]);

  const politicsFullPlan = useMemo(() => {
    void randomRollSeed;
    if (!isPoliticsFullMode) return null;
    return buildPoliticsFullPaperPlan(candidatePool, strategy);
  }, [isPoliticsFullMode, candidatePool, strategy, randomRollSeed]);

  const customPickedPreview = useMemo(() => {
    void randomRollSeed;
    if (isPoliticsFullMode) return [];
    const ranked = rankMistakesByStrategy(candidatePool, strategy);
    const seenIds = new Set<string>();
    const deduped: MistakeItem[] = [];
    for (const item of ranked) {
      const qKey = item.question?.id || item.id;
      if (!qKey || seenIds.has(qKey)) continue;
      seenIds.add(qKey);
      deduped.push(item);
    }
    return deduped;
  }, [isPoliticsFullMode, candidatePool, strategy, randomRollSeed]);

  const customPoolLength = customPickedPreview.length;

  const effectiveCount = useMemo(() => {
    if (isPoliticsFullMode) {
      return politicsFullPlan?.totalQuestions || 0;
    }
    if (customPoolLength === 0) return 0;
    return Math.max(1, Math.min(questionCount, customPoolLength));
  }, [isPoliticsFullMode, politicsFullPlan, customPoolLength, questionCount]);

  // Snap count to pool size on source switch when pool shrinks or expands from 0
  useEffect(() => {
    if (!isOpen || isPoliticsFullMode) return;
    if (customPoolLength === 0) return;
    if (source === "selected") {
      setQuestionCount(customPoolLength);
    } else {
      setQuestionCount((prev) => {
        if (prev <= 0) return Math.min(20, customPoolLength);
        return Math.min(prev, customPoolLength);
      });
    }
  }, [isOpen, isPoliticsFullMode, source, customPoolLength]);

  // Keep auto-generated title & duration synced unless user edited them manually
  useEffect(() => {
    if (!isOpen || isCustomTitle) return;
    if (isPoliticsFullMode && politicsFullPlan) {
      if (politicsFullPlan.totalQuestions === 0) {
        setTitle(getDefaultTitle("考研政治", 0, source, nextPaperSeq));
      } else if (politicsFullPlan.isCompleteFullPaper) {
        setTitle(
          `【考研政治】错题全真整卷 #${nextPaperSeq}（${POLITICS_FULL_TOTAL_COUNT}题·${POLITICS_FULL_TOTAL_POINTS}分）`
        );
      } else {
        setTitle(
          `【考研政治】错题仿真整卷 #${nextPaperSeq}（${politicsFullPlan.totalQuestions}题·${politicsFullPlan.totalPoints}分）`
        );
      }
      return;
    }
    setTitle(
      getDefaultTitle(
        effectiveSubjectLabel,
        effectiveCount || customPoolLength,
        source,
        nextPaperSeq
      )
    );
  }, [
    isOpen,
    isCustomTitle,
    isPoliticsFullMode,
    politicsFullPlan,
    effectiveSubjectLabel,
    effectiveCount,
    customPoolLength,
    source,
    nextPaperSeq,
  ]);

  useEffect(() => {
    if (!isOpen || isCustomDuration) return;
    if (isPoliticsFullMode && politicsFullPlan) {
      if (politicsFullPlan.isCompleteFullPaper) {
        setDurationMinutes(POLITICS_FULL_DEFAULT_DURATION_MIN);
      } else {
        setDurationMinutes(
          Math.max(
            15,
            Math.ceil(politicsFullPlan.singleCount * 1 + politicsFullPlan.multiCount * 1.5)
          )
        );
      }
      return;
    }
    const count = Math.max(1, effectiveCount);
    setDurationMinutes(Math.max(10, Math.ceil(count * 2)));
  }, [isOpen, isCustomDuration, isPoliticsFullMode, politicsFullPlan, effectiveCount]);

  // Preview breakdown by question type
  const breakdown = useMemo(() => {
    let single = 0;
    let multi = 0;
    let cloze = 0;
    for (const item of candidatePool) {
      if (item.question.isCloze) cloze++;
      else if (item.question.type === "multiple_choice") multi++;
      else single++;
    }
    return { single, multi, cloze };
  }, [candidatePool]);

  if (!isOpen) return null;

  const handleBuild = (action: "start" | "save" | "save_and_next") => {
    if (candidatePool.length === 0 || effectiveCount === 0) {
      setErrorMsg("当前筛选条件下没有可用错题，请调整选题来源或筛选条件。");
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("请输入试卷标题后再组卷。");
      return;
    }

    const firstItem = isPoliticsFullMode
      ? politicsFullPlan?.items[0]?.mistake
      : customPickedPreview[0];
    const resolvedSubject = classifyExamSubject(
      effectiveSubjectLabel === "all" ? firstItem?.examId : effectiveSubjectLabel,
      effectiveSubjectLabel === "all" ? firstItem?.examTitle : effectiveSubjectLabel
    );

    const examId = createNamespacedExamId(resolvedSubject, "retest");
    const safeDuration = Math.max(1, Math.min(300, Math.round(durationMinutes) || 30));

    const questions: Question[] = isPoliticsFullMode && politicsFullPlan
      ? politicsFullPlan.items.map((picked, idx) => {
          const m = picked.mistake;
          const base: Question = {
            ...m.question,
            number: idx + 1,
            points: picked.points,
            source: m.question.source || m.examTitle,
            officialAnswer: m.question.officialAnswer || m.correctAnswer,
          };
          return shuffleOptions
            ? shuffleQuestionOptionsAndRemap(base)
            : { ...base, options: { ...base.options } };
        })
      : customPickedPreview.slice(0, effectiveCount).map((m, idx) => {
          const base: Question = {
            ...m.question,
            number: idx + 1,
            source: m.question.source || m.examTitle,
            officialAnswer: m.question.officialAnswer || m.correctAnswer,
          };
          return shuffleOptions
            ? shuffleQuestionOptionsAndRemap(base)
            : { ...base, options: { ...base.options } };
        });

    const exam: Exam = {
      id: examId,
      subject: resolvedSubject,
      source: "uploaded",
      title: trimmedTitle,
      originalFileName: trimmedTitle,
      questions,
      originalTotalQuestions: questions.length,
      isPartialSelection: false,
      duration: safeDuration * 60,
      ...(action === "start" ? { startTime: Date.now() } : {}),
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: action === "start" ? "in_progress" : "ready",
      answerMode,
      settings: {
        title: trimmedTitle,
        questionCount: questions.length,
        durationMinutes: safeDuration,
        allowPrev,
        allowMark: true,
        autoSubmit,
        shuffleQuestions: !isPoliticsFullMode && strategy === "random",
        shuffleOptions,
        answerMode,
      },
    };

    saveActiveExam(exam);
    if (action === "save_and_next") {
      setIsCustomTitle(false);
      setComposedRefreshVersion((v) => v + 1);
      setRandomRollSeed((s) => s + 1);
      setErrorMsg(null);
      setSavedBannerMsg(
        `✅ 已存入「我的错题组卷库」：《${trimmedTitle}》（${questions.length} 题），已自动排除本卷题目，可直接继续组下一套！`
      );
    }
    onExamCreated(exam, action);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mistake-paper-builder-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="mistake-paper-builder-title" className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                错题智能组卷
              </h3>
              <p className="text-xs text-slate-500 truncate">
                自由勾选或按策略抽取错题生成模拟套卷，支持计时模考与入库复用
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭组卷弹窗"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 text-xs">
          {/* 1. Source Picker */}
          <div className="space-y-2">
            <label className="font-bold text-slate-700 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>1. 选题来源</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={selectedMistakes.length === 0}
                onClick={() => {
                  setSource("selected");
                  setErrorMsg(null);
                }}
                className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  source === "selected"
                    ? "bg-indigo-50 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500/30"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>已手动勾选</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-slate-200">
                    {selectedMistakes.length} 题
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {selectedMistakes.length > 0 ? "使用卡片上勾选的错题" : "请先在列表勾选题目"}
                </div>
              </button>

              <button
                type="button"
                disabled={filteredMistakes.length === 0}
                onClick={() => {
                  setSource("filtered");
                  setErrorMsg(null);
                }}
                className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  source === "filtered"
                    ? "bg-indigo-50 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500/30"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>当前列表筛选</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-slate-200">
                    {filteredMistakes.length} 题
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">直接使用当前筛选结果</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSource("rule");
                  setErrorMsg(null);
                }}
                className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                  source === "rule"
                    ? "bg-indigo-50 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500/30"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>按条件智选</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-slate-200">
                    全库 {allMistakes.length}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">自定科目 / 状态 / 题型</div>
              </button>
            </div>
          </div>

          {/* 2. Rule Filters (only when source === "rule") */}
          {source === "rule" && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">科目范围</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold outline-none focus:border-indigo-500"
                  >
                    {SUBJECT_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">掌握状态</label>
                  <select
                    value={mastery}
                    onChange={(e) => setMastery(e.target.value as MistakePaperMastery)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold outline-none focus:border-indigo-500"
                  >
                    <option value="unmastered">仅待攻克（推荐）</option>
                    <option value="all">全部错题</option>
                    <option value="mastered">仅已攻克</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">题型范围</label>
                  {isPoliticsFullMode ? (
                    <div className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 text-indigo-800 font-semibold">
                      全真整卷（16单选 + 17多选）
                    </div>
                  ) : (
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value as MistakePaperTypeFilter)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold outline-none focus:border-indigo-500"
                    >
                      <option value="all">全部题型</option>
                      <option value="single">仅单选题</option>
                      <option value="multi">仅多选题</option>
                      <option value="fill">仅填空题</option>
                      <option value="cloze">仅完形填空</option>
                      <option value="part_b">仅新题型</option>
                    </select>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Politics Paper Format Toggle */}
          {canUsePoliticsFullPaper && (
            <div className="space-y-2">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-red-600" />
                <span>考研政治出题规格</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPoliticsPaperMode("full_paper");
                    setErrorMsg(null);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                    politicsPaperMode === "full_paper"
                      ? "bg-red-50/80 border-red-500 text-red-950 ring-1 ring-red-500/30"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>按一整张卷子出题（33题·50分）</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-red-200 text-red-700 flex-shrink-0">
                      16单选+17多选
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    1–16单选(1分/题) + 17–33多选(2分/题)，按五科题位排布，不足自动补足 16+17
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPoliticsPaperMode("custom");
                    setErrorMsg(null);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                    politicsPaperMode === "custom"
                      ? "bg-indigo-50 border-indigo-500 text-indigo-900 ring-1 ring-indigo-500/30"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>自由抽题组卷</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-slate-200 text-slate-600 flex-shrink-0">
                      自定题数
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    自由选择 10/20/30/50 题或专项刷单选/多选错题
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Pool Summary & Exclusion Banner */}
          <div className="px-4 py-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-indigo-900 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                <span>
                  {excludeComposed && source !== "selected" && usedInPoolCount > 0
                    ? "剩余未组卷 "
                    : "候选池共 "}
                  <strong>{candidatePool.length}</strong> 题
                  {candidatePool.length > 0 && (
                    <span className="text-indigo-700/80 font-normal ml-1.5">
                      （单选 {breakdown.single} · 多选 {breakdown.multi}
                      {breakdown.cloze > 0 ? ` · 完形 ${breakdown.cloze}` : ""}）
                    </span>
                  )}
                </span>
              </div>
              {candidatePool.length > 0 && (
                <span className="text-[11px] font-bold text-indigo-700">
                  {isPoliticsFullMode && politicsFullPlan
                    ? `本次组卷 ${politicsFullPlan.totalQuestions} 题 · 满分 ${politicsFullPlan.totalPoints} 分`
                    : `本次抽取 ${effectiveCount} 题`}
                </span>
              )}
            </div>

            {source !== "selected" && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/60 text-[11px]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-indigo-950">
                  <input
                    type="checkbox"
                    checked={excludeComposed}
                    onChange={(e) => {
                      setExcludeComposed(e.target.checked);
                      setErrorMsg(null);
                    }}
                    className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <FilterX className="w-3.5 h-3.5 text-indigo-600" />
                  <span>排除已组卷错题（连续组不重复新卷）</span>
                </label>
                <span className="text-indigo-700/90 font-medium">
                  {composedHistory.papers.length > 0 ? (
                    excludeComposed ? (
                      usedInPoolCount > 0 ? (
                        `已自动跳过 ${usedInPoolCount} 道已组卷错题（来自 ${composedHistory.papers.length} 份组卷）`
                      ) : (
                        `当前池中暂无已组卷错题（已有 ${composedHistory.papers.length} 份组卷）`
                      )
                    ) : (
                      `未开启排除（当前池中有 ${usedInPoolCount} 道已在过往组卷中）`
                    )
                  ) : (
                    "尚无已组试卷记录"
                  )}
                </span>
              </div>
            )}

            {source !== "selected" &&
              excludeComposed &&
              baseCandidatePool.length > 0 &&
              candidatePool.length === 0 && (
                <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium">
                  <span>
                    当前筛选范围的 {baseCandidatePool.length} 道错题已全部组过卷了！
                  </span>
                  <button
                    type="button"
                    onClick={() => setExcludeComposed(false)}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition cursor-pointer"
                  >
                    取消排除 · 重新复用错题
                  </button>
                </div>
              )}

            {isPoliticsFullMode && politicsFullPlan && politicsFullPlan.totalQuestions > 0 && (
              <div className="pt-2 border-t border-indigo-200/70 space-y-1.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-indigo-950 font-semibold">
                  <span>
                    卷面结构：单选 {politicsFullPlan.singleCount}/{POLITICS_FULL_SINGLE_COUNT} 题（{politicsFullPlan.singleCount}分）
                    {" + "}
                    多选 {politicsFullPlan.multiCount}/{POLITICS_FULL_MULTI_COUNT} 题（{politicsFullPlan.multiCount * 2}分）
                  </span>
                  <span className="text-indigo-700">
                    原题位命中 {politicsFullPlan.exactMatchCount} 题
                    {politicsFullPlan.dimensionFallbackCount > 0
                      ? ` · 同科补位 ${politicsFullPlan.dimensionFallbackCount} 题`
                      : ""}
                    {politicsFullPlan.typeFallbackCount > 0
                      ? ` · 同题型补足 ${politicsFullPlan.typeFallbackCount} 题`
                      : ""}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {POLITICS_FIVE_DIMENSIONS.map((dim) => (
                    <span
                      key={dim}
                      className="px-2 py-0.5 rounded-md bg-white/85 border border-indigo-200/80 text-slate-700 font-medium"
                    >
                      {dim} {politicsFullPlan.dimensionCounts[dim] || 0}
                    </span>
                  ))}
                </div>

                {!politicsFullPlan.isCompleteFullPaper && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-medium leading-relaxed">
                    当前错题池可用单选 {politicsFullPlan.poolSingleCount} 题、多选 {politicsFullPlan.poolMultiCount} 题，不足标准 16 单选 + 17 多选；已按可用题量尽量组成仿真整卷（{politicsFullPlan.totalQuestions} 题 · {politicsFullPlan.totalPoints} 分）。
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Strategy & Count */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                <span>2. 抽题与排序策略</span>
              </label>
              <div className="space-y-1.5">
                {STRATEGY_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setStrategy(opt.key);
                      if (opt.key === "random") {
                        setRandomRollSeed((s) => s + 1);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                      strategy === opt.key
                        ? "bg-indigo-50 border-indigo-500 text-indigo-900"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="font-bold flex items-center justify-between">
                      <span>{opt.label}</span>
                      {strategy === opt.key && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <div className="text-[11px] text-slate-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {isPoliticsFullMode && politicsFullPlan ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700">
                    3. 整卷配比与题号排布
                  </label>
                  {strategy === "random" && politicsFullPlan.totalQuestions > 0 && (
                    <button
                      type="button"
                      onClick={() => setRandomRollSeed((s) => s + 1)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>换一组抽题</span>
                    </button>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      第一部分 · 单项选择题
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-bold text-slate-700">
                      {politicsFullPlan.singleCount > 0
                        ? `第 1–${politicsFullPlan.singleCount} 题 · ${politicsFullPlan.singleCount}分`
                        : "0 题"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      第二部分 · 多项选择题
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-bold text-purple-700">
                      {politicsFullPlan.multiCount > 0
                        ? `第 ${politicsFullPlan.singleCount + 1}–${politicsFullPlan.totalQuestions} 题 · ${politicsFullPlan.multiCount * 2}分`
                        : "0 题"}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 text-slate-500 leading-relaxed">
                    规则：先按真题第 1–33 题标准题位精准匹配，题位空缺时同板块补位，仍不足则全局同题型补足 16 单选 + 17 多选；多选严格全对得分。
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="font-bold text-slate-700 flex items-center justify-between">
                  <span>3. 抽题数量（最多 {customPoolLength} 题）</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={customPoolLength === 0}
                      onClick={() => setQuestionCount(Math.min(n, customPoolLength))}
                      className={`px-3 py-1.5 rounded-lg border font-bold transition cursor-pointer disabled:opacity-40 ${
                        effectiveCount === n
                          ? "bg-indigo-600 border-indigo-600 text-white"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {n}题
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={customPoolLength === 0}
                    onClick={() => setQuestionCount(customPoolLength)}
                    className={`px-3 py-1.5 rounded-lg border font-bold transition cursor-pointer disabled:opacity-40 ${
                      customPoolLength > 0 && effectiveCount === customPoolLength
                        ? "bg-indigo-600 border-indigo-600 text-white"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    全部 ({customPoolLength})
                  </button>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-slate-500">自定义题数：</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, customPoolLength)}
                    disabled={customPoolLength === 0}
                    value={customPoolLength === 0 ? 0 : effectiveCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        setQuestionCount(Math.max(1, Math.min(val, customPoolLength)));
                      }
                    }}
                    className="w-24 px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-slate-800 outline-none focus:border-indigo-500"
                  />
                  <span className="text-slate-400">题</span>
                </div>
              </div>
            )}
          </div>

          {/* 4. Paper Metadata & Exam Options */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">试卷名称</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setIsCustomTitle(true);
                    setErrorMsg(null);
                  }}
                  placeholder="请输入自定义错题试卷名称"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-slate-800 font-semibold outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>考试时长（分钟）</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setIsCustomDuration(true);
                    setDurationMinutes(Number.isNaN(val) ? 10 : Math.max(1, Math.min(300, val)));
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-slate-800 font-semibold outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">答题与判分模式</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAnswerMode("official")}
                    className={`px-3 py-2 rounded-xl border font-semibold transition cursor-pointer ${
                      answerMode === "official"
                        ? "bg-indigo-50 border-indigo-500 text-indigo-900"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    模考模式（交卷批改）
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswerMode("practice")}
                    className={`px-3 py-2 rounded-xl border font-semibold transition cursor-pointer ${
                      answerMode === "practice"
                        ? "bg-indigo-50 border-indigo-500 text-indigo-900"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    练习模式（随时看解析）
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Shuffle className="w-3.5 h-3.5 text-slate-400" />
                  <span>考试偏好</span>
                </label>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 font-semibold">
                    <input
                      type="checkbox"
                      checked={shuffleOptions}
                      onChange={(e) => setShuffleOptions(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>选项乱序</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 font-semibold">
                    <input
                      type="checkbox"
                      checked={allowPrev}
                      onChange={(e) => setAllowPrev(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>允许回改</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 font-semibold">
                    <input
                      type="checkbox"
                      checked={autoSubmit}
                      onChange={(e) => setAutoSubmit(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>超时自动交卷</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {savedBannerMsg && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{savedBannerMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setSavedBannerMsg(null)}
                className="text-emerald-600 hover:text-emerald-800 px-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-10 bg-white/95 backdrop-blur border-t border-slate-100 px-5 sm:px-6 py-4 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            {savedBannerMsg ? "完成关闭" : "取消"}
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {source !== "selected" && (
              <button
                type="button"
                disabled={candidatePool.length === 0 || effectiveCount === 0}
                onClick={() => handleBuild("save_and_next")}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition cursor-pointer disabled:opacity-45"
              >
                <PlusCircle className="w-4 h-4 text-emerald-600" />
                <span>存库并继续下一套</span>
              </button>
            )}
            <button
              type="button"
              disabled={candidatePool.length === 0 || effectiveCount === 0}
              onClick={() => handleBuild("save")}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer disabled:opacity-45"
            >
              <BookmarkPlus className="w-4 h-4 text-indigo-600" />
              <span>存入我的试卷库</span>
            </button>
            <button
              type="button"
              disabled={candidatePool.length === 0 || effectiveCount === 0}
              onClick={() => handleBuild("start")}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-45"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>
                立即组卷开考 ({effectiveCount} 题
                {isPoliticsFullMode && politicsFullPlan && politicsFullPlan.totalQuestions > 0
                  ? ` · ${politicsFullPlan.totalPoints} 分`
                  : ""}
                )
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
