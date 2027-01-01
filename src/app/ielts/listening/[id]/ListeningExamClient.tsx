"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/common/Header";
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Headphones,
  CheckCircle2,
  XCircle,
  FileText,
  Check,
  Award,
  Loader2,
  ZoomIn,
  X,
  AlertCircle,
  RefreshCw,
  Volume2,
  VolumeX,
  Flag,
  Clock,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Eye,
  BookX,
} from "lucide-react";
import {
  canonicalChoiceAnswer,
  estimateIeltsListeningBand,
  gradePairedChoiceGroup,
  isQuestionAnswerMatch,
} from "@/utils/answerUtils";
import { saveMistakesFromExamResult } from "@/utils/mistakeBank";
import { ExamResult, QuestionDetailResult } from "@/types/exam";
import { Question } from "@/types/question";

export interface ListeningPart {
  part: number;
  title: string;
  audioUrl: string;
  contextMarkdown?: string;
  imageUrl?: string;
  imageUrls?: string[];
  script?: string;
}

export interface ListeningQuestion {
  id: string;
  number: number;
  part: number;
  type: "single_choice" | "multiple_choice" | "fill_in_blank";
  points: number;
  maxSelections?: number;
  pairGroupId?: string;
  pairNumbers?: number[];
  pairOfficialAnswers?: string;
  questionType?: string;
  content: string;
  options: Record<string, string>;
  officialAnswer: string;
}

export interface ListeningExam {
  id: string;
  book: number;
  testNumber: number;
  title: string;
  subtitle: string;
  duration: number;
  totalPoints: number;
  parts: ListeningPart[];
  questions: ListeningQuestion[];
}

