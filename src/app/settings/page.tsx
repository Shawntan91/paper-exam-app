"use client";

import React, { useEffect, useState, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Header from "@/components/common/Header";
import {
  loadDraftExam,
  deleteDraftExam,
  loadExam,
  loadExamAsync,
  loadExamResult,
  getRecentExams,
  saveActiveExam,
  saveUserExamOptions,
  loadUserExamOptions,
  setRememberOptionsEnabled,
  isRememberOptionsEnabled,
  DEFAULT_USER_EXAM_OPTIONS,
  UserExamOptions,
} from "@/utils/storage";
import { Exam, ExamSettings } from "@/types/exam";
import { OptionKey, Question } from "@/types/question";
import { canonicalChoiceAnswer } from "@/utils/answerUtils";
import { getBuiltinExamApiUrl, isBuiltinExamId } from "@/utils/examSubject";
import { Clock, Sliders, Play, Shuffle, Flag, Undo2, CheckSquare, BookmarkCheck, RotateCcw, Sparkles } from "lucide-react";

const ALL_OPT_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

function shuffleQuestionOptionsAndRemap(q: Question): Question {
  if (q.type === "fill_in_blank" || !q.options) return q;

  const presentEntries = ALL_OPT_KEYS
    .filter((k) => q.options[k] !== undefined && q.options[k] !== null && q.options[k]!.trim() !== "")
    .map((k) => ({ origKey: k, text: q.options[k]! }));

  if (presentEntries.length <= 1) return q;

  const permuted = [...presentEntries];
  for (let i = permuted.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [permuted[i], permuted[j]] = [permuted[j], permuted[i]];
  }

  const targetKeys = presentEntries.map((e) => e.origKey);
  const newOptions: Question["options"] = {};
  const origToNew: Record<string, OptionKey> = {};

  permuted.forEach((entry, idx) => {
    const newKey = targetKeys[idx];
    newOptions[newKey] = entry.text;
    origToNew[entry.origKey] = newKey;
  });

  const remapAnswerStr = (ans?: string | null): string | null | undefined => {
    if (!ans) return ans;
    const canon = canonicalChoiceAnswer(ans);
    if (!canon) return ans;
    return canon
      .split("")
      .map((ch) => origToNew[ch] || ch)
      .sort()
      .join("");
  };

  return {
    ...q,
    options: newOptions,
    officialAnswer: remapAnswerStr(q.officialAnswer),
    verifiedAnswer: remapAnswerStr(q.verifiedAnswer),
    aiAnswer: remapAnswerStr(q.aiAnswer),
    optionsShuffled: true,
  };
}

function SettingsForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawExamIdParam = searchParams.get("examId") || searchParams.get("id");
  const examIdParam = rawExamIdParam === "exam-mw0rratp-4i0a" ? "kaoyan-english-2012" : rawExamIdParam;
  const isRetakeParam = searchParams.get("retake") === "true";
  const isContinueParam = searchParams.get("continue") === "true";

  const [rawQuestions, setRawQuestions] = useState<Question[]>([]);
  const [noExamContext, setNoExamContext] = useState(false);
  const [title, setTitle] = useState("在线选择题练习");
  const [defaultTitle, setDefaultTitle] = useState("在线选择题练习");
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [answerMode, setAnswerMode] = useState<"official" | "ai" | "practice">("official");

  // "记忆我选项" (Remember my options) state
  const [rememberOptions, setRememberOptions] = useState<boolean>(true);
  const [hasLoadedSavedOptions, setHasLoadedSavedOptions] = useState<boolean>(false);
  const [existingAnswers, setExistingAnswers] = useState<Record<string, string> | null>(null);
  const [keepPastAnswers, setKeepPastAnswers] = useState<boolean>(false);

  // Settings states
  const [selectedCountOption, setSelectedCountOption] = useState<string>("all");
  const [customCount, setCustomCount] = useState<number>(10);
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(20);
  const [selectedSectionKeys, setSelectedSectionKeys] = useState<string[]>([]);

  const [selectedDurationOption, setSelectedDurationOption] = useState<number>(60);
  const [customDuration, setCustomDuration] = useState<number>(45);

  const [allowPrev, setAllowPrev] = useState(true);
  const [allowMark, setAllowMark] = useState(true);
  const [autoSubmit, setAutoSubmit] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  useEffect(() => {
    let questionsToUse: Question[] = [];
    let titleToUse = "在线选择题练习";
    let modeToUse: "official" | "ai" | "practice" = "official";

    if (examIdParam) {
      // 优先从官方题库 API 拉取完整试卷（如 858 的 30 题、英语的 45 题、政治的 33 题），确保“题库总计”永不被随机抽题会话改写
      const cleanExamId = examIdParam.replace(/-retake-.*$/, "");
      const apiUrl = getBuiltinExamApiUrl(cleanExamId);
      const isBuiltin = Boolean(apiUrl) || isBuiltinExamId(cleanExamId);

      const existing = loadExam(examIdParam);
      if (existing) {
        questionsToUse =
          (existing as any).masterQuestions &&
          (existing as any).masterQuestions.length > existing.questions.length
            ? (existing as any).masterQuestions
            : existing.questions;
        titleToUse = existing.title;
        modeToUse = existing.answerMode;
        if (existing.answers && Object.keys(existing.answers).length > 0) {
          setExistingAnswers(existing.answers);
          // 仅在显式点击“继续上次作答”且非重考模式时保留历史作答；默认/全新重考必须清空作答与计时
          setKeepPastAnswers(isContinueParam && !isRetakeParam);
        }
        if (questionsToUse.length === 0) {
          const { loadExamAsync } = require("@/utils/storage");
          Promise.resolve(loadExamAsync(examIdParam)).then((hydrated: any) => {
            const hqs =
              hydrated?.masterQuestions && hydrated.masterQuestions.length > (hydrated?.questions?.length || 0)
                ? hydrated.masterQuestions
                : hydrated?.questions || [];
            if (hqs.length > 0) {
              setRawQuestions(hqs);
              setCustomCount(Math.min(10, hqs.length));
            }
          });
        }
      } else {
        const existingRes = loadExamResult(examIdParam);
        if (existingRes && existingRes.questionDetails && existingRes.questionDetails.length > 0) {
          questionsToUse = existingRes.questionDetails.map((d) => d.question).filter(Boolean);
          titleToUse = existingRes.title || titleToUse;
        }
      }

      if (isBuiltin && apiUrl) {
        let isSubscribed = true;
        (async () => {
          try {
            const res = await fetch(apiUrl);
            if (res.ok) {
              const data = await res.json();
              const qs = data.questions || [];
              if (qs.length > 0 && isSubscribed) {
                const resolvedTitle = data.title?.trim() || "在线选择题练习";
                setNoExamContext(false);
                setRawQuestions(qs);
                setTitle(resolvedTitle);
                setDefaultTitle(resolvedTitle);
                setTitleError(null);
                setAnswerMode("official");
                setCustomCount(Math.min(10, qs.length));
                return;
              }
            }
          } catch {}
          if (questionsToUse.length === 0 && isSubscribed) {
            setNoExamContext(true);
          }
        })();
        if (questionsToUse.length === 0) {
          return () => {
            isSubscribed = false;
          };
        }
      }
    }

    if (questionsToUse.length === 0) {
      const draft = loadDraftExam();
      if (draft && draft.questions && draft.questions.length > 0) {
        questionsToUse = draft.questions;
        titleToUse = draft.title || "在线选择题练习";
        modeToUse = (draft.answerMode as any) || "official";
      }
    }

    // 裸访 /settings（无 ?examId= 且无草稿）：自动回退到最近一套试卷，不再静默跳转 /upload
    if (questionsToUse.length === 0 && !examIdParam) {
      const recentList = getRecentExams();
      if (recentList.length > 0) {
        let isSubscribed = true;
        (async () => {
          for (const rec of recentList.slice(0, 3)) {
            try {
              const ex = await loadExamAsync(rec.id);
              const qs =
                (ex as any)?.masterQuestions &&
                (ex as any).masterQuestions.length > (ex?.questions?.length || 0)
                  ? (ex as any).masterQuestions
                  : ex?.questions || [];
              if (qs.length > 0 && isSubscribed) {
                const qLen = qs.length;
                const recDur =
                  qLen <= 15 ? 20 : qLen <= 25 ? 30 : qLen <= 45 ? 60 : qLen <= 70 ? 120 : 180;
                const resolvedTitle = (ex?.title || rec.title || "").trim() || "在线选择题练习";
                setNoExamContext(false);
                setRawQuestions(qs);
                setTitle(resolvedTitle);
                setDefaultTitle(resolvedTitle);
                setTitleError(null);
                setAnswerMode(ex?.answerMode || "official");
                setCustomCount(Math.min(10, qs.length));
                setSelectedDurationOption(recDur);
                setCustomDuration(recDur);
                return;
              }
            } catch {}
          }
          if (isSubscribed) setNoExamContext(true);
        })();
        return () => {
          isSubscribed = false;
        };
      }
    }

    if (questionsToUse.length === 0) {
      setNoExamContext(true);
      return;
    }
    setNoExamContext(false);

    const cleanInitialTitle = (titleToUse || "").trim() || "在线选择题练习";
    setRawQuestions(questionsToUse);
    setTitle(cleanInitialTitle);
    setDefaultTitle(cleanInitialTitle);
    setTitleError(null);
    setAnswerMode(modeToUse);
    setCustomCount(Math.min(10, questionsToUse.length));

    const qLen = questionsToUse.length;
    const recommendedDuration =
      qLen <= 15 ? 20 : qLen <= 25 ? 30 : qLen <= 45 ? 60 : qLen <= 70 ? 120 : 180;

    // Load remembered options
    const shouldRemember = isRememberOptionsEnabled();
    setRememberOptions(shouldRemember);
    if (shouldRemember) {
      const saved = loadUserExamOptions();
      if (saved) {
        const DURATION_PRESETS = [10, 20, 30, 60, 90, 120, 180];
        const COUNT_PRESETS = ["all", "10", "20", "30"];

        if (saved.selectedCountOption) {
          if (COUNT_PRESETS.includes(saved.selectedCountOption) || saved.selectedCountOption === "custom") {
            setSelectedCountOption(saved.selectedCountOption);
          } else {
            setSelectedCountOption("all");
          }
        }
        if (typeof saved.customCount === "number") setCustomCount(Math.min(saved.customCount, questionsToUse.length));

        if (typeof saved.selectedDurationOption === "number") {
          if (DURATION_PRESETS.includes(saved.selectedDurationOption)) {
            setSelectedDurationOption(saved.selectedDurationOption);
          } else if (saved.selectedDurationOption === -1) {
            if (typeof saved.customDuration === "number" && saved.customDuration >= 1 && saved.customDuration < 300) {
              setSelectedDurationOption(-1);
              setCustomDuration(saved.customDuration);
            } else {
              setSelectedDurationOption(recommendedDuration);
            }
          } else if (saved.selectedDurationOption >= 1 && saved.selectedDurationOption < 300) {
            // 若之前保存为自定义分钟数，规范化映射为 -1 并回填自定义输入框，避免多项同时高亮或无高亮
            setSelectedDurationOption(-1);
            setCustomDuration(saved.selectedDurationOption);
          } else {
            // 过滤旧测试遗留的 999 等异常占位分钟数，按题量推算默认时长
            setSelectedDurationOption(recommendedDuration);
          }
        } else {
          setSelectedDurationOption(recommendedDuration);
        }
        if (typeof saved.customDuration === "number" && saved.customDuration >= 1 && saved.customDuration < 300) {
          setCustomDuration(saved.customDuration);
        } else {
          setCustomDuration(recommendedDuration);
        }
        if (typeof saved.allowPrev === "boolean") setAllowPrev(saved.allowPrev);
        if (typeof saved.allowMark === "boolean") setAllowMark(saved.allowMark);
        if (typeof saved.autoSubmit === "boolean") setAutoSubmit(saved.autoSubmit);
        if (typeof saved.shuffleQuestions === "boolean") setShuffleQuestions(saved.shuffleQuestions);
        if (typeof saved.shuffleOptions === "boolean") setShuffleOptions(saved.shuffleOptions);
      } else {
        setSelectedDurationOption(recommendedDuration);
        setCustomDuration(recommendedDuration);
      }
    } else {
      setSelectedDurationOption(recommendedDuration);
      setCustomDuration(recommendedDuration);
    }
    setHasLoadedSavedOptions(true);
  }, [examIdParam, isContinueParam, isRetakeParam, router]);

  // 实时自动持久化用户选项（只要开启了“记忆我选项”，用户任何点击调整立即自动保存，刷新不丢失）
  useEffect(() => {
    if (!hasLoadedSavedOptions) return;
    if (rememberOptions) {
      saveUserExamOptions({
        selectedCountOption,
        customCount,
        selectedDurationOption,
        customDuration,
        allowPrev,
        allowMark,
        autoSubmit,
        shuffleQuestions,
        shuffleOptions,
        answerMode,
      });
    }
  }, [
    hasLoadedSavedOptions,
    rememberOptions,
    selectedCountOption,
    customCount,
    selectedDurationOption,
    customDuration,
    allowPrev,
    allowMark,
    autoSubmit,
    shuffleQuestions,
    shuffleOptions,
    answerMode,
  ]);

  const handleResetToDefaults = () => {
    const qLen = rawQuestions.length;
    const recDuration =
      qLen <= 15 ? 20 : qLen <= 25 ? 30 : qLen <= 45 ? 60 : qLen <= 70 ? 120 : 180;
    setSelectedCountOption(DEFAULT_USER_EXAM_OPTIONS.selectedCountOption);
    setCustomCount(Math.min(10, qLen || 10));
    setSelectedDurationOption(recDuration);
    setCustomDuration(recDuration);
    setAllowPrev(DEFAULT_USER_EXAM_OPTIONS.allowPrev);
    setAllowMark(DEFAULT_USER_EXAM_OPTIONS.allowMark);
    setAutoSubmit(DEFAULT_USER_EXAM_OPTIONS.autoSubmit);
    setShuffleQuestions(DEFAULT_USER_EXAM_OPTIONS.shuffleQuestions);
    setShuffleOptions(DEFAULT_USER_EXAM_OPTIONS.shuffleOptions);
    setHasLoadedSavedOptions(false);
  };

  const handleToggleRememberOptions = (enabled: boolean) => {
    setRememberOptions(enabled);
    setRememberOptionsEnabled(enabled);
    if (enabled) {
      saveUserExamOptions({
        selectedCountOption,
        customCount,
        selectedDurationOption,
        customDuration,
        allowPrev,
        allowMark,
        autoSubmit,
        shuffleQuestions,
        shuffleOptions,
        answerMode,
      });
    }
  };

  const handleStartExam = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError("请输入试卷名称后再开始考试");
      titleInputRef.current?.focus();
      titleInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    let pool = [...rawQuestions];

    let targetCount = pool.length;
    if (selectedCountOption === "custom") {
      targetCount = Math.max(1, Math.min(customCount, pool.length));
    } else if (selectedCountOption !== "all") {
      targetCount = Math.min(parseInt(selectedCountOption, 10), pool.length);
    }

    // Store original number and cloze blank info before any potential shuffling
    pool = pool.map((q) => ({
      ...q,
      originalNumber: q.originalNumber || q.number,
      clozeBlankNumber:
        q.clozeBlankNumber || (q.isCloze ? q.originalNumber || q.number : undefined),
    }));

    if (selectedCountOption === "range") {
      if (selectedSectionKeys.length > 0) {
        pool = pool.filter((q) => {
          const sKey = q.passageId || q.passageTitle || (q.isCloze ? "cloze" : (q as any).isPartB ? "part-b" : "");
          return selectedSectionKeys.includes(sKey);
        });
      } else {
        const lo = Math.max(1, Math.min(rangeStart, rangeEnd));
        const hi = Math.min(rawQuestions.length, Math.max(rangeStart, rangeEnd));
        pool = pool.filter((q) => {
          const num = q.originalNumber || q.number;
          return num >= lo && num <= hi;
        });
      }
      if (pool.length === 0) {
        pool = [...rawQuestions];
      }
    } else if (shuffleQuestions || selectedCountOption !== "all") {
      if (selectedCountOption !== "all") {
        // Randomly pick targetCount questions
        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        pool = shuffled.slice(0, targetCount);

        // Keep passage-dependent questions (especially Cloze and Reading) in their natural sequential order!
        pool.sort((a, b) => {
          const aPass = a.passageId || (a.isCloze ? "cloze" : "");
          const bPass = b.passageId || (b.isCloze ? "cloze" : "");
          if (aPass && aPass === bPass) {
            return (
              (a.clozeBlankNumber || a.originalNumber || a.number) -
              (b.clozeBlankNumber || b.originalNumber || b.number)
            );
          }
          return (a.originalNumber || a.number) - (b.originalNumber || b.number);
        });
      } else if (shuffleQuestions) {
        // Group questions by passage so passage questions stay together in sequential order
        const passageGroups: Record<string, Question[]> = {};
        const standalone: Question[] = [];

        pool.forEach((q) => {
          const passKey = q.passageId || (q.isCloze ? "cloze" : null);
          if (passKey) {
            if (!passageGroups[passKey]) passageGroups[passKey] = [];
            passageGroups[passKey].push(q);
          } else {
            standalone.push(q);
          }
        });

        // Ensure internal passage questions are sorted by original blank/question order
        Object.values(passageGroups).forEach((grp) => {
          grp.sort(
            (a, b) =>
              (a.clozeBlankNumber || a.originalNumber || a.number) -
              (b.clozeBlankNumber || b.originalNumber || b.number)
          );
        });

        // Shuffle passage blocks and standalone questions
        const combinedBlocks: Question[][] = [
          ...Object.values(passageGroups),
          ...standalone.map((q) => [q]),
        ].sort(() => Math.random() - 0.5);

        pool = combinedBlocks.flat();
      }
    } else {
      pool = pool.slice(0, targetCount);
    }

    const finalQuestions: Question[] = pool.map((q, idx) => {
      const processed = shuffleOptions ? shuffleQuestionOptionsAndRemap(q) : { ...q, options: { ...q.options } };
      return {
        ...processed,
        originalNumber: processed.originalNumber || processed.number,
        clozeBlankNumber:
          processed.clozeBlankNumber || (processed.isCloze ? processed.originalNumber || processed.number : undefined),
        number: idx + 1,
      };
    });

    const durationMinutes =
      selectedDurationOption === -1 ? Math.max(1, customDuration) : selectedDurationOption;

    const draftExam = loadDraftExam();
    const { classifyExamSubject, createNamespacedExamId, inferExamSource } = require("@/utils/examSubject");
    const targetSubject = classifyExamSubject(
      examIdParam || draftExam?.id,
      draftExam?.title || trimmedTitle
    );
    const examId =
      examIdParam ||
      (draftExam?.id && !draftExam.id.startsWith("exam-") ? draftExam.id : null) ||
      createNamespacedExamId(targetSubject, "custom");
    const examSource = inferExamSource(examId, draftExam?.source);

    // Save user exam options if remember options is enabled
    if (rememberOptions) {
      saveUserExamOptions({
        selectedCountOption,
        customCount,
        selectedDurationOption,
        customDuration,
        allowPrev,
        allowMark,
        autoSubmit,
        shuffleQuestions,
        shuffleOptions,
        answerMode,
      });
      setRememberOptionsEnabled(true);
    } else {
      setRememberOptionsEnabled(false);
    }

    const exam: Exam = {
      id: examId,
      subject: targetSubject,
      source: examSource,
      title: trimmedTitle,
      questions: finalQuestions,
      masterQuestions: rawQuestions,
      originalTotalQuestions: rawQuestions.length,
      isPartialSelection: finalQuestions.length < rawQuestions.length,
      duration: durationMinutes * 60,
      startTime: Date.now(),
      answers: keepPastAnswers && existingAnswers ? existingAnswers : {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "in_progress",
      answerMode,
      settings: {
        title: trimmedTitle,
        questionCount: finalQuestions.length,
        durationMinutes,
        allowPrev,
        allowMark,
        autoSubmit,
        shuffleQuestions,
        shuffleOptions,
        answerMode,
      },
    };

    saveActiveExam(exam);
    if (!examIdParam) {
      deleteDraftExam();
    }
    router.push(`/exam/${examId}`);
  };

  if (noExamContext) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
          <Sliders className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-bold text-slate-900">请先选择或导入一套试卷</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            当前暂无待配置试卷或已保存的做题记录。您可以前往首页选择题库开考，或上传导入自定义试卷；也可以先将考试偏好恢复为系统默认设置。
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleResetToDefaults}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>恢复默认设置</span>
          </button>
          <Link
            href="/upload"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition"
          >
            <span>前往上传试卷</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition"
          >
            <span>返回首页选择题库</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-8 shadow-sm space-y-8 min-w-0 max-w-full overflow-x-hidden">
      {/* Remember My Options Card */}
      <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-blue-50/60 border border-blue-200/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
            <BookmarkCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900">记忆我选项功能</h4>
              {rememberOptions && (
                <span className="px-2 py-0.5 bg-blue-600/10 text-blue-700 text-[10px] font-bold rounded-full border border-blue-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                  <span>已开启自动记忆</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              开启后系统将自动保存您的题量、时长、做题规则等偏好选项，下次上传试卷直接套用。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleResetToDefaults}
            className="text-[11px] text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition cursor-pointer whitespace-nowrap shrink-0"
            title="恢复系统默认设置"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>恢复默认</span>
          </button>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={rememberOptions}
              onChange={(e) => handleToggleRememberOptions(e.target.checked)}
              className="sr-only peer"
            />
            <div
              style={rememberOptions ? { backgroundColor: "#2563eb" } : undefined}
              className={`w-11 h-6 rounded-full border peer peer-focus:outline-none peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-400 after:border after:rounded-full after:h-5 after:w-5 after:shadow-xs after:transition-all ${
                rememberOptions
                  ? "!bg-blue-600 !border-blue-600 remember-toggle-active"
                  : "bg-slate-300 border-slate-400 toggle-track-off"
              }`}
            ></div>
          </label>
        </div>
      </div>

      {/* Section 1: Title */}
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 mb-2">
          <label htmlFor="exam-title-input" className="block text-sm font-bold text-slate-800">
            试卷名称 <span className="text-rose-500">*</span>
          </label>
          {!title.trim() && (
            <button
              type="button"
              onClick={() => {
                setTitle(defaultTitle);
                setTitleError(null);
              }}
              className="text-[11px] font-semibold text-blue-600 hover:underline whitespace-nowrap cursor-pointer"
            >
              填入默认标题
            </button>
          )}
        </div>
        <input
          id="exam-title-input"
          ref={titleInputRef}
          type="text"
          value={title}
          placeholder="请输入试卷名称（必填）"
          aria-invalid={Boolean(titleError)}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) setTitleError(null);
          }}
          className={`w-full min-w-0 max-w-full box-border px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 font-medium text-slate-900 ${
            titleError
              ? "border-rose-500 focus:ring-rose-500 bg-rose-50/40"
              : "border-slate-300 focus:ring-blue-500"
          }`}
        />
        {titleError && (
          <p className="mt-1.5 text-xs font-medium text-rose-600">
            {titleError}
          </p>
        )}
      </div>

      {/* Section 2: Question Count */}
      <div>
        <label className="block text-sm font-bold text-slate-800 mb-3">
          题目数量 <span className="text-xs font-normal text-slate-400">（题库总计 {rawQuestions.length} 题）</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 mb-3">
          {[
            { label: "全部", val: "all" },
            { label: "随机10题", val: "10" },
            { label: "随机20题", val: "20" },
            { label: "随机30题", val: "30" },
            { label: "随机50题", val: "50" },
            { label: "指定范围", val: "range" },
            { label: "自定义", val: "custom" },
          ]
            .filter((item) => {
              if (item.val === "all" || item.val === "custom" || item.val === "range") return true;
              return parseInt(item.val, 10) < rawQuestions.length;
            })
            .map((item) => {
            const isSelected = selectedCountOption === item.val;
            return (
              <button
                key={item.val}
                type="button"
                onClick={() => setSelectedCountOption(item.val)}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition ${
                  isSelected
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {selectedCountOption === "range" && (() => {
          const sectionMap = new Map<string, { key: string; label: string; minNum: number; maxNum: number; count: number }>();
          rawQuestions.forEach((q) => {
            const sKey = q.passageId || q.passageTitle || (q.isCloze ? "cloze" : (q as any).isPartB ? "part-b" : "");
            if (!sKey) return;
            const num = q.originalNumber || q.number;
            const rawTitle = q.passageTitle || (q.isCloze ? "完形填空" : (q as any).isPartB ? "Part B 新题型" : sKey);
            const shortTitle = rawTitle
              .replace(/^Section\s+[IVX]+\s+Use of English\s*/i, "")
              .replace(/^Section\s+[IVX]+\s+Reading Comprehension\s+Part\s+A\s*·\s*/i, "阅读 ")
              .replace(/^Section\s+[IVX]+\s+Part\s+B\s*/i, "Part B ")
              .trim();
            const existing = sectionMap.get(sKey);
            if (!existing) {
              sectionMap.set(sKey, { key: sKey, label: shortTitle || rawTitle, minNum: num, maxNum: num, count: 1 });
            } else {
              existing.minNum = Math.min(existing.minNum, num);
              existing.maxNum = Math.max(existing.maxNum, num);
              existing.count += 1;
            }
          });
          const sections = Array.from(sectionMap.values());
          const lo = Math.max(1, Math.min(rangeStart, rangeEnd));
          const hi = Math.min(rawQuestions.length, Math.max(rangeStart, rangeEnd));
          const activeCount =
            selectedSectionKeys.length > 0
              ? rawQuestions.filter((q) =>
                  selectedSectionKeys.includes(
                    q.passageId || q.passageTitle || (q.isCloze ? "cloze" : (q as any).isPartB ? "part-b" : "")
                  )
                ).length
              : rawQuestions.filter((q) => {
                  const n = q.originalNumber || q.number;
                  return n >= lo && n <= hi;
                }).length;

          return (
            <div className="mt-3 p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3">
              {sections.length > 1 && (
                <div>
                  <div className="text-xs font-bold text-slate-700 mb-2">
                    按篇/专项精准选择（可多选，不随机打乱）：
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sections.map((sec) => {
                      const active = selectedSectionKeys.includes(sec.key);
                      return (
                        <button
                          key={sec.key}
                          type="button"
                          onClick={() => {
                            setSelectedSectionKeys((prev) =>
                              prev.includes(sec.key) ? prev.filter((k) => k !== sec.key) : [...prev, sec.key]
                            );
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"
                          }`}
                        >
                          {sec.label}（{sec.minNum}-{sec.maxNum}题）
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">或指定连续题号：</span>
                <span>第</span>
                <input
                  type="number"
                  min={1}
                  max={rawQuestions.length}
                  value={rangeStart}
                  onChange={(e) => {
                    setSelectedSectionKeys([]);
                    setRangeStart(Math.min(rawQuestions.length, Math.max(1, Number(e.target.value) || 1)));
                  }}
                  className="w-16 px-2.5 py-1 border border-slate-300 rounded-lg text-xs bg-white font-mono"
                />
                <span>题 到 第</span>
                <input
                  type="number"
                  min={1}
                  max={rawQuestions.length}
                  value={rangeEnd}
                  onChange={(e) => {
                    setSelectedSectionKeys([]);
                    setRangeEnd(Math.min(rawQuestions.length, Math.max(1, Number(e.target.value) || 1)));
                  }}
                  className="w-16 px-2.5 py-1 border border-slate-300 rounded-lg text-xs bg-white font-mono"
                />
                <span>题</span>
                <span className="ml-auto font-bold text-blue-700">已选 {activeCount} 题</span>
              </div>
            </div>
          );
        })()}

        {selectedCountOption === "custom" && (
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-slate-600">抽取题数：</span>
            <input
              type="number"
              min={1}
              max={rawQuestions.length}
              value={customCount}
              onFocus={() => setSelectedCountOption("custom")}
              onChange={(e) => {
                setSelectedCountOption("custom");
                setCustomCount(Math.min(rawQuestions.length, Math.max(1, Number(e.target.value) || 1)));
              }}
              className="w-24 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
            />
            <span className="text-xs text-slate-400">（不超过 {rawQuestions.length} 题）</span>
          </div>
        )}
      </div>

      {/* Section 3: Duration */}
      <div>
        <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-600" />
          <span>考试时间</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
          {[
            { label: "10分钟", val: 10 },
            { label: "20分钟", val: 20 },
            { label: "30分钟", val: 30 },
            { label: "60分钟", val: 60 },
            { label: "90分钟", val: 90 },
            { label: "120分钟", val: 120 },
            { label: "180分钟", val: 180 },
            { label: "自定义", val: -1 },
          ].map((item) => {
            const isSelected = selectedDurationOption === item.val;
            return (
              <button
                key={item.val}
                type="button"
                onClick={() => setSelectedDurationOption(item.val)}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                  isSelected
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {selectedDurationOption === -1 && (
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-slate-600">输入考试分钟：</span>
            <input
              type="number"
              min={1}
              max={600}
              value={customDuration}
              onFocus={() => setSelectedDurationOption(-1)}
              onChange={(e) => {
                setSelectedDurationOption(-1);
                setCustomDuration(Math.max(1, Number(e.target.value) || 1));
              }}
              className="w-24 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
            />
            <span className="text-xs text-slate-400">分钟</span>
          </div>
        )}
      </div>

      {/* Section 4: Rules & Options */}
      <div>
        <label className="block text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-blue-600" />
          <span>答题选项</span>
        </label>

        <div className="space-y-3">
          {/* Past Answers Retention Option */}
          {existingAnswers && Object.keys(existingAnswers).length > 0 && (
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-50 cursor-pointer transition shadow-xs">
              <div className="flex items-center gap-3">
                <BookmarkCheck className="w-5 h-5 text-indigo-600 flex-shrink-0" />
                <div>
                  <div className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                    <span>记忆并保留上次作答选项</span>
                    <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded-full text-[10px] font-bold font-mono">
                      含 {Object.keys(existingAnswers).length} 题答案
                    </span>
                  </div>
                  <div className="text-xs text-indigo-700/80 mt-0.5">勾选后将自动预填您上次选中的答案选项，方便快速复查或订正</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={keepPastAnswers}
                onChange={(e) => setKeepPastAnswers(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
              />
            </label>
          )}

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Undo2 className="w-4 h-4 text-slate-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">允许返回上一题</div>
                <div className="text-xs text-slate-400">关闭后考生不可回退查看或修改先前作答</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowPrev}
              onChange={(e) => setAllowPrev(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Flag className="w-4 h-4 text-slate-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">允许标记题目</div>
                <div className="text-xs text-slate-400">考生可对不确定的题目做小旗子标记</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowMark}
              onChange={(e) => setAllowMark(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-slate-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">倒计时归零自动交卷</div>
                <div className="text-xs text-slate-400">时间到强制自动提交，防止超时</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSubmit}
              onChange={(e) => setAutoSubmit(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Shuffle className="w-4 h-4 text-slate-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">打乱题目顺序</div>
                <div className="text-xs text-slate-400">题库题目乱序排列，防止顺序背题</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-3">
              <Shuffle className="w-4 h-4 text-slate-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">打乱选项顺序</div>
                <div className="text-xs text-slate-400">A/B/C/D 选项随机排列</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
          </label>
        </div>
      </div>

      {/* Action CTA */}
      <div className="pt-4 border-t border-slate-100 flex justify-end">
        <button
          type="button"
          onClick={handleStartExam}
          className="flex items-center gap-2.5 px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-base shadow-lg shadow-blue-500/25 transition transform hover:-translate-y-0.5"
        >
          <Play className="w-5 h-5 fill-white" />
          <span>开始考试</span>
        </button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-w-0 overflow-x-hidden">
      <Header title="考试设置" subtitle="配置题量、考试时长与答题规则" />
      <main className="flex-1 max-w-3xl mx-auto w-full min-w-0 px-4 sm:px-6 py-8 pb-24">
        <Suspense fallback={<div className="p-8 text-center text-slate-500">正在准备考试设置...</div>}>
          <SettingsForm />
        </Suspense>
      </main>
    </div>
  );
}
