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
  ChevronLeft,
  ChevronRight,
  Eye,
  BookX,
  MapPin,
  Pin,
  PinOff,
  BookmarkPlus,
} from "lucide-react";
import {
  canonicalChoiceAnswer,
  estimateIeltsListeningBand,
  gradePairedChoiceGroup,
  isQuestionAnswerMatch,
} from "@/utils/answerUtils";
import { saveMistakesFromExamResult, upsertManualMistakeItem } from "@/utils/mistakeBank";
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

interface PersistedListeningState {
  answers: Record<string, string>;
  markedNumbers: number[];
  submitted: boolean;
  activePart: number;
  lastQuestionNumber?: number;
  remainingSeconds: number;
  timerRunning: boolean;
  currentTimesByPart: Record<number, number>;
  playbackRate: number;
  updatedAt: number;
  score?: number;
  totalPoints?: number;
  submittedAt?: number;
  syncedMistakeCount?: number;
}

interface MarkdownBlankContext {
  questionByNumber: Map<number, ListeningQuestion>;
  answers: Record<string, string>;
  markedSet: Set<number>;
  submitted: boolean;
  highlightedQNum: number | null;
  gradingPerQuestion: Record<string, { isCorrect: boolean; earned: number; max: number }>;
  manuallyAddedMistakeIds: Record<string, boolean>;
  orderedInlineNumbers: number[];
  onChangeAnswer: (qId: string, val: string, qNum?: number) => void;
  onToggleMark: (nums: number[]) => void;
  onFocusQuestion: (qNum: number) => void;
  onManualAddMistake: (q: ListeningQuestion, userAnswer?: string) => void;
}

const VALID_RATES = [0.75, 1, 1.25, 1.5];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const INLINE_BLANK_SPLIT_RE = /((?:\*\*)?\(\d{1,2}\)(?:\*\*)?\s*(?:_{2,}|…+))/g;
const INLINE_BLANK_MATCH_RE = /^(?:\*\*)?\((\d{1,2})\)(?:\*\*)?\s*(?:_{2,}|…+)$/;