interface MarkdownBlankContext {
  questionByNumber: Map<number, ListeningQuestion>;
  answers: Record<string, string>;
  submitted: boolean;
  gradingPerQuestion: Record<string, { isCorrect: boolean; earned: number; max: number }>;
  onChangeAnswer: (qId: string, val: string) => void;
  onJumpToQuestion: (qNumber: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const INLINE_BLANK_SPLIT_RE = /((?:\*\*)?\(\d{1,2}\)(?:\*\*)?\s*(?:_{2,}|…+))/g;
const INLINE_BLANK_MATCH_RE = /^(?:\*\*)?\((\d{1,2})\)(?:\*\*)?\s*(?:_{2,}|…+)$/;

function renderInlineMarkdown(text: string, blankCtx?: MarkdownBlankContext): React.ReactNode {
  // First split out interactive blank placeholders like (1) _______ when blankCtx is available
  if (blankCtx && INLINE_BLANK_SPLIT_RE.test(text)) {
    INLINE_BLANK_SPLIT_RE.lastIndex = 0;
    const segments = text.split(INLINE_BLANK_SPLIT_RE);
    return segments.map((seg, sIdx) => {
      if (!seg) return null;
      const m = seg.match(INLINE_BLANK_MATCH_RE);
      if (m) {
        const qNum = parseInt(m[1], 10);
        const q = blankCtx.questionByNumber.get(qNum);
        if (q && q.type === "fill_in_blank") {
          const ua = blankCtx.answers[q.id] || "";
          const g = blankCtx.gradingPerQuestion[q.id];
          const isCorr = blankCtx.submitted && Boolean(g?.isCorrect);
          const isWrong = blankCtx.submitted && !isCorr;
          return (
            <span
              key={`blk-${sIdx}-${qNum}`}
              className="inline-flex items-center gap-1 align-middle my-0.5 mx-0.5 flex-wrap"
            >
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded bg-slate-800 text-white font-mono text-[10px] font-bold">
                {qNum}
              </span>
              <input
                type="text"
                value={ua}
                disabled={blankCtx.submitted}
                onChange={(e) => blankCtx.onChangeAnswer(q.id, e.target.value)}
                aria-label={`第 ${qNum} 题原位填空`}
                placeholder={`第${qNum}空`}
                className={`w-28 sm:w-36 px-2 py-0.5 rounded-lg border text-xs sm:text-sm font-semibold outline-none transition ${
                  blankCtx.submitted
                    ? isCorr
                      ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                      : "bg-rose-50 border-rose-400 text-rose-900"
                    : "bg-amber-50/50 border-amber-300 text-slate-900 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                }`}
              />
              {isWrong && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[11px] font-bold">
                  ✓ {q.officialAnswer}
                </span>
              )}
            </span>
          );
        }
        if (q) {
          const ua = (blankCtx.answers[q.id] || "").trim();
          return (
            <button
              key={`blk-btn-${sIdx}-${qNum}`}
              type="button"
              onClick={() => blankCtx.onJumpToQuestion(qNum)}
              className={`inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-lg border text-xs font-bold align-middle transition cursor-pointer ${
                ua
                  ? "bg-amber-50 border-amber-400 text-amber-900"
                  : "bg-slate-100 border-slate-300 text-slate-600 hover:bg-amber-50 hover:border-amber-300"
              }`}
              title={`点击定位到第 ${qNum} 题`}
            >
              <span className="font-mono">({qNum})</span>
              <span>{ua || "去作答"}</span>
            </button>
          );
        }
      }
      return <React.Fragment key={`seg-${sIdx}`}>{renderInlineMarkdown(seg)}</React.Fragment>;
    });
  }

  const trimmed = text.trim();
  // Support whole-span italic lines containing nested **bold** (e.g. *Write **ONE WORD ONLY** for each answer.*)
  if (
    trimmed.length > 2 &&
    trimmed.startsWith("*") &&
    !trimmed.startsWith("**") &&
    trimmed.endsWith("*") &&
    !trimmed.endsWith("**")
  ) {
    const inner = trimmed.slice(1, -1);
    const nonBold = inner.replace(/\*\*[^*]+\*\*/g, "");
    if (!nonBold.includes("*")) {
      return <em className="italic text-slate-600">{renderInlineMarkdown(inner, blankCtx)}</em>;
    }
  }

  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2 && !part.startsWith("**")) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-amber-100/80 text-amber-900 font-mono text-[0.9em] font-bold"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderSimpleMarkdown(md: string, blankCtx?: MarkdownBlankContext) {
  const lines = md.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const rows = tableLines
        .filter((l) => !/^\|[\s:\-|]+\|$/.test(l))
        .map((l) =>
          l
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim())
        );
      if (rows.length > 0) {
        blocks.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-3">
            <table className="w-full text-xs sm:text-sm border-collapse border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-100">
                <tr>
                  {rows[0].map((cell, ci) => (
                    <th key={ci} className="border border-slate-200 px-3 py-2 text-left font-bold text-slate-800">
                      {renderInlineMarkdown(cell, blankCtx)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr key={ri} className="bg-white even:bg-slate-50/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-200 px-3 py-2 text-slate-700 leading-relaxed">
                        {renderInlineMarkdown(cell, blankCtx)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-3 border-slate-200" />);
    } else if (/^#{1,4}\s+/.test(trimmed)) {
      const headingText = trimmed.replace(/^#{1,4}\s+/, "");
      const isSub = trimmed.startsWith("#### ");
      blocks.push(
        <h4
          key={`mh-${i}`}
          className={`${
            isSub ? "text-xs sm:text-sm font-extrabold text-slate-800" : "text-sm sm:text-base font-black text-slate-900"
          } mt-3 mb-1`}
        >
          {renderInlineMarkdown(headingText, blankCtx)}
        </h4>
      );
    } else if (trimmed.startsWith("**") && trimmed.endsWith("**") && trimmed.indexOf("**", 2) === trimmed.length - 2) {
      blocks.push(
        <h4 key={`h-${i}`} className="text-sm sm:text-base font-black text-slate-900 mt-3 mb-1">
          {trimmed.slice(2, -2)}
        </h4>
      );
    } else if (trimmed.startsWith("- ")) {
      const indent = line.startsWith("  - ");
      blocks.push(
        <div
          key={`li-${i}`}
          className={`text-xs sm:text-sm text-slate-700 leading-relaxed flex items-start gap-2 my-1 ${
            indent ? "pl-5" : "pl-1"
          }`}
        >
          <span className="text-amber-600 font-bold mt-0.5">•</span>
          <span className="flex-1">{renderInlineMarkdown(trimmed.slice(2), blankCtx)}</span>
        </div>
      );
    } else {
      blocks.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed mt-2">
          {renderInlineMarkdown(line, blankCtx)}
        </p>
      );
    }
    i++;
  }
  return blocks;
}

interface ListeningExamClientProps {
  initialExam: ListeningExam;
}

export default function ListeningExamClient({ initialExam }: ListeningExamClientProps) {
  const exam = initialExam;
  const examId = exam.id;
  const defaultDurationSec = exam.duration || 2100;

  const [activePart, setActivePart] = useState<number>(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedNumbers, setMarkedNumbers] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [syncedMistakeCount, setSyncedMistakeCount] = useState<number>(0);

  // Modals & UI panels
  const [showScript, setShowScript] = useState(false);
  const [scriptWarningAccepted, setScriptWarningAccepted] = useState(false);
  const [showScriptWarningModal, setShowScriptWarningModal] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showNavPalette, setShowNavPalette] = useState(true);
  const [highlightedQNum, setHighlightedQNum] = useState<number | null>(null);
  const [limitHintByKey, setLimitHintByKey] = useState<Record<string, string>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // In-page Listening exam countdown timer
  const [remainingSeconds, setRemainingSeconds] = useState<number>(defaultDurationSec);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const timerAutoStartedRef = useRef<boolean>(false);

  // Persistent per-part audio refs & state (prevents ERR_ABORTED and preloads all 4 durations)
  const audioRefs = useRef<Record<number, HTMLAudioElement | null>>({});
  const [reloadNonceByPart, setReloadNonceByPart] = useState<Record<number, number>>({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimesByPart, setCurrentTimesByPart] = useState<Record<number, number>>({});
  const [durationsByPart, setDurationsByPart] = useState<Record<number, number>>({});
  const [loadingByPart, setLoadingByPart] = useState<Record<number, boolean>>({});
  const [errorByPart, setErrorByPart] = useState<Record<number, boolean>>({});
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const pendingJumpRef = useRef<number | null>(null);

  // Hydrate saved answers, marks, and submission status from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`ielts_listening_${examId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.answers && typeof parsed.answers === "object") setAnswers(parsed.answers);
        if (Array.isArray(parsed.markedNumbers)) setMarkedNumbers(parsed.markedNumbers);
        if (parsed.submitted) setSubmitted(true);
        if (typeof parsed.syncedMistakeCount === "number") {
          setSyncedMistakeCount(parsed.syncedMistakeCount);
        }
      }
    } catch {}
  }, [examId]);

  // Sync metadata from already-ready <audio> elements (handles cached fast loads cleanly)
  useEffect(() => {
    for (const p of exam.parts) {
      const el = audioRefs.current[p.part];
      if (!el) continue;
      el.playbackRate = playbackRate;
      el.volume = volume;
      el.muted = isMuted;
      if (el.readyState >= 1 && Number.isFinite(el.duration) && el.duration > 0) {
        setDurationsByPart((prev) =>
          prev[p.part] === el.duration ? prev : { ...prev, [p.part]: el.duration }
        );
        setLoadingByPart((prev) => (prev[p.part] === false ? prev : { ...prev, [p.part]: false }));
      }
    }
  }, [exam.parts, reloadNonceByPart, playbackRate, volume, isMuted]);

  // In-page countdown timer tick
  useEffect(() => {
    if (!timerRunning || submitted) return;
    const id = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, submitted]);

  // ESC closes open modals
  useEffect(() => {
    if (!showSubmitConfirm && !showResetConfirm && !showScriptWarningModal && !zoomImageUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSubmitConfirm(false);
        setShowResetConfirm(false);
        setShowScriptWarningModal(false);
        setZoomImageUrl(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSubmitConfirm, showResetConfirm, showScriptWarningModal, zoomImageUrl]);

  const currentPartObj = useMemo(
    () => exam.parts.find((p) => p.part === activePart) || exam.parts[0],
    [exam.parts, activePart]
  );

  const partImages = useMemo(() => {
    if (!currentPartObj) return [];
    const list: string[] = [];
    if (currentPartObj.imageUrl) list.push(currentPartObj.imageUrl);
    if (Array.isArray(currentPartObj.imageUrls)) {
      for (const u of currentPartObj.imageUrls) {
        if (u && !list.includes(u)) list.push(u);
      }
    }
    return list;
  }, [currentPartObj]);

  const partQuestions = useMemo(
    () => exam.questions.filter((q) => q.part === activePart),
    [exam.questions, activePart]
  );

  const questionByNumber = useMemo(() => {
    const map = new Map<number, ListeningQuestion>();
    for (const q of exam.questions) {
      map.set(q.number, q);
    }
    return map;
  }, [exam.questions]);

  const hasInlineBlanksInContext = useMemo(() => {
    const md = currentPartObj?.contextMarkdown || "";
    return /(?:\*\*)?\(\d{1,2}\)(?:\*\*)?\s*(?:_{2,}|…+)/.test(md);
  }, [currentPartObj?.contextMarkdown]);

  // Group linked pair questions (e.g. Q17 & Q18) into ONE visual card while keeping 40 individual question slots
  const displayUnits = useMemo(() => {
    const units: Array<{
      key: string;
      isPair: boolean;
      questions: ListeningQuestion[];
      primary: ListeningQuestion;
    }> = [];
    const seenPairs = new Set<string>();
    for (const q of partQuestions) {
      if (q.pairGroupId) {
        if (seenPairs.has(q.pairGroupId)) continue;
        seenPairs.add(q.pairGroupId);
        const group = partQuestions
          .filter((x) => x.pairGroupId === q.pairGroupId)
          .sort((a, b) => a.number - b.number);
        units.push({
          key: q.pairGroupId,
          isPair: true,
          questions: group,
          primary: group[0],
        });
      } else {
        units.push({
          key: q.id,
          isPair: false,
          questions: [q],
          primary: q,
        });
      }
    }
    return units;
  }, [partQuestions]);

  // Switch active Part: pause other parts, optionally scroll cleanly to top
  const switchPart = useCallback(
    (nextPart: number, opts?: { scrollToTop?: boolean }) => {
      if (nextPart !== activePart) {
        Object.entries(audioRefs.current).forEach(([partKey, el]) => {
          if (el && Number(partKey) !== nextPart) {
            el.pause();
          }
        });
        setIsPlaying(false);
        setActivePart(nextPart);
      }
      if (opts?.scrollToTop !== false && typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [activePart]
  );

  const scrollToQuestionCard = useCallback((qNum: number) => {
    const el = document.getElementById(`listening-q-${qNum}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedQNum(qNum);
      setTimeout(() => {
        setHighlightedQNum((prev) => (prev === qNum ? null : prev));
      }, 1600);
    }
  }, []);

  const jumpToQuestion = useCallback(
    (qNum: number) => {
      const q = questionByNumber.get(qNum);
      if (!q) return;
      if (q.part !== activePart) {
        pendingJumpRef.current = qNum;
        switchPart(q.part, { scrollToTop: false });
      } else {
        scrollToQuestionCard(qNum);
      }
    },
    [questionByNumber, activePart, switchPart, scrollToQuestionCard]
  );

  // Execute deferred scroll after part switch renders target question card
  useEffect(() => {
    if (pendingJumpRef.current == null) return;
    const targetNum = pendingJumpRef.current;
    pendingJumpRef.current = null;
    const raf = requestAnimationFrame(() => {
      scrollToQuestionCard(targetNum);
    });
    return () => cancelAnimationFrame(raf);
  }, [activePart, scrollToQuestionCard]);

  const persistState = useCallback(
    (nextAnswers: Record<string, string>, nextMarked: number[], isSub = false, extra?: Record<string, unknown>) => {
      try {
        localStorage.setItem(
          `ielts_listening_${examId}`,
          JSON.stringify({
            answers: nextAnswers,
            markedNumbers: nextMarked,
            submitted: isSub,
            ...extra,
          })
        );
      } catch {}
    },
    [examId]
  );

  const setAnswer = useCallback(
    (qId: string, val: string) => {
      if (submitted) return;
      setAnswers((prev) => {
        const next = { ...prev, [qId]: val };
        if (!val.trim()) delete next[qId];
        persistState(next, markedNumbers, false);
        return next;
      });
    },
    [submitted, markedNumbers, persistState]
  );

  const toggleMark = useCallback(
    (nums: number[]) => {
      setMarkedNumbers((prev) => {
        const allMarked = nums.every((n) => prev.includes(n));
        const next = allMarked
          ? prev.filter((n) => !nums.includes(n))
          : Array.from(new Set([...prev, ...nums])).sort((a, b) => a - b);
        persistState(answers, next, submitted);
        return next;
      });
    },
    [answers, submitted, persistState]
  );

  const togglePairOption = (groupQs: ListeningQuestion[], optKey: string, maxSel: number) => {
    if (submitted) return;
    const groupKey = groupQs[0].pairGroupId || groupQs[0].id;
    const currentLetters = Array.from(
      new Set(
        groupQs
          .flatMap((sq) => (answers[sq.id] || "").toUpperCase().split(""))
          .filter((c) => /[A-K]/.test(c))
      )
    ).sort();

    let nextLetters: string[];
    if (currentLetters.includes(optKey)) {
      nextLetters = currentLetters.filter((k) => k !== optKey);
      setLimitHintByKey((prev) => {
        const copy = { ...prev };
        delete copy[groupKey];
        return copy;
      });
    } else {
      if (currentLetters.length >= maxSel) {
        setLimitHintByKey((prev) => ({
          ...prev,
          [groupKey]: `本题最多只能选择 ${maxSel} 项，请先点击取消一个已选项。`,
        }));
        return;
      }
      nextLetters = [...currentLetters, optKey].sort();
      setLimitHintByKey((prev) => {
        const copy = { ...prev };
        delete copy[groupKey];
        return copy;
      });
    }

    setAnswers((prev) => {
      const next = { ...prev };
      groupQs.forEach((sq, idx) => {
        if (nextLetters[idx]) next[sq.id] = nextLetters[idx];
        else delete next[sq.id];
      });
      persistState(next, markedNumbers, false);
      return next;
    });
  };

  const toggleMultiOption = (q: ListeningQuestion, optKey: string) => {
    if (submitted) return;
    const maxSel = q.maxSelections || (/choose\s+two/i.test(q.content) ? 2 : undefined);
    const cur = (answers[q.id] || "").split("").filter(Boolean);
    if (cur.includes(optKey)) {
      setLimitHintByKey((prev) => {
        const copy = { ...prev };
        delete copy[q.id];
        return copy;
      });
      setAnswer(q.id, cur.filter((k) => k !== optKey).join(""));
    } else {
      if (maxSel && cur.length >= maxSel) {
        setLimitHintByKey((prev) => ({
          ...prev,
          [q.id]: `本题最多只能选择 ${maxSel} 项，请先点击取消一个已选项。`,
        }));
        return;
      }
      setLimitHintByKey((prev) => {
        const copy = { ...prev };
        delete copy[q.id];
        return copy;
      });
      setAnswer(q.id, [...cur, optKey].sort().join(""));
    }
  };

  // Accurate 40-question scoring with IELTS unordered pair partial credit
  const grading = useMemo(() => {
    const perQuestion: Record<string, { isCorrect: boolean; earned: number; max: number }> = {};
    const perPair: Record<string, { earned: number; max: number; picked: string[]; matched: string[] }> = {};
    const pairGroups = new Map<string, ListeningQuestion[]>();

    for (const q of exam.questions) {
      if (q.pairGroupId && q.pairOfficialAnswers) {
        const arr = pairGroups.get(q.pairGroupId) || [];
        arr.push(q);
        pairGroups.set(q.pairGroupId, arr);
      }
    }

    let score = 0;
    let answered = 0;

    pairGroups.forEach((groupQs, gid) => {
      const sorted = [...groupQs].sort((a, b) => a.number - b.number);
      const maxSel = sorted[0].maxSelections || sorted.length;
      const officialCombo = sorted[0].pairOfficialAnswers || "";
      const targetLetters = canonicalChoiceAnswer(officialCombo).split("");
      const grades = gradePairedChoiceGroup(
        sorted.map((sq) => sq.id),
        answers,
        officialCombo,
        maxSel
      );
      let pairEarned = 0;
      const picked: string[] = [];
      const matched: string[] = [];
      for (const sq of sorted) {
        const g = grades[sq.id];
        if (!g.isUnanswered) {
          answered += 1;
          if (g.userAnswer) picked.push(g.userAnswer);
        }
        if (g.isCorrect) {
          pairEarned += 1;
          if (g.userAnswer) matched.push(g.userAnswer);
        }
        perQuestion[sq.id] = { isCorrect: g.isCorrect, earned: g.pointsEarned, max: 1 };
      }
      score += pairEarned;
      perPair[gid] = {
        earned: pairEarned,
        max: sorted.length,
        picked: picked.sort(),
        matched: matched.filter((c) => targetLetters.includes(c)).sort(),
      };
    });

    for (const q of exam.questions) {
      if (q.pairGroupId && perQuestion[q.id]) continue;
      const ua = (answers[q.id] || "").trim();
      const maxPts = q.points || 1;
      if (ua) answered += 1;
      const isCorr = Boolean(ua && isQuestionAnswerMatch(ua, q.officialAnswer, q.type));
      const earned = isCorr ? maxPts : 0;
      score += earned;
      perQuestion[q.id] = { isCorrect: isCorr, earned, max: maxPts };
    }

    return {
      score,
      total: exam.totalPoints || 40,
      totalQuestions: exam.questions.length || 40,
      answered,
      perQuestion,
      perPair,
    };
  }, [exam, answers]);

  const confirmAndSubmit = () => {
    setShowSubmitConfirm(false);
    setSubmitted(true);
    setTimerRunning(false);

    // Sync wrong (answered) questions to global Mistake Bank (`📕 错题`)
    // Deduplicate linked pair questions (e.g. Q17-18) into one clean mistake entry showing combined selection (e.g. "AC" vs "CE")
    const partMap = new Map(exam.parts.map((p) => [p.part, p]));
    let wrongCount = 0;
    let correctCount = 0;
    const seenPairMistakes = new Set<string>();
    const questionDetails: QuestionDetailResult[] = [];

    for (const q of exam.questions) {
      const partObj = partMap.get(q.part);
      const partCleanTitle = (partObj?.title || `第 ${q.part} 部分`).replace(/^Part\s+\d+\s*[:：]\s*/i, "");

      if (q.pairGroupId && q.pairOfficialAnswers) {
        if (seenPairMistakes.has(q.pairGroupId)) continue;
        seenPairMistakes.add(q.pairGroupId);
        const pg = grading.perPair[q.pairGroupId];
        const pickedStr = pg ? pg.picked.join("") : "";
        const isUnanswered = pickedStr.length === 0;
        const isAllCorrect = Boolean(pg && pg.earned === pg.max);
        if (!isUnanswered) {
          if (isAllCorrect) correctCount += 1;
          else wrongCount += 1;
        }
        const effectiveAnswer = q.pairOfficialAnswers;
        const mappedQ: Question = {
          id: q.pairGroupId,
          number: q.number,
          type: "multiple_choice",
          points: pg?.max || 2,
          maxSelections: q.maxSelections || 2,
          pairGroupId: q.pairGroupId,
          pairNumbers: q.pairNumbers,
          pairOfficialAnswers: effectiveAnswer,
          subject: "雅思阅读",
          source: exam.title,
          questionType: q.questionType || "双选题",
          content: q.content,
          options: q.options || {},
          officialAnswer: effectiveAnswer,
          explanation: `【官方答案】${effectiveAnswer}（任一顺序均可）\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】本题为雅思听力双选题，请展开上方「听力原文」核对两个正确选项的同义替换与干扰项排除依据。`,
          passageId: `${exam.id}-part-${q.part}`,
          passageTitle: `${exam.title} · 第 ${q.part} 部分（${partCleanTitle}）`,
          passageContent: partObj?.script || partObj?.contextMarkdown || "",
        };
        questionDetails.push({
          question: mappedQ,
          userAnswer: pickedStr || undefined,
          effectiveAnswer,
          isCorrect: isAllCorrect,
          isPartial: Boolean(pg && pg.earned > 0 && pg.earned < pg.max),
          isUnanswered,
          pointsEarned: pg?.earned || 0,
          maxPoints: pg?.max || 2,
        });
        continue;
      }

      const trimmedUa = (answers[q.id] || "").trim();
      const g = grading.perQuestion[q.id] || { isCorrect: false, earned: 0, max: q.points || 1 };
      const isUnanswered = trimmedUa.length === 0;
      if (!isUnanswered) {
        if (g.isCorrect) correctCount += 1;
        else wrongCount += 1;
      }
      const effectiveAnswer = q.officialAnswer;
      const mappedQ: Question = {
        id: q.id,
        number: q.number,
        type: q.type,
        points: q.points || 1,
        maxSelections: q.maxSelections,
        subject: "雅思阅读",
        source: exam.title,
        questionType: q.questionType || (q.type === "fill_in_blank" ? "听力填空" : "听力选择"),
        content: q.content,
        options: q.options || {},
        officialAnswer: effectiveAnswer,
        explanation:
          q.type === "fill_in_blank"
            ? `【官方答案】${effectiveAnswer}\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】本题为雅思听力填空题，请展开上方「听力原文」核对定位句、单词拼写与单复数。`
            : `【官方答案】${effectiveAnswer}\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】请展开上方「听力原文」对照说话人的同义替换与干扰项排除依据，点击「AI提问」可获取逐项精讲。`,
        passageId: `${exam.id}-part-${q.part}`,
        passageTitle: `${exam.title} · 第 ${q.part} 部分（${partCleanTitle}）`,
        passageContent: partObj?.script || partObj?.contextMarkdown || "",
      };
      questionDetails.push({
        question: mappedQ,
        userAnswer: trimmedUa || undefined,
        effectiveAnswer,
        isCorrect: g.isCorrect,
        isUnanswered,
        pointsEarned: g.earned,
        maxPoints: g.max,
      });
    }

    const elapsedSec = Math.max(0, defaultDurationSec - remainingSeconds);
    const listeningResult: ExamResult = {
      examId: exam.id,
      subject: "ielts",
      source: "builtin",
      title: exam.title,
      score: grading.score,
      totalScore: grading.total,
      accuracyRate: grading.answered > 0 ? Math.round((correctCount / grading.answered) * 100) : 0,
      scoreRate: grading.total > 0 ? Math.round((grading.score / grading.total) * 100) : 0,
      answeredAccuracyRate: grading.answered > 0 ? Math.round((correctCount / grading.answered) * 100) : 0,
      totalQuestions: grading.totalQuestions,
      answeredCount: grading.answered,
      correctCount,
      wrongCount,
      unansweredCount: Math.max(0, grading.totalQuestions - grading.answered),
      timeSpentSeconds: elapsedSec,
      avgSecondsPerQuestion: grading.answered > 0 ? Math.round(elapsedSec / grading.answered) : 0,
      submittedAt: Date.now(),
      answerMode: "official",
      questionDetails,
    };

    try {
      saveMistakesFromExamResult(listeningResult);
    } catch (e) {
      console.error("Failed to sync IELTS listening mistakes:", e);
    }

    setSyncedMistakeCount(wrongCount);
    persistState(answers, markedNumbers, true, {
      score: grading.score,
      totalPoints: grading.total,
      submittedAt: Date.now(),
      syncedMistakeCount: wrongCount,
    });
    try {
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const confirmAndReset = () => {
    setShowResetConfirm(false);
    // Stop and rewind all 4 audio elements cleanly
    Object.values(audioRefs.current).forEach((el) => {
      if (!el) return;
      el.pause();
      try {
        el.currentTime = 0;
        el.playbackRate = 1;
      } catch {}
    });
    setIsPlaying(false);
    setCurrentTimesByPart({});
    setPlaybackRate(1);
    setActivePart(1);
    setAnswers({});
    setMarkedNumbers([]);
    setSubmitted(false);
    setSyncedMistakeCount(0);
    setShowScript(false);
    setScriptWarningAccepted(false);
    setLimitHintByKey({});
    setRemainingSeconds(defaultDurationSec);
    setTimerRunning(false);
    timerAutoStartedRef.current = false;
    try {
      localStorage.removeItem(`ielts_listening_${examId}`);
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleToggleScript = () => {
    if (showScript) {
      setShowScript(false);
      return;
    }
    if (!submitted && !scriptWarningAccepted) {
      setShowScriptWarningModal(true);
      return;
    }
    setShowScript(true);
  };

  const activeAudioEl = audioRefs.current[activePart] || null;
  const activeCurrentTime = currentTimesByPart[activePart] || 0;
  const activeDuration = durationsByPart[activePart] || 0;
  const activeLoading = loadingByPart[activePart] !== false && activeDuration <= 0;
  const activeError = Boolean(errorByPart[activePart]);

  const togglePlay = () => {
    const a = audioRefs.current[activePart];
    if (!a) return;
    if (isPlaying) {
      a.pause();
    } else {
      a.playbackRate = playbackRate;
      a.volume = volume;
      a.muted = isMuted;
      if (!timerAutoStartedRef.current && !submitted) {
        timerAutoStartedRef.current = true;
        setTimerRunning(true);
      }
      a.play().catch(() => {
        setErrorByPart((prev) => ({ ...prev, [activePart]: true }));
        setLoadingByPart((prev) => ({ ...prev, [activePart]: false }));
      });
    }
  };

  const seekBy = (delta: number) => {
    const a = audioRefs.current[activePart];
    if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
    const next = Math.max(0, Math.min(a.duration, a.currentTime + delta));
    a.currentTime = next;
    setCurrentTimesByPart((prev) => ({ ...prev, [activePart]: next }));
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (val > 0 && isMuted) setIsMuted(false);
    if (val === 0 && !isMuted) setIsMuted(true);
  };

  const blankCtx: MarkdownBlankContext = useMemo(
    () => ({
      questionByNumber,
      answers,
      submitted,
      gradingPerQuestion: grading.perQuestion,
      onChangeAnswer: setAnswer,
      onJumpToQuestion: jumpToQuestion,
    }),
    [questionByNumber, answers, submitted, grading.perQuestion, setAnswer, jumpToQuestion]
  );

  const unansweredCount = Math.max(0, grading.totalQuestions - grading.answered);
  const markedSet = useMemo(() => new Set(markedNumbers), [markedNumbers]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/40 via-slate-50 to-slate-100/70 pb-24">
      <Header
        title={exam.title}
        subtitle={`剑桥雅思 ${exam.book} 听力真题 · 原版音频播放 · 自动判分 · 原文对照`}
        openNavInNewTab
      />

      {/* Persistent per-part HTML5 Audio elements: preloads all 4 parts' metadata cleanly without aborting requests */}
      {exam.parts.map((p) => (
        <audio
          key={`${p.part}-${p.audioUrl}-${reloadNonceByPart[p.part] || 0}`}
          ref={(el) => {
            audioRefs.current[p.part] = el;
          }}
          src={p.audioUrl}
          preload={p.part === activePart ? "auto" : "metadata"}
          onPlay={() => {
            if (p.part === activePart) setIsPlaying(true);
          }}
          onPause={() => {
            if (p.part === activePart) setIsPlaying(false);
          }}
          onEnded={() => {
            if (p.part === activePart) setIsPlaying(false);
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrentTimesByPart((prev) => ({ ...prev, [p.part]: t }));
          }}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDurationsByPart((prev) => ({ ...prev, [p.part]: dur }));
            }
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: false }));
          }}
          onDurationChange={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDurationsByPart((prev) => ({ ...prev, [p.part]: dur }));
              setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            }
          }}
          onCanPlay={() => {
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: false }));
          }}
          onError={() => {
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: true }));
            if (p.part === activePart) setIsPlaying(false);
          }}
        />
      ))}

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Nav + Actions */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link
            href="/ielts"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-amber-700"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回雅思真题中心</span>
          </Link>

          <div className="flex items-center gap-2 flex-wrap">
            {/* In-page Countdown Timer */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold ${
                remainingSeconds <= 60
                  ? "bg-rose-50 border-rose-300 text-rose-700"
                  : remainingSeconds <= 300
                  ? "bg-amber-50 border-amber-300 text-amber-800"
                  : "bg-white border-slate-200 text-slate-700"
              }`}
              title="页内听力计时器（点击播放音频时自动启动）"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="font-mono tabular-nums">{formatTime(remainingSeconds)}</span>
              {!submitted && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      timerAutoStartedRef.current = true;
                      setTimerRunning((r) => !r);
                    }}
                    className="ml-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                  >
                    {timerRunning ? "暂停" : "开始"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setRemainingSeconds(defaultDurationSec);
                    }}
                    aria-label="重置计时器"
                    title="重置计时器"
                    className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleScript}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                showScript
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{showScript ? "隐藏听力原文" : "查看听力原文"}</span>
            </button>

            {submitted ? (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重做本套</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  交卷判分 ({grading.answered}/{grading.totalQuestions}题)
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Score Result Banner */}
        {submitted && (
          <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs text-emerald-100 font-semibold">本套听力判分完成</div>
                <div className="text-2xl font-black flex items-center gap-2 flex-wrap">
                  <span>
                    {grading.score} / {grading.total} 分
                  </span>
                  <span className="text-sm font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                    预估雅思 {estimateIeltsListeningBand(grading.score)} 分
                  </span>
                </div>
              </div>
            </div>
            <div className="text-xs text-emerald-50 space-y-1.5 sm:text-right">
              <div>已展示每题官方答案；点击上方「查看听力原文」可边听边精听复盘。</div>
              {syncedMistakeCount > 0 && (
                <div className="flex items-center sm:justify-end gap-2">
                  <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-1 rounded-lg font-semibold">
                    <BookX className="w-3.5 h-3.5" />
                    已同步 {syncedMistakeCount} 道错题至错题本
                  </span>
                  <Link
                    href="/mistakes"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-bold hover:text-white"
                  >
                    去错题本复盘 →
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sticky Part Switcher + Audio Player */}
        <div className="sticky top-14 sm:top-16 z-20 bg-white/95 backdrop-blur-md border border-amber-200 rounded-3xl p-3.5 sm:p-4 shadow-md space-y-3">
          {/* Row 1: Part Tabs + Current Part Title + Navigator Toggle */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              {exam.parts.map((p) => (
                <button
                  key={p.part}
                  type="button"
                  onClick={() => switchPart(p.part)}
                  className={`min-w-[74px] text-center px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    activePart === p.part
                      ? "bg-amber-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                  }`}
                >
                  第 {p.part} 部分
                </button>
              ))}
              <span className="ml-1.5 text-xs font-semibold text-slate-500 truncate max-w-[200px] sm:max-w-xs">
                {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowNavPalette((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 text-xs font-bold transition cursor-pointer shrink-0"
              aria-expanded={showNavPalette}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-amber-600" />
              <span>
                题号盘 ({grading.answered}/{grading.totalQuestions})
              </span>
              {markedNumbers.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-orange-100 text-orange-700 text-[10px] font-bold">
                  🚩{markedNumbers.length}
                </span>
              )}
              {showNavPalette ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Row 2: Audio Controls (Play/Seek + Progress + Volume/Mute + Speed) */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => seekBy(-10)}
                disabled={activeDuration <= 0}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                title="后退 10 秒"
                aria-label="后退 10 秒"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-10 h-10 rounded-full bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center shadow-sm cursor-pointer"
                title={isPlaying ? "暂停" : "播放"}
                aria-label={isPlaying ? "暂停音频" : "播放音频"}
              >
                {activeLoading && !activeError ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                disabled={activeDuration <= 0}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                title="前进 10 秒"
                aria-label="前进 10 秒"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2.5 min-w-0">
              <span className="text-[11px] font-mono tabular-nums text-slate-600 w-10 text-right shrink-0">
                {formatTime(activeCurrentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={activeDuration > 0 ? activeDuration : 1}
                step={0.1}
                disabled={activeDuration <= 0}
                value={activeDuration > 0 ? Math.min(activeCurrentTime, activeDuration) : 0}
                aria-label="音频播放进度条"
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (activeAudioEl && activeDuration > 0) {
                    activeAudioEl.currentTime = val;
                    setCurrentTimesByPart((prev) => ({ ...prev, [activePart]: val }));
                  }
                }}
                className="flex-1 accent-amber-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-500 w-11 shrink-0">
                {activeDuration > 0 ? formatTime(activeDuration) : "--:--"}
              </span>
            </div>

            {/* Volume + Speed Controls */}
            <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0 flex-wrap">
              {/* Volume & Mute */}
              <div className="inline-flex items-center gap-1.5 bg-slate-100/90 px-2 py-1 rounded-xl">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="text-slate-600 hover:text-amber-700 cursor-pointer"
                  aria-label={isMuted || volume === 0 ? "取消静音" : "静音"}
                  title={isMuted || volume === 0 ? "取消静音" : "静音"}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  aria-label="音量调节"
                  className="w-16 accent-amber-600 cursor-pointer"
                />
              </div>

              {/* Speed */}
              <div className="flex items-center gap-1">
                {[0.75, 1, 1.25, 1.5].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackRate(spd)}
                    className={`min-w-[44px] text-center px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      playbackRate === spd
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {activeError && (
            <div
              role="alert"
              className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 flex-wrap"
            >
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 shrink-0" />
                <span>当前音频加载失败（{currentPartObj.audioUrl}），请检查网络或点击重试。</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorByPart((prev) => ({ ...prev, [activePart]: false }));
                  setLoadingByPart((prev) => ({ ...prev, [activePart]: true }));
                  setReloadNonceByPart((prev) => ({
                    ...prev,
                    [activePart]: (prev[activePart] || 0) + 1,
                  }));
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>重新加载</span>
              </button>
            </div>
          )}
        </div>

        {/* 1-40 Question Navigator Palette */}
        {showNavPalette && (
          <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-amber-600" />
                <span>全卷题号导航（1–{grading.totalQuestions} 题 · 点击快速定位）</span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                {submitted ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> 正确
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> 错误
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-200" /> 未作答
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> 已答
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-300" /> 未答
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> 已标记
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              {exam.parts.map((p) => {
                const pQs = exam.questions
                  .filter((q) => q.part === p.part)
                  .sort((a, b) => a.number - b.number);
                const isActive = p.part === activePart;
                return (
                  <div
                    key={p.part}
                    className={`rounded-2xl border p-2.5 transition ${
                      isActive ? "border-amber-300 bg-amber-50/40" : "border-slate-100 bg-slate-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5 px-0.5">
                      <button
                        type="button"
                        onClick={() => switchPart(p.part)}
                        className={`text-[11px] font-bold cursor-pointer ${
                          isActive ? "text-amber-800" : "text-slate-600 hover:text-amber-700"
                        }`}
                      >
                        第 {p.part} 部分
                      </button>
                      <span className="text-[10px] font-mono text-slate-400">
                        {pQs.filter((q) => (answers[q.id] || "").trim().length > 0).length}/{pQs.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {pQs.map((q) => {
                        const ua = (answers[q.id] || "").trim();
                        const hasAns = ua.length > 0;
                        const isMarked = markedSet.has(q.number);
                        const g = grading.perQuestion[q.id];
                        let cls = "bg-white border-slate-200 text-slate-600 hover:border-amber-400";
                        if (submitted) {
                          if (!hasAns) cls = "bg-slate-200 border-slate-300 text-slate-500";
                          else if (g?.isCorrect) cls = "bg-emerald-500 border-emerald-600 text-white";
                          else cls = "bg-rose-500 border-rose-600 text-white";
                        } else if (hasAns) {
                          cls = "bg-amber-500 border-amber-600 text-white";
                        }
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => jumpToQuestion(q.number)}
                            className={`relative h-7 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer ${cls}`}
                            title={`第 ${q.number} 题${hasAns ? `（已答：${ua}）` : "（未答）"}${isMarked ? " · 已标记" : ""}`}
                          >
                            {q.number}
                            {isMarked && (
                              <span
                                className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-white"
                                aria-label="已标记"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Context Notes / Table / Map Images (with interactive inline blank inputs!) */}
        {(currentPartObj.contextMarkdown || partImages.length > 0) && (
          <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
            {hasInlineBlanksInContext && !submitted && (
              <div className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>支持原位作答：可直接在下方表格/笔记的输入框中填写，与下方分题卡片实时双向同步。</span>
              </div>
            )}
            {currentPartObj.contextMarkdown && (
              <div>{renderSimpleMarkdown(currentPartObj.contextMarkdown, blankCtx)}</div>
            )}
            {partImages.length > 0 && (
              <div className="pt-2 space-y-3">
                {partImages.map((imgUrl, idx) => (
                  <div
                    key={imgUrl}
                    className="w-full max-w-2xl mx-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-2 sm:p-3 overflow-hidden"
                  >
                    <img
                      src={imgUrl}
                      alt={`${currentPartObj.title} 图表 ${idx + 1}`}
                      loading="eager"
                      decoding="async"
                      onClick={() => setZoomImageUrl(imgUrl)}
                      className="block w-full h-auto min-h-[240px] max-h-[540px] rounded-xl object-contain bg-white cursor-zoom-in mx-auto"
                    />
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(imgUrl)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-amber-700 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>点击查看大图</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Audioscript Panel (toggleable, with spoiler protection before submit) */}
        {showScript && currentPartObj.script && (
          <section className="bg-slate-900 text-slate-100 rounded-3xl p-5 sm:p-6 shadow-md space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold tracking-wider text-amber-400">
                听力原文 · 第 {currentPartObj.part} 部分 · {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
              </div>
              <button
                type="button"
                onClick={() => setShowScript(false)}
                className="text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                收起原文
              </button>
            </div>
            <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-slate-200 max-h-96 overflow-y-auto pr-2">
              {currentPartObj.script}
            </div>
          </section>
        )}

        {/* Questions for Active Part */}
        <section className="space-y-3.5">
          {displayUnits.map((unit) => {
            if (unit.isPair) {
              const q = unit.primary;
              const groupQs = unit.questions;
              const groupNums = groupQs.map((sq) => sq.number);
              const isHighlighted = groupNums.some((n) => n === highlightedQNum);
              const isMarked = groupNums.some((n) => markedSet.has(n));
              const maxSel = q.maxSelections || groupQs.length;
              const optionKeys = Object.keys(q.options || {}).sort();
              const pairMaxLen = optionKeys.reduce(
                (mx, k) => Math.max(mx, (q.options[k] || "").trim().length),
                0
              );
              const pairUseTwoCol = optionKeys.length >= 6 && optionKeys.length % 2 === 0 && pairMaxLen <= 24;
              const pairGridCls = pairUseTwoCol
                ? "grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-2.5"
                : "grid grid-cols-1 auto-rows-fr gap-2.5";
              const pairBtnHeightCls = pairUseTwoCol
                ? "min-h-[50px] h-full px-4 py-3 items-center"
                : pairMaxLen > 56
                ? "min-h-[60px] h-full px-4 py-3 items-center"
                : "min-h-[52px] h-full px-4 py-3 items-center";
              const pickedLetters = Array.from(
                new Set(
                  groupQs
                    .flatMap((sq) => (answers[sq.id] || "").toUpperCase().split(""))
                    .filter((c) => /[A-K]/.test(c))
                )
              ).sort();
              const pairGrade = q.pairGroupId ? grading.perPair[q.pairGroupId] : undefined;
              const allCorrect = submitted && pairGrade && pairGrade.earned === pairGrade.max;
              const partialCorrect =
                submitted && pairGrade && pairGrade.earned > 0 && pairGrade.earned < pairGrade.max;
              const hint = limitHintByKey[unit.key];
              const qLabel = `第 ${groupQs[0].number}–${groupQs[groupQs.length - 1].number} 题`;

              return (
                <div
                  key={unit.key}
                  id={`listening-q-${groupQs[0].number}`}
                  className={`scroll-mt-44 sm:scroll-mt-40 bg-white rounded-2xl border p-4 sm:p-5 transition ${
                    isHighlighted ? "ring-2 ring-amber-400" : ""
                  } ${
                    submitted
                      ? allCorrect
                        ? "border-emerald-300 bg-emerald-50/30"
                        : partialCorrect
                        ? "border-amber-300 bg-amber-50/30"
                        : "border-rose-300 bg-rose-50/25"
                      : "border-slate-200 shadow-2xs"
                  }`}
                >
                  {/* Secondary anchors so jumping to the second question number in a pair works */}
                  {groupQs.slice(1).map((sq) => (
                    <span key={sq.id} id={`listening-q-${sq.number}`} className="scroll-mt-44 sm:scroll-mt-40" />
                  ))}

                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold whitespace-nowrap">
                        {qLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-purple-700 text-[11px] font-bold">
                        双选题 · 限选 {maxSel} 项（共 {groupQs.length} 分）
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleMark(groupNums)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isMarked
                            ? "bg-orange-50 border-orange-300 text-orange-700"
                            : "bg-slate-50 border-slate-200 text-slate-500 hover:text-orange-600"
                        }`}
                        title="标记以便复查"
                      >
                        <Flag className="w-3 h-3" />
                        <span>{isMarked ? "已标记" : "标记"}</span>
                      </button>
                      {submitted && pairGrade && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            allCorrect
                              ? "text-emerald-700"
                              : partialCorrect
                              ? "text-amber-700"
                              : "text-rose-700"
                          }`}
                        >
                          {allCorrect ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : partialCorrect ? (
                            <AlertCircle className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          得 {pairGrade.earned}/{pairGrade.max} 分
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed mb-3.5">
                    {renderInlineMarkdown(q.content)}
                  </p>

                  <div className={pairGridCls}>
                    {optionKeys.map((k) => {
                      const selected = pickedLetters.includes(k);
                      const isTarget = submitted && (q.pairOfficialAnswers || "").includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={submitted}
                          onClick={() => togglePairOption(groupQs, k, maxSel)}
                          className={`w-full text-left rounded-xl border text-sm flex gap-3 transition cursor-pointer disabled:cursor-default ${pairBtnHeightCls} ${
                            submitted && isTarget
                              ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold"
                              : selected
                              ? "bg-purple-50 border-purple-500 text-purple-950 font-semibold"
                              : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                              submitted && isTarget
                                ? "bg-emerald-600 text-white"
                                : selected
                                ? "bg-purple-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {k}
                          </span>
                          <span className="flex-1 min-w-0 leading-relaxed">{q.options[k]}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 text-xs text-purple-700 bg-purple-50/60 px-3 py-2 rounded-xl border border-purple-200 flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      当前已选：<strong>{pickedLetters.join("") || "未选择"}</strong> ({pickedLetters.length}/{maxSel})
                    </span>
                    <span className="text-[11px] text-purple-600">
                      顺序不限，每选对 1 项得 1 分
                    </span>
                  </div>

                  {hint && (
                    <div className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-300 px-3 py-2 rounded-xl font-medium">
                      ⚠️ {hint}
                    </div>
                  )}

                  {submitted && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 text-xs flex items-center gap-3 flex-wrap">
                      <span className="text-slate-500">
                        你的作答：<strong className="font-mono text-slate-800">{pickedLetters.join("") || "未作答"}</strong>
                      </span>
                      <span className="text-emerald-700">
                        官方答案：<strong className="font-mono">{q.pairOfficialAnswers}</strong>（任一顺序均可）
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            const q = unit.primary;
            const ua = answers[q.id] || "";
            const trimmedUa = ua.trim();
            const isCorrect = submitted && Boolean(grading.perQuestion[q.id]?.isCorrect);
            const isHighlighted = highlightedQNum === q.number;
            const isMarked = markedSet.has(q.number);
            const optionKeys = Object.keys(q.options || {}).sort();
            const isMulti = q.type === "multiple_choice";
            const maxSel = q.maxSelections || (isMulti && /choose\s+two/i.test(q.content) ? 2 : undefined);
            const hint = limitHintByKey[q.id];
            const optMaxLen = optionKeys.reduce(
              (mx, k) => Math.max(mx, (q.options[k] || "").trim().length),
              0
            );
            const isMapOptions =
              optionKeys.length >= 4 &&
              (q.questionType === "地图标注" ||
                optionKeys.every((k) => /^Location\s+[A-K]$/i.test((q.options[k] || "").trim())));
            const isShortTriple = !isMapOptions && optionKeys.length === 3 && optMaxLen <= 16;
            const isShortWordsGrid = !isMapOptions && optionKeys.length >= 6 && optMaxLen <= 18;
            const isMediumGrid =
              !isMapOptions &&
              !isShortWordsGrid &&
              optionKeys.length >= 6 &&
              optionKeys.length % 2 === 0 &&
              optMaxLen <= 28;
            const mapGridCls =
              optionKeys.length === 9
                ? "grid grid-cols-3 auto-rows-fr gap-2"
                : optionKeys.length === 10
                ? "grid grid-cols-2 sm:grid-cols-5 auto-rows-fr gap-2"
                : "grid grid-cols-2 sm:grid-cols-4 auto-rows-fr gap-2";
            const shortWordsGridCls =
              optionKeys.length % 4 === 0
                ? "grid grid-cols-2 sm:grid-cols-4 auto-rows-fr gap-2.5"
                : "grid grid-cols-2 sm:grid-cols-3 auto-rows-fr gap-2.5";
            const singleGridCls = isMapOptions
              ? mapGridCls
              : isShortTriple
              ? "grid grid-cols-3 auto-rows-fr gap-2.5"
              : isShortWordsGrid
              ? shortWordsGridCls
              : isMediumGrid
              ? "grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-2.5"
              : "grid grid-cols-1 auto-rows-fr gap-2.5";
            const singleBtnHeightCls = isMapOptions
              ? "min-h-[46px] h-full px-3 py-2.5 items-center justify-center"
              : isShortTriple || isShortWordsGrid
              ? "min-h-[48px] h-full px-3.5 py-2.5 items-center"
              : isMediumGrid
              ? "min-h-[52px] h-full px-4 py-3 items-center"
              : optMaxLen > 56
              ? "min-h-[60px] h-full px-4 py-3 items-center"
              : "min-h-[52px] h-full px-4 py-3 items-center";

            return (
              <div
                key={q.id}
                id={`listening-q-${q.number}`}
                className={`scroll-mt-44 sm:scroll-mt-40 bg-white rounded-2xl border p-4 sm:p-5 transition ${
                  isHighlighted ? "ring-2 ring-amber-400" : ""
                } ${
                  submitted
                    ? isCorrect
                      ? "border-emerald-300 bg-emerald-50/30"
                      : "border-rose-300 bg-rose-50/25"
                    : "border-slate-200 shadow-2xs"
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold whitespace-nowrap">
                      第 {q.number} 题
                    </span>
                    {q.questionType && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                        {q.questionType}
                      </span>
                    )}
                    {q.points > 1 && (
                      <span className="px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-purple-700 text-[11px] font-bold">
                        {q.points}分
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleMark([q.number])}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        isMarked
                          ? "bg-orange-50 border-orange-300 text-orange-700"
                          : "bg-slate-50 border-slate-200 text-slate-500 hover:text-orange-600"
                      }`}
                      title="标记以便复查"
                    >
                      <Flag className="w-3 h-3" />
                      <span>{isMarked ? "已标记" : "标记"}</span>
                    </button>
                    {submitted &&
                      (isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" /> 正确
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                          <XCircle className="w-4 h-4" /> 错误
                        </span>
                      ))}
                  </div>
                </div>

                <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed mb-3.5">
                  {renderInlineMarkdown(q.content)}
                </p>

                {q.type === "fill_in_blank" ? (
                  <input
                    type="text"
                    value={ua}
                    disabled={submitted}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder={`输入第 ${q.number} 空答案...`}
                    className="w-full sm:w-80 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none text-sm font-medium disabled:opacity-75"
                  />
                ) : (
                  <div className={singleGridCls}>
                    {optionKeys.map((k) => {
                      const selected = isMulti ? ua.split("").includes(k) : ua === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={submitted}
                          onClick={() => (isMulti ? toggleMultiOption(q, k) : setAnswer(q.id, k))}
                          className={`w-full text-left rounded-xl border text-sm flex gap-3 transition cursor-pointer disabled:cursor-default ${singleBtnHeightCls} ${
                            selected
                              ? isMulti
                                ? "bg-purple-50 border-purple-500 text-purple-950 font-semibold"
                                : "bg-amber-50 border-amber-500 text-amber-950 font-semibold"
                              : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span
                            className={`w-6 h-6 flex items-center justify-center text-xs font-bold shrink-0 ${
                              isMulti ? "rounded-md" : "rounded-full"
                            } ${
                              selected
                                ? isMulti
                                  ? "bg-purple-600 text-white"
                                  : "bg-amber-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {k}
                          </span>
                          <span
                            className={
                              isMapOptions ? "font-semibold whitespace-nowrap" : "flex-1 min-w-0 leading-relaxed"
                            }
                          >
                            {q.options[k]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {isMulti && maxSel && (
                  <div className="mt-2.5 text-xs text-purple-700">
                    已选 <strong>{ua.length}/{maxSel}</strong> 项
                  </div>
                )}

                {hint && (
                  <div className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-300 px-3 py-2 rounded-xl font-medium">
                    ⚠️ {hint}
                  </div>
                )}

                {submitted && (
                  <div className="mt-3 pt-2.5 border-t border-slate-200/70 text-xs flex items-center gap-3 flex-wrap">
                    <span className="text-slate-500">
                      你的作答：<strong className="font-mono text-slate-800">{trimmedUa || "未作答"}</strong>
                    </span>
                    <span className="text-emerald-700">
                      官方答案：<strong className="font-mono">{q.officialAnswer}</strong>
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Bottom Part Navigation (auto-scrolls to top on Part change) */}
        <div className="flex items-center justify-between pt-4">
          <button
            type="button"
            disabled={activePart <= 1}
            onClick={() => switchPart(Math.max(1, activePart - 1))}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            ← 上一部分
          </button>
          {activePart < 4 ? (
            <button
              type="button"
              onClick={() => switchPart(Math.min(4, activePart + 1))}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              下一部分（第 {activePart + 1} 部分）→
            </button>
          ) : !submitted ? (
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              交卷判分 ✓
            </button>
          ) : null}
        </div>
      </main>

      {/* Audioscript Spoiler Warning Modal (before submit) */}
      {showScriptWarningModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="listening-script-warn-title"
          onClick={() => setShowScriptWarningModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowScriptWarningModal(false)}
              aria-label="关闭原文提示弹窗"
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Eye className="w-5 h-5" />
              </div>
              <div>
                <h4 id="listening-script-warn-title" className="text-base font-black text-slate-900">
                  提前查看听力原文？
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">当前尚未交卷（模考保护）</p>
              </div>
            </div>
            <div className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 leading-relaxed">
              听力原文包含全部题目答案线索。为保证全真模考效果，建议先完成作答并交卷后再对照精听；若你正在进行精听练习，可确认后展开原文。
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowScriptWarningModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                暂不查看
              </button>
              <button
                type="button"
                onClick={() => {
                  setScriptWarningAccepted(true);
                  setShowScriptWarningModal(false);
                  setShowScript(true);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                确认展开原文
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="listening-submit-title"
          onClick={() => setShowSubmitConfirm(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(false)}
              aria-label="关闭交卷确认弹窗"
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 id="listening-submit-title" className="text-base font-black text-slate-900">
                  确认交卷并判分？
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">{exam.title}</p>
              </div>
            </div>
            <div className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 leading-relaxed space-y-1">
              <div>
                已作答：<strong className="text-slate-900 font-mono">{grading.answered} / {grading.totalQuestions}</strong> 题
                {markedNumbers.length > 0 && (
                  <span className="ml-2 text-orange-700 font-semibold">（含 {markedNumbers.length} 题标记）</span>
                )}
              </div>
              {unansweredCount > 0 ? (
                <div className="text-amber-700 font-semibold">
                  还有 {unansweredCount} 题尚未作答，交卷后将立即核对官方答案、换算雅思预估分数并将错题同步至错题本。
                </div>
              ) : (
                <div className="text-emerald-700 font-semibold">
                  全部 {grading.totalQuestions} 题均已作答，交卷后将立即判分并同步错题至错题本！
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                继续检查
              </button>
              <button
                type="button"
                onClick={confirmAndSubmit}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset / Redo Confirmation Modal */}
      {showResetConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="listening-reset-title"
          onClick={() => setShowResetConfirm(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowResetConfirm(false)}
              aria-label="关闭重做确认弹窗"
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 id="listening-reset-title" className="text-base font-black text-slate-900">
                  确认重做本套听力？
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">{exam.title}</p>
              </div>
            </div>
            <div className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 leading-relaxed">
              重做将清空当前 40 题的全部作答、标记和得分记录，回到第 1 部分并将倍速与计时器恢复为初始状态（已同步至错题本的错题不会被删除）。
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmAndReset}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                确认重做
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Map / Diagram Zoom Lightbox */}
      {zoomImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-3xl p-3 sm:p-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              aria-label="关闭大图预览"
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer shadow-md"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomImageUrl}
              alt="听力地图大图"
              className="w-full h-auto max-h-[85vh] object-contain rounded-2xl bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