function extractInlineBlankNumbers(md?: string): number[] {
  if (!md) return [];
  const nums: number[] = [];
  const seen = new Set<number>();
  const re = /(?:\*\*)?\((\d{1,2})\)(?:\*\*)?\s*(?:_{2,}|…+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    const n = parseInt(m[1], 10);
    if (!seen.has(n)) {
      seen.add(n);
      nums.push(n);
    }
  }
  return nums;
}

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
        if (q && (q.type === "fill_in_blank" || (q.type === "single_choice" && Object.keys(q.options || {}).length > 0))) {
          const rawUa = blankCtx.answers[q.id] || "";
          const trimmedUa = rawUa.trim();
          const displayUa = blankCtx.submitted ? trimmedUa : rawUa;
          const g = blankCtx.gradingPerQuestion[q.id];
          const isCorr = blankCtx.submitted && Boolean(g?.isCorrect);
          const isWrong = blankCtx.submitted && !isCorr;
          const isMarked = blankCtx.markedSet.has(qNum);
          const isHighlighted = blankCtx.highlightedQNum === qNum;
          const isAutoSynced = blankCtx.submitted && !isCorr && trimmedUa.length > 0;
          const isManuallyAdded = Boolean(blankCtx.manuallyAddedMistakeIds[q.id]);

          const focusNextInline = () => {
            const idx = blankCtx.orderedInlineNumbers.indexOf(qNum);
            if (idx >= 0 && idx < blankCtx.orderedInlineNumbers.length - 1) {
              const nextNum = blankCtx.orderedInlineNumbers[idx + 1];
              const nextEl = document.getElementById(`listening-inline-q-${nextNum}`) as
                | HTMLInputElement
                | HTMLSelectElement
                | null;
              if (nextEl && !nextEl.disabled) {
                nextEl.focus();
              }
            }
          };

          const optionKeys = q.type === "single_choice" ? Object.keys(q.options || {}).sort() : [];

          return (
            <span
              key={`blk-${sIdx}-${qNum}`}
              className={`inline-flex items-center gap-1 align-middle my-0.5 mx-0.5 flex-wrap rounded-lg transition ${
                isHighlighted ? "ring-2 ring-amber-400 bg-amber-50/80 px-1 py-0.5" : ""
              }`}
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  blankCtx.onToggleMark([qNum]);
                }}
                title={isMarked ? `第 ${qNum} 题已标记（点击取消标记）` : `点击标记第 ${qNum} 题以便复查`}
                aria-label={isMarked ? `取消标记第 ${qNum} 题` : `标记第 ${qNum} 题`}
                className={`relative inline-flex items-center justify-center min-w-[22px] h-5 px-1 rounded font-mono text-[10px] font-bold transition cursor-pointer ${
                  isMarked
                    ? "bg-orange-500 text-white shadow-2xs"
                    : "bg-slate-800 hover:bg-amber-600 text-white"
                }`}
              >
                {qNum}
              </button>

              {q.type === "fill_in_blank" ? (
                <input
                  id={`listening-inline-q-${qNum}`}
                  type="text"
                  value={displayUa}
                  disabled={blankCtx.submitted}
                  autoComplete="off"
                  spellCheck={false}
                  onFocus={() => blankCtx.onFocusQuestion(qNum)}
                  onChange={(e) => blankCtx.onChangeAnswer(q.id, e.target.value, qNum)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      focusNextInline();
                    }
                  }}
                  aria-label={`第 ${qNum} 题原位填空`}
                  placeholder={`${qNum}`}
                  className={`w-28 sm:w-36 px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold outline-none transition placeholder:text-slate-400 placeholder:font-mono placeholder:text-center ${
                    blankCtx.submitted
                      ? isCorr
                        ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                        : "bg-rose-50 border-rose-400 text-rose-900"
                      : trimmedUa
                      ? "bg-white border-amber-400 text-slate-900 focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
                      : "bg-amber-50/40 border-slate-300 text-slate-900 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  }`}
                />
              ) : (
                <select
                  id={`listening-inline-q-${qNum}`}
                  value={displayUa}
                  disabled={blankCtx.submitted}
                  onFocus={() => blankCtx.onFocusQuestion(qNum)}
                  onChange={(e) => blankCtx.onChangeAnswer(q.id, e.target.value, qNum)}
                  aria-label={`第 ${qNum} 题原位选择`}
                  className={`max-w-[180px] sm:max-w-[220px] px-2 py-1 rounded-lg border text-xs sm:text-sm font-semibold outline-none transition cursor-pointer ${
                    blankCtx.submitted
                      ? isCorr
                        ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                        : "bg-rose-50 border-rose-400 text-rose-900"
                      : trimmedUa
                      ? "bg-white border-amber-400 text-slate-900 focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
                      : "bg-amber-50/40 border-slate-300 text-slate-700 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  }`}
                >
                  <option value="">选择 {qNum}...</option>
                  {optionKeys.map((k) => (
                    <option key={k} value={k}>
                      {k}. {q.options[k]}
                    </option>
                  ))}
                </select>
              )}

              {blankCtx.submitted && isCorr && (
                <span className="inline-flex items-center text-emerald-600" title="回答正确">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
              )}

              {isWrong && (
                <>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[11px] font-bold">
                    ✓ {q.officialAnswer}
                  </span>
                  {isAutoSynced || isManuallyAdded ? (
                    <span
                      className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold"
                      title="已收录至错题本"
                    >
                      已入错题
                    </span>
                  ) : (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.stopPropagation();
                        blankCtx.onManualAddMistake(q, trimmedUa || undefined);
                      }}
                      className="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer"
                      title="将本题手动加入错题本"
                    >
                      +错题
                    </button>
                  )}
                </>
              )}
            </span>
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
                      <td key={ci} className="border border-slate-200 px-3 py-2.5 text-slate-700 leading-relaxed">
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

    // Group consecutive > blockquote lines into clean flowchart step cards
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <div
          key={`bq-${i}`}
          className="my-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/35 px-4 py-3 space-y-1 text-xs sm:text-sm text-slate-800 leading-relaxed"
        >
          {quoteLines.map((ql, qi) => (
            <div key={qi}>{renderInlineMarkdown(ql, blankCtx)}</div>
          ))}
        </div>
      );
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
          className={`text-xs sm:text-sm text-slate-700 leading-relaxed flex items-start gap-2 my-1.5 ${
            indent ? "pl-5" : "pl-1"
          }`}
        >
          <span className="text-amber-600 font-bold mt-1">•</span>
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
  const storageKey = `ielts_listening_${examId}`;
  const defaultDurationSec = exam.duration || 2100;

  const [activePart, setActivePart] = useState<number>(1);
  const [lastQuestionNumber, setLastQuestionNumber] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedNumbers, setMarkedNumbers] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [syncedMistakeCount, setSyncedMistakeCount] = useState<number>(0);
  const [manuallyAddedMistakeIds, setManuallyAddedMistakeIds] = useState<Record<string, boolean>>({});

  // Modals & UI panels (Question Navigator defaults to collapsed; CDI bottom bar is always pinned!)
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [scriptWarningAccepted, setScriptWarningAccepted] = useState(false);
  const [showScriptWarningModal, setShowScriptWarningModal] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showNavPalette, setShowNavPalette] = useState(false);
  const [showDuplicateInlineCards, setShowDuplicateInlineCards] = useState(false);
  const [pinMapMobile, setPinMapMobile] = useState(true);
  const [showMapInstructions, setShowMapInstructions] = useState(true);
  const [highlightedQNum, setHighlightedQNum] = useState<number | null>(null);
  const [limitHintByKey, setLimitHintByKey] = useState<Record<string, string>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Mobile sticky bar auto-compact state when scrolled down (< 640px)
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [mobileBarExpanded, setMobileBarExpanded] = useState(false);
  const stickyBarRef = useRef<HTMLDivElement | null>(null);
  const contextSectionRef = useRef<HTMLElement | null>(null);

  // In-page Listening exam countdown timer (persisted across reloads!)
  const [remainingSeconds, setRemainingSeconds] = useState<number>(defaultDurationSec);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const timerAutoStartedRef = useRef<boolean>(false);
  const resumeTimerAfterModalRef = useRef<boolean>(false);

  // Persistent per-part audio refs & state (fixed preload="metadata" + fixed src avoids ERR_ABORTED)
  const audioRefs = useRef<Record<number, HTMLAudioElement | null>>({});
  const pendingAudioSeekRef = useRef<Record<number, number>>({});
  const lastAudioPersistAtRef = useRef<number>(0);
  const hydratedRef = useRef<boolean>(false);
  const dirtyProgressRef = useRef<boolean>(false);

  const [reloadNonceByPart, setReloadNonceByPart] = useState<Record<number, number>>({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimesByPart, setCurrentTimesByPart] = useState<Record<number, number>>({});
  const [durationsByPart, setDurationsByPart] = useState<Record<number, number>>({});
  const [loadingByPart, setLoadingByPart] = useState<Record<number, boolean>>({});
  const [errorByPart, setErrorByPart] = useState<Record<number, boolean>>({});
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const pendingJumpRef = useRef<{ qNum: number; focusInput: boolean } | null>(null);

  // Snapshot ref for guaranteed synchronous persistence (timer ticks, audio updates, beforeunload/pagehide)
  const snapshotRef = useRef({
    answers,
    markedNumbers,
    submitted,
    activePart,
    lastQuestionNumber,
    remainingSeconds,
    timerRunning,
    currentTimesByPart,
    playbackRate,
    syncedMistakeCount,
  });
  snapshotRef.current = {
    answers,
    markedNumbers,
    submitted,
    activePart,
    lastQuestionNumber,
    remainingSeconds,
    timerRunning,
    currentTimesByPart,
    playbackRate,
    syncedMistakeCount,
  };

  // Dynamic sticky offset calculation (measures live <header> + sticky audio bar height)
  const getStickyOffset = useCallback(() => {
    if (typeof window === "undefined") return 180;
    const headerEl = document.querySelector("header");
    const headerH = headerEl ? headerEl.getBoundingClientRect().height : 60;
    const barH = stickyBarRef.current ? stickyBarRef.current.getBoundingClientRect().height : 120;
    return Math.ceil(headerH + barH + 16);
  }, []);

  // Track vertical scroll for mobile compact sticky mini-player
  useEffect(() => {
    const onScroll = () => {
      const scrolled = window.scrollY > 130;
      setIsScrolledDown((prev) => {
        if (prev !== scrolled) {
          if (!scrolled) setMobileBarExpanded(false);
          return scrolled;
        }
        return prev;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Collect most up-to-date audio positions (respecting any unapplied pending seek)
  const collectLiveAudioTimes = useCallback(
    (baseTimes?: Record<number, number>): Record<number, number> => {
      const merged: Record<number, number> = { ...(baseTimes || snapshotRef.current.currentTimesByPart) };
      for (const p of exam.parts) {
        const pending = pendingAudioSeekRef.current[p.part];
        if (typeof pending === "number" && pending > 0) {
          merged[p.part] = Math.round(pending * 10) / 10;
          continue;
        }
        const el = audioRefs.current[p.part];
        if (el && Number.isFinite(el.currentTime) && el.currentTime > 0) {
          merged[p.part] = Math.round(el.currentTime * 10) / 10;
        }
      }
      return merged;
    },
    [exam.parts]
  );

  // Unified save helper: persists answers, marks, remaining time, activePart, lastQuestionNumber, audio times, rate
  const persistSnapshot = useCallback(
    (
      overrides?: Partial<PersistedListeningState>,
      opts?: { force?: boolean }
    ) => {
      if (!hydratedRef.current && !opts?.force) return;
      const snap = snapshotRef.current;
      const mergedAnswers = overrides?.answers ?? snap.answers;
      const mergedMarked = overrides?.markedNumbers ?? snap.markedNumbers;
      const mergedSubmitted = overrides?.submitted ?? snap.submitted;
      const mergedPart = overrides?.activePart ?? snap.activePart;
      const mergedLastQ =
        overrides && "lastQuestionNumber" in overrides
          ? overrides.lastQuestionNumber
          : snap.lastQuestionNumber ?? undefined;
      const mergedRemaining = overrides?.remainingSeconds ?? snap.remainingSeconds;
      const mergedTimerRunning = overrides?.timerRunning ?? snap.timerRunning;
      const mergedRate = overrides?.playbackRate ?? snap.playbackRate;
      const mergedAudioTimes = collectLiveAudioTimes(overrides?.currentTimesByPart ?? snap.currentTimesByPart);

      const hasAnyProgress =
        mergedSubmitted ||
        dirtyProgressRef.current ||
        Object.values(mergedAnswers).some((v) => (v || "").trim().length > 0) ||
        mergedMarked.length > 0 ||
        mergedRemaining < defaultDurationSec ||
        mergedPart > 1 ||
        Object.values(mergedAudioTimes).some((t) => t > 0);

      if (!hasAnyProgress && !opts?.force) return;
      dirtyProgressRef.current = true;

      const payload: PersistedListeningState = {
        answers: mergedAnswers,
        markedNumbers: mergedMarked,
        submitted: mergedSubmitted,
        activePart: mergedPart,
        lastQuestionNumber: mergedLastQ,
        remainingSeconds: Math.max(0, Math.min(defaultDurationSec, Math.round(mergedRemaining))),
        timerRunning: mergedTimerRunning,
        currentTimesByPart: mergedAudioTimes,
        playbackRate: mergedRate,
        updatedAt: Date.now(),
        syncedMistakeCount: overrides?.syncedMistakeCount ?? snap.syncedMistakeCount,
        score: overrides?.score,
        totalPoints: overrides?.totalPoints,
        submittedAt: overrides?.submittedAt,
      };
      try {
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {}
    },
    [storageKey, defaultDurationSec, collectLiveAudioTimes]
  );

  // Apply pending audio seek to a loaded <audio> element safely
  const applyPendingSeek = useCallback((partNum: number, el: HTMLAudioElement | null) => {
    if (!el) return;
    const pending = pendingAudioSeekRef.current[partNum];
    if (typeof pending !== "number" || pending <= 0) return;
    if (el.readyState >= 1 && Number.isFinite(el.duration) && el.duration > 0) {
      const safeTarget = Math.min(pending, Math.max(0, el.duration - 0.5));
      delete pendingAudioSeekRef.current[partNum];
      try {
        el.currentTime = safeTarget;
      } catch {}
      setCurrentTimesByPart((prev) => ({ ...prev, [partNum]: safeTarget }));
    }
  }, []);

  // Hydrate FULL saved Listening session on mount (answers, marks, timer, part, question, audio progress, speed)
  useEffect(() => {
    hydratedRef.current = false;
    dirtyProgressRef.current = false;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedListeningState>;
        const restoredAnswers =
          parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {};
        const restoredMarked = Array.isArray(parsed.markedNumbers)
          ? parsed.markedNumbers.filter((n): n is number => typeof n === "number")
          : [];
        const restoredSubmitted = Boolean(parsed.submitted);
        const restoredPart =
          typeof parsed.activePart === "number" && parsed.activePart >= 1 && parsed.activePart <= 4
            ? parsed.activePart
            : 1;
        const restoredLastQ =
          typeof parsed.lastQuestionNumber === "number" &&
          parsed.lastQuestionNumber >= 1 &&
          parsed.lastQuestionNumber <= 40
            ? parsed.lastQuestionNumber
            : null;
        const restoredRemaining =
          typeof parsed.remainingSeconds === "number" && Number.isFinite(parsed.remainingSeconds)
            ? Math.max(0, Math.min(defaultDurationSec, Math.round(parsed.remainingSeconds)))
            : defaultDurationSec;
        const restoredRate =
          typeof parsed.playbackRate === "number" && VALID_RATES.includes(parsed.playbackRate)
            ? parsed.playbackRate
            : 1;

        const restoredAudioTimes: Record<number, number> = {};
        if (parsed.currentTimesByPart && typeof parsed.currentTimesByPart === "object") {
          Object.entries(parsed.currentTimesByPart).forEach(([k, v]) => {
            const pNum = Number(k);
            const sec = Number(v);
            if (pNum >= 1 && pNum <= 4 && Number.isFinite(sec) && sec > 0) {
              restoredAudioTimes[pNum] = Math.round(sec * 10) / 10;
            }
          });
        }

        setAnswers(restoredAnswers);
        setMarkedNumbers(restoredMarked);
        setSubmitted(restoredSubmitted);
        setActivePart(restoredPart);
        setLastQuestionNumber(restoredLastQ);
        setRemainingSeconds(restoredRemaining);
        setPlaybackRate(restoredRate);
        setCurrentTimesByPart(restoredAudioTimes);
        if (typeof parsed.syncedMistakeCount === "number") {
          setSyncedMistakeCount(parsed.syncedMistakeCount);
        }

        // Queue audio seeks for every part with saved playback progress
        pendingAudioSeekRef.current = { ...restoredAudioTimes };
        Object.entries(restoredAudioTimes).forEach(([k]) => {
          const pNum = Number(k);
          applyPendingSeek(pNum, audioRefs.current[pNum] || null);
        });

        const answeredCnt = Object.values(restoredAnswers).filter((v) => (v || "").trim().length > 0).length;
        const hasAudioProg = Object.values(restoredAudioTimes).some((t) => t >= 1);
        const hasProgress =
          answeredCnt > 0 ||
          restoredMarked.length > 0 ||
          restoredRemaining < defaultDurationSec ||
          hasAudioProg ||
          restoredPart > 1;

        if (hasProgress || restoredSubmitted) {
          dirtyProgressRef.current = true;
        }

        if (!restoredSubmitted && hasProgress) {
          resumeTimerAfterModalRef.current = Boolean(parsed.timerRunning || restoredRemaining < defaultDurationSec);
          timerAutoStartedRef.current = true;
          setTimerRunning(false);
          setShowResumeModal(true);
        }
      }
    } catch {}
    hydratedRef.current = true;
  }, [storageKey, defaultDurationSec, applyPendingSeek]);

  // Flush exact live state (including exact currentTime from <audio>) on reload / close / tab hide
  useEffect(() => {
    const flushOnLeave = () => {
      if (!hydratedRef.current) return;
      persistSnapshot({
        timerRunning: snapshotRef.current.timerRunning || resumeTimerAfterModalRef.current,
      });
    };
    const onVisChange = () => {
      if (document.visibilityState === "hidden") flushOnLeave();
    };
    window.addEventListener("beforeunload", flushOnLeave);
    window.addEventListener("pagehide", flushOnLeave);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.removeEventListener("beforeunload", flushOnLeave);
      window.removeEventListener("pagehide", flushOnLeave);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [persistSnapshot]);

  // Sync metadata, playbackRate, volume, muted & pending audio seeks onto mounted <audio> elements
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
        applyPendingSeek(p.part, el);
      }
    }
  }, [exam.parts, reloadNonceByPart, playbackRate, volume, isMuted, applyPendingSeek]);

  // In-page countdown timer tick (persists remainingSeconds every second so reload never resets timer!)
  useEffect(() => {
    if (!timerRunning || submitted || showResumeModal) return;
    const id = setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = prev > 0 ? prev - 1 : 0;
        persistSnapshot({ remainingSeconds: next, timerRunning: next > 0 });
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, submitted, showResumeModal, persistSnapshot]);

  // ESC closes open modals
  useEffect(() => {
    if (
      !showSubmitConfirm &&
      !showResetConfirm &&
      !showScriptWarningModal &&
      !zoomImageUrl &&
      !showResumeModal
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showResumeModal) {
          handleResumeSession();
          return;
        }
        setShowSubmitConfirm(false);
        setShowResetConfirm(false);
        setShowScriptWarningModal(false);
        setZoomImageUrl(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSubmitConfirm, showResetConfirm, showScriptWarningModal, zoomImageUrl, showResumeModal]);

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

  const isMapSplitPart = partImages.length > 0;

  const partQuestions = useMemo(
    () => exam.questions.filter((q) => q.part === activePart).sort((a, b) => a.number - b.number),
    [exam.questions, activePart]
  );

  const questionByNumber = useMemo(() => {
    const map = new Map<number, ListeningQuestion>();
    for (const q of exam.questions) {
      map.set(q.number, q);
    }
    return map;
  }, [exam.questions]);

  // Exact question numbers rendered inline inside contextMarkdown (both fill_in_blank and flowchart single_choice)
  const orderedInlineNumbers = useMemo(() => {
    const rawNums = extractInlineBlankNumbers(currentPartObj?.contextMarkdown);
    return rawNums.filter((n) => {
      const q = questionByNumber.get(n);
      if (!q || q.part !== activePart) return false;
      return q.type === "fill_in_blank" || (q.type === "single_choice" && Object.keys(q.options || {}).length > 0);
    });
  }, [currentPartObj?.contextMarkdown, questionByNumber, activePart]);

  const inlineQuestionNumSet = useMemo(() => new Set(orderedInlineNumbers), [orderedInlineNumbers]);
  const hasInlineBlanksInContext = orderedInlineNumbers.length > 0;
  const minInlineNum = orderedInlineNumbers.length > 0 ? Math.min(...orderedInlineNumbers) : Infinity;

  // Group linked pair questions (e.g. Q17 & Q18) into ONE visual card while keeping 40 individual question slots
  const displayUnits = useMemo(() => {
    const units: Array<{
      key: string;
      isPair: boolean;
      questions: ListeningQuestion[];
      primary: ListeningQuestion;
      isHandledInline: boolean;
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
          isHandledInline: false,
        });
      } else {
        units.push({
          key: q.id,
          isPair: false,
          questions: [q],
          primary: q,
          isHandledInline: inlineQuestionNumSet.has(q.number),
        });
      }
    }
    return units;
  }, [partQuestions, inlineQuestionNumSet]);

  // Split non-inline cards into BEFORE vs AFTER the inline table/notes sheet so mixed Parts stay in natural Q-number order!
  const beforeContextUnits = useMemo(
    () =>
      hasInlineBlanksInContext && !isMapSplitPart
        ? displayUnits.filter((u) => !u.isHandledInline && u.primary.number < minInlineNum)
        : [],
    [displayUnits, hasInlineBlanksInContext, isMapSplitPart, minInlineNum]
  );

  const afterContextUnits = useMemo(
    () =>
      hasInlineBlanksInContext && !isMapSplitPart
        ? displayUnits.filter((u) => !u.isHandledInline && u.primary.number >= minInlineNum)
        : displayUnits.filter((u) => !u.isHandledInline),
    [displayUnits, hasInlineBlanksInContext, isMapSplitPart, minInlineNum]
  );

  const inlineHandledUnits = useMemo(
    () => displayUnits.filter((u) => u.isHandledInline),
    [displayUnits]
  );

  // Track last focused / active question number for accurate reload restoration
  const rememberQuestionPosition = useCallback(
    (qNum: number, partOverride?: number) => {
      const qPart = partOverride ?? questionByNumber.get(qNum)?.part ?? snapshotRef.current.activePart;
      if (snapshotRef.current.lastQuestionNumber === qNum && snapshotRef.current.activePart === qPart) {
        return;
      }
      setLastQuestionNumber(qNum);
      persistSnapshot({ activePart: qPart, lastQuestionNumber: qNum });
    },
    [questionByNumber, persistSnapshot]
  );

  // Switch active Part: pause other parts, persist new activePart & audio progress, reliably snap to y=0
  const switchPart = useCallback(
    (nextPart: number, opts?: { scrollToTop?: boolean; targetQNum?: number }) => {
      if (nextPart !== activePart) {
        Object.entries(audioRefs.current).forEach(([partKey, el]) => {
          if (el && Number(partKey) !== nextPart) {
            el.pause();
          }
        });
        setIsPlaying(false);
        setActivePart(nextPart);
        setShowDuplicateInlineCards(false);
        const firstQInPart = exam.questions.find((q) => q.part === nextPart)?.number;
        const nextQNum = opts?.targetQNum ?? firstQInPart ?? null;
        if (nextQNum !== null) setLastQuestionNumber(nextQNum);
        persistSnapshot({
          activePart: nextPart,
          lastQuestionNumber: nextQNum ?? undefined,
        });
      }
      if (opts?.scrollToTop !== false && typeof window !== "undefined") {
        setMobileBarExpanded(false);
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        requestAnimationFrame(() => {
          window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        });
      }
    },
    [activePart, exam.questions, persistSnapshot]
  );

  // Precisely scroll to inline blank (keeping table header / section heading visible) or question card below live sticky offset
  const scrollToQuestionTarget = useCallback(
    (qNum: number, opts?: { focusInput?: boolean }) => {
      if (typeof window === "undefined") return;
      const shouldFocus = opts?.focusInput !== false && !snapshotRef.current.submitted;
      const offset = getStickyOffset();

      const inlineEl = document.getElementById(`listening-inline-q-${qNum}`) as
        | HTMLInputElement
        | HTMLSelectElement
        | null;
      if (inlineEl) {
        const inputTop = window.scrollY + inlineEl.getBoundingClientRect().top;
        let targetTop = Math.max(0, inputTop - offset - 48);

        const ctxEl = contextSectionRef.current;
        if (ctxEl) {
          const ctxTop = window.scrollY + ctxEl.getBoundingClientRect().top;
          if (inputTop - ctxTop <= 240) {
            targetTop = Math.max(0, ctxTop - offset);
          }
        }

        window.scrollTo({ top: targetTop, behavior: "smooth" });
        if (shouldFocus && !inlineEl.disabled) {
          setTimeout(() => {
            try {
              inlineEl.focus({ preventScroll: true });
            } catch {}
          }, 160);
        }
        setHighlightedQNum(qNum);
        setTimeout(() => {
          setHighlightedQNum((prev) => (prev === qNum ? null : prev));
        }, 1600);
        return;
      }

      const cardEl = document.getElementById(`listening-q-${qNum}`);
      if (cardEl) {
        const cardTop = window.scrollY + cardEl.getBoundingClientRect().top;
        window.scrollTo({ top: Math.max(0, cardTop - offset), behavior: "smooth" });
        if (shouldFocus) {
          const cardInput = cardEl.querySelector("input[type='text']") as HTMLInputElement | null;
          if (cardInput && !cardInput.disabled) {
            setTimeout(() => {
              try {
                cardInput.focus({ preventScroll: true });
              } catch {}
            }, 160);
          }
        }
        setHighlightedQNum(qNum);
        setTimeout(() => {
          setHighlightedQNum((prev) => (prev === qNum ? null : prev));
        }, 1600);
      }
    },
    [getStickyOffset]
  );

  // Schedule deferred scroll on double-RAF so palette collapse & Part render settle completely before measuring rects
  const scheduleDeferredScroll = useCallback(
    (qNum: number, focusInput = true) => {
      pendingJumpRef.current = null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollToQuestionTarget(qNum, { focusInput });
        });
      });
    },
    [scrollToQuestionTarget]
  );

  const jumpToQuestion = useCallback(
    (qNum: number) => {
      const q = questionByNumber.get(qNum);
      if (!q) return;
      setLastQuestionNumber(qNum);

      const collapsePaletteFirst =
        showNavPalette && typeof window !== "undefined" && window.innerWidth < 768;
      if (collapsePaletteFirst) {
        setShowNavPalette(false);
      }
      setMobileBarExpanded(false);

      if (q.part !== activePart) {
        pendingJumpRef.current = { qNum, focusInput: true };
        switchPart(q.part, { scrollToTop: false, targetQNum: qNum });
      } else {
        persistSnapshot({ activePart: q.part, lastQuestionNumber: qNum });
        scheduleDeferredScroll(qNum, true);
      }
    },
    [questionByNumber, showNavPalette, activePart, switchPart, persistSnapshot, scheduleDeferredScroll]
  );

  // Execute deferred scroll after Part switch commits DOM
  useEffect(() => {
    if (!pendingJumpRef.current) return;
    const { qNum, focusInput } = pendingJumpRef.current;
    pendingJumpRef.current = null;
    scheduleDeferredScroll(qNum, focusInput);
  }, [activePart, scheduleDeferredScroll]);

  const handleResumeSession = useCallback(() => {
    setShowResumeModal(false);
    for (const p of exam.parts) {
      applyPendingSeek(p.part, audioRefs.current[p.part] || null);
    }
    if (resumeTimerAfterModalRef.current && snapshotRef.current.remainingSeconds > 0) {
      setTimerRunning(true);
      persistSnapshot({ timerRunning: true });
    }
    const targetQ = snapshotRef.current.lastQuestionNumber;
    if (targetQ) {
      scheduleDeferredScroll(targetQ, false);
    }
  }, [exam.parts, applyPendingSeek, persistSnapshot, scheduleDeferredScroll]);

  const setAnswer = useCallback(
    (qId: string, val: string, qNum?: number) => {
      if (submitted) return;
      setAnswers((prev) => {
        const next = { ...prev, [qId]: val };
        if (!val.trim()) delete next[qId];
        if (typeof qNum === "number") setLastQuestionNumber(qNum);
        persistSnapshot({
          answers: next,
          ...(typeof qNum === "number" ? { lastQuestionNumber: qNum } : {}),
        });
        return next;
      });
    },
    [submitted, persistSnapshot]
  );

  const toggleMark = useCallback(
    (nums: number[]) => {
      setMarkedNumbers((prev) => {
        const allMarked = nums.every((n) => prev.includes(n));
        const next = allMarked
          ? prev.filter((n) => !nums.includes(n))
          : Array.from(new Set([...prev, ...nums])).sort((a, b) => a - b);
        const targetQ = nums[0];
        if (typeof targetQ === "number") setLastQuestionNumber(targetQ);
        persistSnapshot({
          markedNumbers: next,
          ...(typeof targetQ === "number" ? { lastQuestionNumber: targetQ } : {}),
        });
        return next;
      });
    },
    [persistSnapshot]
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

    const qNum = groupQs[0].number;
    setLastQuestionNumber(qNum);
    setAnswers((prev) => {
      const next = { ...prev };
      groupQs.forEach((sq, idx) => {
        if (nextLetters[idx]) next[sq.id] = nextLetters[idx];
        else delete next[sq.id];
      });
      persistSnapshot({ answers: next, lastQuestionNumber: qNum });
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
      setAnswer(q.id, cur.filter((k) => k !== optKey).join(""), q.number);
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
      setAnswer(q.id, [...cur, optKey].sort().join(""), q.number);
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

  // Build normalized Question object for Mistake Bank (shared by auto-submit & manual one-click add)
  const buildMistakeQuestionPayload = useCallback(
    (q: ListeningQuestion, opts?: { isPair?: boolean; pairMax?: number }): Question => {
      const partObj = exam.parts.find((p) => p.part === q.part);
      const partCleanTitle = (partObj?.title || `第 ${q.part} 部分`).replace(/^Part\s+\d+\s*[:：]\s*/i, "");
      const effectiveAnswer = (opts?.isPair && q.pairOfficialAnswers) || q.officialAnswer;
      return {
        id: opts?.isPair && q.pairGroupId ? q.pairGroupId : q.id,
        number: q.number,
        type: opts?.isPair ? "multiple_choice" : q.type,
        points: opts?.isPair ? opts.pairMax || 2 : q.points || 1,
        maxSelections: opts?.isPair ? q.maxSelections || 2 : q.maxSelections,
        pairGroupId: opts?.isPair ? q.pairGroupId : undefined,
        pairNumbers: opts?.isPair ? q.pairNumbers : undefined,
        pairOfficialAnswers: opts?.isPair ? effectiveAnswer : undefined,
        subject: "雅思阅读",
        source: exam.title,
        questionType:
          q.questionType ||
          (opts?.isPair ? "双选题" : q.type === "fill_in_blank" ? "听力填空" : "听力选择"),
        content: q.content,
        options: q.options || {},
        officialAnswer: effectiveAnswer,
        explanation: opts?.isPair
          ? `【官方答案】${effectiveAnswer}（任一顺序均可）\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】本题为雅思听力双选题，请展开上方「听力原文」核对两个正确选项的同义替换与干扰项排除依据。`
          : q.type === "fill_in_blank"
          ? `【官方答案】${effectiveAnswer}\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】本题为雅思听力填空题，请展开上方「听力原文」核对定位句、单词拼写与单复数。`
          : `【官方答案】${effectiveAnswer}\n【所属部分】第 ${q.part} 部分 · ${partCleanTitle}\n【精听提示】请展开上方「听力原文」对照说话人的同义替换与干扰项排除依据，点击「AI提问」可获取逐项精讲。`,
        passageId: `${exam.id}-part-${q.part}`,
        passageTitle: `${exam.title} · 第 ${q.part} 部分（${partCleanTitle}）`,
        passageContent: partObj?.script || partObj?.contextMarkdown || "",
      };
    },
    [exam.id, exam.parts, exam.title]
  );

  const handleManualAddMistake = useCallback(
    (q: ListeningQuestion, opts?: { isPair?: boolean; pairMax?: number; userAnswer?: string }) => {
      const mappedQ = buildMistakeQuestionPayload(q, { isPair: opts?.isPair, pairMax: opts?.pairMax });
      try {
        upsertManualMistakeItem({
          examId: exam.id,
          examTitle: exam.title,
          question: mappedQ,
          userAnswer: opts?.userAnswer,
          correctAnswer: mappedQ.officialAnswer || undefined,
        });
        setManuallyAddedMistakeIds((prev) => ({ ...prev, [mappedQ.id]: true }));
      } catch (e) {
        console.error("Failed to manually add listening mistake:", e);
      }
    },
    [buildMistakeQuestionPayload, exam.id, exam.title]
  );

  const confirmAndSubmit = () => {
    setShowSubmitConfirm(false);
    setSubmitted(true);
    setTimerRunning(false);

    const trimmedAnswers: Record<string, string> = {};
    Object.entries(answers).forEach(([k, v]) => {
      const t = (v || "").trim();
      if (t) trimmedAnswers[k] = t;
    });
    setAnswers(trimmedAnswers);

    let wrongCount = 0;
    let correctCount = 0;
    const seenPairMistakes = new Set<string>();
    const questionDetails: QuestionDetailResult[] = [];

    for (const q of exam.questions) {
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
        const mappedQ = buildMistakeQuestionPayload(q, { isPair: true, pairMax: pg?.max || 2 });
        questionDetails.push({
          question: mappedQ,
          userAnswer: pickedStr || undefined,
          effectiveAnswer: q.pairOfficialAnswers,
          isCorrect: isAllCorrect,
          isPartial: Boolean(pg && pg.earned > 0 && pg.earned < pg.max),
          isUnanswered,
          pointsEarned: pg?.earned || 0,
          maxPoints: pg?.max || 2,
        });
        continue;
      }

      const trimmedUa = trimmedAnswers[q.id] || "";
      const g = grading.perQuestion[q.id] || { isCorrect: false, earned: 0, max: q.points || 1 };
      const isUnanswered = trimmedUa.length === 0;
      if (!isUnanswered) {
        if (g.isCorrect) correctCount += 1;
        else wrongCount += 1;
      }
      const mappedQ = buildMistakeQuestionPayload(q);
      questionDetails.push({
        question: mappedQ,
        userAnswer: trimmedUa || undefined,
        effectiveAnswer: q.officialAnswer,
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
    persistSnapshot(
      {
        answers: trimmedAnswers,
        submitted: true,
        timerRunning: false,
        score: grading.score,
        totalPoints: grading.total,
        submittedAt: Date.now(),
        syncedMistakeCount: wrongCount,
      },
      { force: true }
    );
    try {
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  };

  const confirmAndReset = () => {
    setShowResetConfirm(false);
    setShowResumeModal(false);
    pendingAudioSeekRef.current = {};
    dirtyProgressRef.current = false;
    resumeTimerAfterModalRef.current = false;
    timerAutoStartedRef.current = false;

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
    setLastQuestionNumber(null);
    setAnswers({});
    setMarkedNumbers([]);
    setSubmitted(false);
    setSyncedMistakeCount(0);
    setManuallyAddedMistakeIds({});
    setShowScript(false);
    setScriptWarningAccepted(false);
    setShowDuplicateInlineCards(false);
    setLimitHintByKey({});
    setRemainingSeconds(defaultDurationSec);
    setTimerRunning(false);
    setMobileBarExpanded(false);
    try {
      localStorage.removeItem(storageKey);
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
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
  const showCompactMobileBar = isScrolledDown && !mobileBarExpanded;

  const togglePlay = () => {
    const a = audioRefs.current[activePart];
    if (!a) return;
    if (isPlaying) {
      a.pause();
      persistSnapshot({
        currentTimesByPart: {
          ...snapshotRef.current.currentTimesByPart,
          [activePart]: Math.round(a.currentTime * 10) / 10,
        },
      });
    } else {
      a.playbackRate = playbackRate;
      a.volume = volume;
      a.muted = isMuted;
      applyPendingSeek(activePart, a);
      const savedSec = snapshotRef.current.currentTimesByPart[activePart] || 0;
      if (
        a.currentTime < 0.5 &&
        savedSec > 1 &&
        a.readyState >= 1 &&
        Number.isFinite(a.duration) &&
        a.duration > 0
      ) {
        try {
          a.currentTime = Math.min(savedSec, Math.max(0, a.duration - 0.5));
        } catch {}
      }
      if (!timerAutoStartedRef.current && !submitted) {
        timerAutoStartedRef.current = true;
        setTimerRunning(true);
        persistSnapshot({ timerRunning: true });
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
    delete pendingAudioSeekRef.current[activePart];
    const next = Math.max(0, Math.min(a.duration, a.currentTime + delta));
    a.currentTime = next;
    const rounded = Math.round(next * 10) / 10;
    setCurrentTimesByPart((prev) => {
      const updated = { ...prev, [activePart]: rounded };
      persistSnapshot({ currentTimesByPart: updated });
      return updated;
    });
  };

  const handleChangeSpeed = (spd: number) => {
    setPlaybackRate(spd);
    persistSnapshot({ playbackRate: spd });
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (val > 0 && isMuted) setIsMuted(false);
    if (val === 0 && !isMuted) setIsMuted(true);
  };

  const markedSet = useMemo(() => new Set(markedNumbers), [markedNumbers]);

  const blankCtx: MarkdownBlankContext = useMemo(
    () => ({
      questionByNumber,
      answers,
      markedSet,
      submitted,
      highlightedQNum,
      gradingPerQuestion: grading.perQuestion,
      manuallyAddedMistakeIds,
      orderedInlineNumbers,
      onChangeAnswer: setAnswer,
      onToggleMark: toggleMark,
      onFocusQuestion: rememberQuestionPosition,
      onManualAddMistake: (q, userAnswer) => handleManualAddMistake(q, { userAnswer }),
    }),
    [
      questionByNumber,
      answers,
      markedSet,
      submitted,
      highlightedQNum,
      grading.perQuestion,
      manuallyAddedMistakeIds,
      orderedInlineNumbers,
      setAnswer,
      toggleMark,
      rememberQuestionPosition,
      handleManualAddMistake,
    ]
  );

  const unansweredCount = Math.max(0, grading.totalQuestions - grading.answered);

  // Saved audio progress summary for the Resume Modal
  const savedAudioSummary = useMemo(() => {
    return exam.parts
      .map((p) => ({ part: p.part, sec: currentTimesByPart[p.part] || 0 }))
      .filter((item) => item.sec >= 1);
  }, [exam.parts, currentTimesByPart]);

  // Reusable renderer for any subset of question units
  const renderQuestionUnits = (units: typeof displayUnits) => {
    if (units.length === 0) return null;
    return (
      <section className="space-y-3.5">
        {units.map((unit) => {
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
            const pairUseTwoCol =
              !isMapSplitPart && optionKeys.length >= 6 && optionKeys.length % 2 === 0 && pairMaxLen <= 24;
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
            const pairMistakeKey = q.pairGroupId || q.id;
            const pairAutoSynced = submitted && !allCorrect && pickedLetters.length > 0;
            const pairManuallyAdded = Boolean(manuallyAddedMistakeIds[pairMistakeKey]);
            const hint = limitHintByKey[unit.key];
            const qLabel = `第 ${groupQs[0].number}–${groupQs[groupQs.length - 1].number} 题`;

            return (
              <div
                key={unit.key}
                id={`listening-q-${groupQs[0].number}`}
                onClick={() => rememberQuestionPosition(groupQs[0].number, q.part)}
                className={`bg-white rounded-2xl border p-4 sm:p-5 transition ${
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
                {groupQs.slice(1).map((sq) => (
                  <span key={sq.id} id={`listening-q-${sq.number}`} />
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
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMark(groupNums);
                      }}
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
                  <div className="mt-3 pt-2.5 border-t border-slate-200/70 text-xs flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-slate-500">
                        你的作答：<strong className="font-mono text-slate-800">{pickedLetters.join("") || "未作答"}</strong>
                      </span>
                      <span className="text-emerald-700">
                        官方答案：<strong className="font-mono">{q.pairOfficialAnswers}</strong>（任一顺序均可）
                      </span>
                    </div>
                    {!allCorrect && (
                      pairAutoSynced || pairManuallyAdded ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                          <Check className="w-3 h-3" />
                          <span>已收录至错题本</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleManualAddMistake(q, {
                              isPair: true,
                              pairMax: groupQs.length,
                              userAnswer: pickedLetters.join("") || undefined,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold transition cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>加入错题本</span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          }

          const q = unit.primary;
          const ua = answers[q.id] || "";
          const trimmedUa = ua.trim();
          const displayInputVal = submitted ? trimmedUa : ua;
          const isCorrect = submitted && Boolean(grading.perQuestion[q.id]?.isCorrect);
          const isAutoSyncedMistake = submitted && !isCorrect && trimmedUa.length > 0;
          const isManuallyAddedMistake = Boolean(manuallyAddedMistakeIds[q.id]);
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
            !isMapSplitPart &&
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
            ? "min-h-[44px] h-full px-2.5 py-2 items-center justify-center"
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
              onClick={() => rememberQuestionPosition(q.number, q.part)}
              className={`bg-white rounded-2xl border p-4 sm:p-5 transition ${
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
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMark([q.number]);
                    }}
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
                  value={displayInputVal}
                  disabled={submitted}
                  aria-label={`第 ${q.number} 题填空答案`}
                  onFocus={() => rememberQuestionPosition(q.number)}
                  onChange={(e) => setAnswer(q.id, e.target.value, q.number)}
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
                        onClick={() => (isMulti ? toggleMultiOption(q, k) : setAnswer(q.id, k, q.number))}
                        className={`w-full text-left rounded-xl border text-sm flex gap-2.5 transition cursor-pointer disabled:cursor-default ${singleBtnHeightCls} ${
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
                            isMapOptions
                              ? "font-semibold whitespace-nowrap text-xs sm:text-sm"
                              : "flex-1 min-w-0 leading-relaxed"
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
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 text-xs flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-slate-500">
                      你的作答：<strong className="font-mono text-slate-800">{trimmedUa || "未作答"}</strong>
                    </span>
                    <span className="text-emerald-700">
                      官方答案：<strong className="font-mono">{q.officialAnswer}</strong>
                    </span>
                  </div>
                  {!isCorrect && (
                    isAutoSyncedMistake || isManuallyAddedMistake ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                        <Check className="w-3 h-3" />
                        <span>已收录至错题本</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleManualAddMistake(q, { userAnswer: trimmedUa || undefined });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold transition cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>加入错题本</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/40 via-slate-50 to-slate-100/70 pb-28">
      <Header
        title={exam.title}
        subtitle={`剑桥雅思 ${exam.book} 听力真题 · 原版音频播放 · 自动判分 · 原文对照`}
        openNavInNewTab
      />

      {/* Persistent per-part HTML5 Audio elements with stable src & preload="metadata" */}
      {exam.parts.map((p) => (
        <audio
          key={`${p.part}-${p.audioUrl}-${reloadNonceByPart[p.part] || 0}`}
          ref={(el) => {
            audioRefs.current[p.part] = el;
          }}
          src={p.audioUrl}
          preload="metadata"
          onPlay={() => {
            if (p.part === activePart) setIsPlaying(true);
          }}
          onPause={(e) => {
            if (p.part === activePart) setIsPlaying(false);
            const t = e.currentTarget.currentTime;
            if (Number.isFinite(t) && t > 0 && pendingAudioSeekRef.current[p.part] === undefined) {
              const rounded = Math.round(t * 10) / 10;
              setCurrentTimesByPart((prev) => ({ ...prev, [p.part]: rounded }));
              persistSnapshot({
                currentTimesByPart: { ...snapshotRef.current.currentTimesByPart, [p.part]: rounded },
              });
            }
          }}
          onEnded={() => {
            if (p.part === activePart) setIsPlaying(false);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const pendingSeek = pendingAudioSeekRef.current[p.part];
            if (
              typeof pendingSeek === "number" &&
              pendingSeek > 0 &&
              el.paused &&
              Math.abs(el.currentTime - pendingSeek) > 1.5
            ) {
              return;
            }
            const t = el.currentTime;
            setCurrentTimesByPart((prev) => ({ ...prev, [p.part]: t }));
            const now = Date.now();
            if (t >= 1 && now - lastAudioPersistAtRef.current >= 1000) {
              lastAudioPersistAtRef.current = now;
              persistSnapshot({
                currentTimesByPart: {
                  ...snapshotRef.current.currentTimesByPart,
                  [p.part]: Math.round(t * 10) / 10,
                },
              });
            }
          }}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDurationsByPart((prev) => ({ ...prev, [p.part]: dur }));
            }
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: false }));
            applyPendingSeek(p.part, e.currentTarget);
          }}
          onDurationChange={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDurationsByPart((prev) => ({ ...prev, [p.part]: dur }));
              setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            }
          }}
          onCanPlay={(e) => {
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: false }));
            applyPendingSeek(p.part, e.currentTarget);
          }}
          onError={() => {
            setLoadingByPart((prev) => ({ ...prev, [p.part]: false }));
            setErrorByPart((prev) => ({ ...prev, [p.part]: true }));
            if (p.part === activePart) setIsPlaying(false);
          }}
        />
      ))}

      <main className={`${isMapSplitPart ? "max-w-7xl" : "max-w-5xl"} mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 transition-all`}>
        {/* Top Nav + Actions */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <Link
            href="/ielts"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-amber-700"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回雅思真题中心</span>
          </Link>

          <div className="flex items-center gap-2 flex-wrap">
            {/* In-page Countdown Timer (persisted across reloads) */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold ${
                remainingSeconds <= 60
                  ? "bg-rose-50 border-rose-300 text-rose-700"
                  : remainingSeconds <= 300
                  ? "bg-amber-50 border-amber-300 text-amber-800"
                  : "bg-white border-slate-200 text-slate-700"
              }`}
              title="页内听力倒计时（刷新自动保持真实剩余时间，播放音频时自动启动）"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="font-mono tabular-nums">{formatTime(remainingSeconds)}</span>
              {!submitted && (
                <button
                  type="button"
                  onClick={() => {
                    timerAutoStartedRef.current = true;
                    setTimerRunning((r) => {
                      const next = !r;
                      persistSnapshot({ timerRunning: next });
                      return next;
                    });
                  }}
                  className="ml-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  {timerRunning ? "暂停" : "开始"}
                </button>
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
              <div>已原位展示每题官方答案；点击上方「查看听力原文」可边听边精听复盘。</div>
              {syncedMistakeCount > 0 ? (
                <div className="flex items-center sm:justify-end gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-1 rounded-lg font-semibold">
                    <BookX className="w-3.5 h-3.5" />
                    已同步 {syncedMistakeCount} 道错题至错题本（未作答题不自动收录，可点「+错题」手动加入）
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
              ) : grading.score < grading.total ? (
                <div className="text-emerald-100/90">
                  未作答题不自动收录至错题本，可点击各空或题卡上的「+错题」手动收录。
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Sticky Part Switcher + Audio Player (Auto-compacts to a sleek 1-row mini bar on mobile scroll!) */}
        <div
          ref={stickyBarRef}
          className={`sticky top-14 sm:top-16 z-20 bg-white/95 backdrop-blur-md border border-amber-200 shadow-md transition-all ${
            showCompactMobileBar
              ? "rounded-2xl sm:rounded-3xl px-3 py-2 sm:p-4 sm:space-y-3"
              : "rounded-2xl sm:rounded-3xl p-3 sm:p-4 space-y-2.5 sm:space-y-3"
          }`}
        >
          {/* Mobile Scrolled Compact Mini Bar (< sm only) */}
          {showCompactMobileBar && (
            <div className="flex sm:hidden items-center gap-2">
              <span className="px-2 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold shrink-0">
                P{activePart}
              </span>
              <button
                type="button"
                onClick={() => seekBy(-10)}
                disabled={activeDuration <= 0}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="后退 10 秒"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs cursor-pointer shrink-0"
                aria-label={isPlaying ? "暂停音频" : "播放音频"}
              >
                {activeLoading && !activeError ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                disabled={activeDuration <= 0}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="前进 10 秒"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 min-w-0 flex items-center gap-1.5">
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
                      delete pendingAudioSeekRef.current[activePart];
                      activeAudioEl.currentTime = val;
                      const rounded = Math.round(val * 10) / 10;
                      setCurrentTimesByPart((prev) => {
                        const updated = { ...prev, [activePart]: rounded };
                        persistSnapshot({ currentTimesByPart: updated });
                        return updated;
                      });
                    }
                  }}
                  className="flex-1 min-w-0 accent-amber-600 cursor-pointer disabled:opacity-40"
                />
                <span className="text-[10px] font-mono tabular-nums text-slate-500 shrink-0">
                  {formatTime(activeCurrentTime)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileBarExpanded(true)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0 cursor-pointer"
                aria-label="展开完整音频控制栏"
              >
                <span>展开</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Full Controls (Always visible on >= sm, and on < sm when at top or manually expanded) */}
          <div className={showCompactMobileBar ? "hidden sm:block sm:space-y-3" : "space-y-2.5 sm:space-y-3"}>
            {/* Row 1: Part Tabs + Current Part Title + Navigator Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 min-w-0">
                {exam.parts.map((p) => (
                  <button
                    key={p.part}
                    type="button"
                    onClick={() => switchPart(p.part)}
                    className={`sm:min-w-[74px] text-center px-2 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      activePart === p.part
                        ? "bg-amber-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                    }`}
                  >
                    第 {p.part} 部分
                  </button>
                ))}
                <span className="hidden sm:inline ml-1.5 text-xs font-semibold text-slate-500 truncate max-w-[200px] md:max-w-xs">
                  {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <span className="sm:hidden text-[11px] font-semibold text-slate-500 truncate">
                  {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowNavPalette((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      submitted
                        ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : "bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800"
                    }`}
                    aria-expanded={showNavPalette}
                  >
                    <LayoutGrid className={`w-3.5 h-3.5 ${submitted ? "text-emerald-600" : "text-amber-600"}`} />
                    <span>
                      {submitted
                        ? `得分 ${grading.score}/${grading.total}`
                        : `题号盘 (${grading.answered}/${grading.totalQuestions})`}
                    </span>
                    {!submitted && markedNumbers.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-orange-100 text-orange-700 text-[10px] font-bold">
                        🚩{markedNumbers.length}
                      </span>
                    )}
                    {showNavPalette ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {isScrolledDown && (
                    <button
                      type="button"
                      onClick={() => setMobileBarExpanded(false)}
                      className="sm:hidden inline-flex items-center gap-0.5 px-2 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold cursor-pointer"
                      aria-label="收起为精简音频条"
                    >
                      <span>精简</span>
                      <ChevronUp className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Audio Controls */}
            <div className="flex flex-col md:flex-row md:items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => seekBy(-10)}
                    disabled={activeDuration <= 0}
                    className="p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    title="后退 10 秒"
                    aria-label="后退 10 秒"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center shadow-sm cursor-pointer"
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
                    className="p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    title="前进 10 秒"
                    aria-label="前进 10 秒"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 w-9 sm:w-10 text-right shrink-0">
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
                        delete pendingAudioSeekRef.current[activePart];
                        activeAudioEl.currentTime = val;
                        const rounded = Math.round(val * 10) / 10;
                        setCurrentTimesByPart((prev) => {
                          const updated = { ...prev, [activePart]: rounded };
                          persistSnapshot({ currentTimesByPart: updated });
                          return updated;
                        });
                      }
                    }}
                    className="flex-1 min-w-0 accent-amber-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 w-10 sm:w-11 shrink-0">
                    {activeDuration > 0 ? formatTime(activeDuration) : "--:--"}
                  </span>
                </div>
              </div>

              {/* Volume + Speed Controls */}
              <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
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
                    className="hidden sm:block w-16 accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="flex items-center gap-1">
                  {VALID_RATES.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleChangeSpeed(spd)}
                      className={`min-w-[42px] text-center px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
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

        {/* 1-40 Question Navigator Palette (Collapsed by default; shows real Part scores after submission!) */}
        {showNavPalette && (
          <section className="bg-white border border-slate-200 rounded-3xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <LayoutGrid className={`w-3.5 h-3.5 ${submitted ? "text-emerald-600" : "text-amber-600"}`} />
                <span>
                  {submitted
                    ? `全卷判分总览（共得 ${grading.score}/${grading.total} 分 · 已答 ${grading.answered}/${grading.totalQuestions} 题 · 点击定位复盘）`
                    : `全卷题号导航（1–${grading.totalQuestions} 题 · 点击直达原位填空框或对应题卡）`}
                </span>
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
                const partAnswered = pQs.filter((q) => (answers[q.id] || "").trim().length > 0).length;
                const partEarned = pQs.reduce((sum, q) => sum + (grading.perQuestion[q.id]?.earned || 0), 0);
                const partMax = pQs.reduce((sum, q) => sum + (grading.perQuestion[q.id]?.max || q.points || 1), 0);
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
                      {submitted ? (
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            partEarned === partMax ? "text-emerald-700" : "text-slate-600"
                          }`}
                        >
                          得 {partEarned}/{partMax} 分
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">
                          {partAnswered}/{pQs.length}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {pQs.map((q) => {
                        const ua = (answers[q.id] || "").trim();
                        const hasAns = ua.length > 0;
                        const isMarked = markedSet.has(q.number);
                        const isLastPos = lastQuestionNumber === q.number;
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
                            className={`relative h-7 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer ${cls} ${
                              isLastPos ? "ring-2 ring-slate-900/40" : ""
                            }`}
                            title={`第 ${q.number} 题${hasAns ? `（已答：${ua}）` : "（未答）"}${
                              submitted ? (g?.isCorrect ? " · 正确" : " · 未得分") : ""
                            }${isMarked ? " · 已标记" : ""}`}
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

        {/* Main Question Area:
            - Map/Diagram Parts: Side-by-side Split Layout (Map pinned on left, questions on right)
            - Text/Table/Notes Parts: CDI Single-Sheet Inline Blanks (no redundant fill-in cards below!) + chronological non-inline cards */}
        {isMapSplitPart ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside
              className={`lg:col-span-6 lg:sticky lg:top-[184px] lg:max-h-[calc(100vh-254px)] lg:overflow-y-auto space-y-3 ${
                pinMapMobile
                  ? showCompactMobileBar
                    ? "sticky top-[114px] z-10 lg:z-auto"
                    : "sticky top-[188px] z-10 lg:z-auto"
                  : ""
              }`}
            >
              <section
                ref={contextSectionRef}
                className="bg-white border border-amber-200/90 rounded-3xl p-3.5 sm:p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                    <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>地图 / 图表对照区（边看边答）</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPinMapMobile((v) => !v)}
                      className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold cursor-pointer"
                    >
                      {pinMapMobile ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                      <span>{pinMapMobile ? "取消吸顶" : "固定地图"}</span>
                    </button>
                    {currentPartObj.contextMarkdown && (
                      <button
                        type="button"
                        onClick={() => setShowMapInstructions((v) => !v)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                      >
                        <span>{showMapInstructions ? "收起题干说明" : "展开题干说明"}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {partImages.map((imgUrl, idx) => (
                    <div
                      key={imgUrl}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-2 overflow-hidden"
                    >
                      <img
                        src={imgUrl}
                        alt={`${currentPartObj.title} 图表 ${idx + 1}`}
                        loading="eager"
                        decoding="async"
                        onClick={() => setZoomImageUrl(imgUrl)}
                        className={`block w-full h-auto rounded-xl object-contain bg-white cursor-zoom-in mx-auto ${
                          pinMapMobile
                            ? "max-h-[30vh] lg:max-h-[calc(100vh-370px)]"
                            : "max-h-[480px] lg:max-h-[calc(100vh-370px)]"
                        }`}
                      />
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="hidden lg:inline">右侧滚动答题时地图始终固定在视野内</span>
                        <button
                          type="button"
                          onClick={() => setZoomImageUrl(imgUrl)}
                          className="ml-auto inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-amber-700 cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>点击放大查看</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {showMapInstructions && currentPartObj.contextMarkdown && (
                  <div className="pt-1 border-t border-slate-100 max-h-48 lg:max-h-none overflow-y-auto">
                    {renderSimpleMarkdown(currentPartObj.contextMarkdown, blankCtx)}
                  </div>
                )}
              </section>
            </aside>

            <div className="lg:col-span-6">{renderQuestionUnits(afterContextUnits)}</div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Earlier non-inline questions (e.g. Q11-14 MCQ before Q15-20 table in mixed parts) */}
            {renderQuestionUnits(beforeContextUnits)}

            {/* Single-Sheet CDI Context Notes / Table / Flowchart with direct inline inputs */}
            {currentPartObj.contextMarkdown && (
              <section
                ref={contextSectionRef}
                className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 shadow-2xs space-y-3"
              >
                {hasInlineBlanksInContext && !submitted && (
                  <div className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>机考原位作答：直接在下方表格/笔记空白处输入（按 Tab / Enter 跳至下一空，点击题号小标可标记复查），无需下拉翻找。</span>
                    </span>
                  </div>
                )}
                <div>{renderSimpleMarkdown(currentPartObj.contextMarkdown, blankCtx)}</div>
              </section>
            )}

            {/* Remaining non-inline questions (e.g. Q27-30 Matching after Q21-26 notes, or full MCQ/Matching parts) */}
            {renderQuestionUnits(afterContextUnits)}

            {/* Optional subtle toggle if user explicitly wants to inspect itemized cards for inline-handled blanks */}
            {inlineHandledUnits.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowDuplicateInlineCards((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-700 transition cursor-pointer"
                >
                  {showDuplicateInlineCards ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>
                    {showDuplicateInlineCards
                      ? `收起分题明细列表（共 ${inlineHandledUnits.length} 题）`
                      : `查看原位填空分题明细（共 ${inlineHandledUnits.length} 题，已在上方原位作答）`}
                  </span>
                </button>
                {showDuplicateInlineCards && (
                  <div className="mt-3">{renderQuestionUnits(inlineHandledUnits)}</div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Authentic Fixed IELTS CDI Bottom Navigation Bar (Part 1-4 + Active Part Question Squares + Prev/Next + Submit) */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Active Part Question Squares (1-10 for current Part) + Compact Other Part Pills */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5">
            {exam.parts.map((p) => {
              const pQs = exam.questions
                .filter((q) => q.part === p.part)
                .sort((a, b) => a.number - b.number);
              const isActive = p.part === activePart;
              const partAnswered = pQs.filter((q) => (answers[q.id] || "").trim().length > 0).length;
              const partEarned = pQs.reduce((sum, q) => sum + (grading.perQuestion[q.id]?.earned || 0), 0);
              const partMax = pQs.reduce((sum, q) => sum + (grading.perQuestion[q.id]?.max || q.points || 1), 0);

              if (!isActive) {
                return (
                  <button
                    key={p.part}
                    type="button"
                    onClick={() => switchPart(p.part)}
                    className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-800 text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    <span>Part {p.part}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {submitted ? `${partEarned}/${partMax}` : `${partAnswered}/${pQs.length}`}
                    </span>
                  </button>
                );
              }

              return (
                <div
                  key={p.part}
                  className="inline-flex items-center gap-1 bg-amber-50/70 border border-amber-200/90 rounded-xl px-2 py-1 shrink-0"
                >
                  <span className="text-[11px] font-extrabold text-amber-900 mr-1 whitespace-nowrap">
                    Part {p.part}
                  </span>
                  {pQs.map((q) => {
                    const ua = (answers[q.id] || "").trim();
                    const hasAns = ua.length > 0;
                    const isMarked = markedSet.has(q.number);
                    const isCurrent = lastQuestionNumber === q.number;
                    const g = grading.perQuestion[q.id];
                    let cls = "bg-white border-slate-300 text-slate-700 hover:border-amber-500";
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
                        className={`relative w-6 h-6 sm:w-7 sm:h-7 rounded-md border text-[11px] font-mono font-bold transition cursor-pointer shrink-0 ${cls} ${
                          isCurrent ? "ring-2 ring-slate-900" : ""
                        }`}
                        title={`第 ${q.number} 题${hasAns ? `（已答：${ua}）` : "（未答）"}${isMarked ? " · 已标记" : ""}`}
                      >
                        {q.number}
                        {isMarked && (
                          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-orange-500 ring-1 ring-white" />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Right: Prev/Next Part Arrows + Submit */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={activePart <= 1}
              onClick={() => switchPart(Math.max(1, activePart - 1))}
              aria-label="上一部分"
              title="上一部分"
              className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">上一部分</span>
            </button>

            {activePart < 4 ? (
              <button
                type="button"
                onClick={() => switchPart(Math.min(4, activePart + 1))}
                aria-label={`下一部分（第 ${activePart + 1} 部分）`}
                title={`下一部分（第 ${activePart + 1} 部分）`}
                className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <span className="hidden sm:inline">下一部分</span>
                <span className="sm:hidden">P{activePart + 1}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : !submitted ? (
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>交卷判分</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重做</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Unfinished Listening Exam Recovery Modal */}
      {showResumeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="listening-resume-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4"
        >
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Headphones className="w-6 h-6" />
              </div>
              <div>
                <h3 id="listening-resume-modal-title" className="text-lg font-black text-slate-900">
                  发现未完成听力考试
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{exam.title}</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              系统检测到您此前有一场正在进行的听力作答记录，已完整保留您的答案、标记、剩余时间、所在部分与音频播放进度（弹窗期间倒计时已暂停）。
            </p>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">当前位置：</span>
                <span className="font-bold text-slate-900">
                  第 {activePart} 部分
                  {lastQuestionNumber ? ` · 第 ${lastQuestionNumber} 题` : ""}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">已答进度：</span>
                <span className="font-bold text-slate-900">
                  {grading.answered} / {grading.totalQuestions} 题
                  {markedNumbers.length > 0 ? `（标记 ${markedNumbers.length} 题）` : ""}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">真实剩余时间：</span>
                <span className="font-mono font-bold text-amber-700">
                  {formatTime(remainingSeconds)}
                </span>
              </div>
              {savedAudioSummary.length > 0 && (
                <div className="flex justify-between gap-2 items-start pt-1 border-t border-slate-200/70">
                  <span className="text-slate-500 shrink-0">音频进度：</span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {savedAudioSummary.map((item) => (
                      <span
                        key={item.part}
                        className="px-2 py-0.5 rounded-md bg-amber-100/80 text-amber-900 font-mono text-[11px] font-bold"
                      >
                        P{item.part} {formatTime(item.sec)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={confirmAndReset}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer"
              >
                放弃并重考
              </button>
              <button
                type="button"
                onClick={handleResumeSession}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>继续答题</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
                  还有 {unansweredCount} 题尚未作答，交卷后将核对官方答案、换算雅思预估分数并同步已作答的错题至错题本（未作答题支持交卷后手动收录）。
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
              重做将清空当前 40 题的全部作答、标记和得分记录，回到第 1 部分并将倍速、音频进度与计时器恢复为初始状态（已同步至错题本的错题不会被删除）。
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
