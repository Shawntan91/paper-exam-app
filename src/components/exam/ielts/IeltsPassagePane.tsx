"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { IeltsHighlight, IeltsTheme, IeltsFontSize } from "@/types/ielts";
import { Question } from "@/types/question";
import {
  inferIeltsListeningAudioUrl,
  isIeltsListeningPassage,
  parsePassageParagraphs,
} from "@/utils/ieltsStorage";
import {
  Highlighter,
  FileText,
  StickyNote,
  Trash2,
  X,
  Plus,
  BookOpen,
  Sparkles,
  Check,
  Headphones,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
} from "lucide-react";

interface IeltsPassagePaneProps {
  passageId: string;
  passageTitle: string;
  passageContent: string;
  audioUrl?: string | null;
  highlights: IeltsHighlight[];
  onAddHighlight: (highlight: Omit<IeltsHighlight, "id" | "createdAt">) => void;
  onRemoveHighlight: (highlightId: string) => void;
  onUpdateNote: (highlightId: string, note: string) => void;
  onClearPassageHighlights: (passageId: string) => void;
  theme: IeltsTheme;
  fontSize: IeltsFontSize;
  currentQuestionNumber?: number;
  onSelectQuestionNumber?: (qNum: number) => void;
  answers?: Record<string, string>;
  questionsByNumber?: Record<number, Question>;
}

function formatAudioClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const IeltsPassagePane: React.FC<IeltsPassagePaneProps> = ({
  passageId,
  passageTitle,
  passageContent,
  audioUrl,
  highlights,
  onAddHighlight,
  onRemoveHighlight,
  onUpdateNote,
  onClearPassageHighlights,
  theme,
  fontSize,
  currentQuestionNumber,
  onSelectQuestionNumber,
  answers,
  questionsByNumber,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const resolvedAudioUrl = useMemo(
    () => inferIeltsListeningAudioUrl({ audioUrl, passageId, passageTitle }),
    [audioUrl, passageId, passageTitle]
  );
  const isListeningPane = useMemo(
    () => isIeltsListeningPassage(passageId, passageTitle, resolvedAudioUrl),
    [passageId, passageTitle, resolvedAudioUrl]
  );

  // Listening retest audio player & spoiler-guarded transcript state
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioRate, setAudioRate] = useState(1);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(1);
  const [showListeningScript, setShowListeningScript] = useState(false);

  // Reset playback state & spoiler toggle when switching to another listening part
  useEffect(() => {
    setAudioPlaying(false);
    setAudioTime(0);
    setAudioDuration(0);
    setShowListeningScript(false);
    const el = audioElRef.current;
    if (el) {
      el.pause();
      try {
        el.currentTime = 0;
        el.playbackRate = audioRate;
        el.muted = audioMuted;
        el.volume = audioVolume;
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedAudioUrl, passageId]);

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.playbackRate = audioRate;
    el.muted = audioMuted;
    el.volume = audioVolume;
  }, [audioRate, audioMuted, audioVolume]);

  const toggleRetestAudio = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (audioPlaying) {
      el.pause();
    } else {
      el.playbackRate = audioRate;
      el.muted = audioMuted;
      el.volume = audioVolume;
      el.play().catch(() => {});
    }
  };

  const seekRetestAudioBy = (delta: number) => {
    const el = audioElRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const next = Math.max(0, Math.min(el.duration, el.currentTime + delta));
    el.currentTime = next;
    setAudioTime(next);
  };

  // Floating toolbar for text selection
  const [selectionPopover, setSelectionPopover] = useState<{
    visible: boolean;
    x: number;
    y: number;
    text: string;
  }>({
    visible: false,
    x: 0,
    y: 0,
    text: "",
  });

  // Note editor popover
  const [activeNoteModal, setActiveNoteModal] = useState<{
    highlightId: string;
    text: string;
    note: string;
  } | null>(null);

  const [noteInput, setNoteInput] = useState("");

  // Handle text selection
  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      // Don't close immediately if clicking inside popover
      return;
    }

    const text = selection.toString().trim();
    if (text.length < 2) {
      setSelectionPopover((p) => ({ ...p, visible: false }));
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      setSelectionPopover({
        visible: true,
        x: Math.max(10, rect.left + rect.width / 2 - 110),
        y: Math.max(10, rect.top - 50 + window.scrollY),
        text,
      });
    } catch {
      // Ignore range calculation errors
    }
  }, []);

  // Close floating popover when clicking elsewhere
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest(".ielts-highlight-popover") &&
        !target.closest(".ielts-highlight-mark")
      ) {
        setSelectionPopover((p) => ({ ...p, visible: false }));
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleApplyHighlight = (color: "yellow" | "blue") => {
    if (!selectionPopover.text) return;
    onAddHighlight({
      passageId,
      text: selectionPopover.text,
      color,
    });
    setSelectionPopover({ visible: false, x: 0, y: 0, text: "" });
    window.getSelection()?.removeAllRanges();
  };

  const handleOpenNoteInput = () => {
    if (!selectionPopover.text) return;
    const text = selectionPopover.text;
    setSelectionPopover({ visible: false, x: 0, y: 0, text: "" });

    // Add highlight first then open note
    const tempId = `hl-${Date.now()}`;
    onAddHighlight({
      passageId,
      text,
      color: "yellow",
      note: "",
    });

    setActiveNoteModal({
      highlightId: tempId,
      text,
      note: "",
    });
    setNoteInput("");
    window.getSelection()?.removeAllRanges();
  };

  // Word count estimate
  const wordCount = passageContent
    ? passageContent.trim().split(/\s+/).length
    : 0;

  // Check if this passage contains any Cloze questions
  const isClozePassage = Boolean(
    questionsByNumber &&
    Object.values(questionsByNumber).some(
      (q) =>
        q.isCloze &&
        ((passageId && q.passageId === passageId) ||
         (passageTitle && q.passageTitle === passageTitle) ||
         (!q.passageId && !passageId && q.passageTitle === passageTitle))
    )
  );

  // Parse paragraphs with authentic IELTS section detection (A–H) vs non-IELTS auto markers
  const { hasExplicitSections, paragraphs: parsedParagraphs } = useMemo(
    () => parsePassageParagraphs(passageContent, passageTitle, passageId, isClozePassage),
    [passageContent, passageTitle, passageId, isClozePassage]
  );

  // Theme styling
  const themeClasses = {
    standard: "bg-white text-slate-900 border-slate-200",
    inverted: "bg-[#181a1b] text-slate-100 border-slate-700",
    "yellow-black": "bg-[#ffffdd] text-black border-amber-300 font-sans",
    sepia: "bg-[#fbf0d9] text-[#433422] border-[#ebd4b0]",
  }[theme];

  const fontSizeClasses = {
    standard: "text-[15px] leading-[1.8]",
    large: "text-[17px] leading-[1.85]",
    xlarge: "text-[19px] leading-[1.9]",
  }[fontSize];

  // Helper to find question matching a blank number
  const findQuestionForBlank = useCallback(
    (blankNum: number): Question | undefined => {
      if (!questionsByNumber) return undefined;
      const all = Object.values(questionsByNumber);
      // 1. By clozeBlankNumber matching this passage
      const byCloze = all.find(
        (q) =>
          q.isCloze &&
          q.clozeBlankNumber === blankNum &&
          (!q.passageId || !passageId || q.passageId === passageId)
      );
      if (byCloze) return byCloze;

      // 2. By originalNumber matching this passage
      const byOrig = all.find(
        (q) =>
          q.originalNumber === blankNum &&
          (!q.passageId || !passageId || q.passageId === passageId)
      );
      if (byOrig) return byOrig;

      // Strict matching: do NOT fallback to questionsByNumber[blankNum]
      // because in random/shuffled mode, exam question number #3 is NOT blank #3!
      return undefined;
    },
    [questionsByNumber, passageId]
  );

  // Helper to render pure text with user highlights
  const currentPassageHighlights = highlights.filter((h) => h.passageId === passageId);

  const renderHighlightedChunk = (chunkText: string) => {
    if (!chunkText) return null;
    if (currentPassageHighlights.length === 0) {
      return <>{chunkText}</>;
    }

    // Sort highlights by length descending to match longer phrases first
    const sortedHighlights = [...currentPassageHighlights].sort(
      (a, b) => b.text.length - a.text.length
    );

    // Build regex to split paragraph
    const regexParts = sortedHighlights.map((h) =>
      h.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );
    const searchRegex = new RegExp(`(${regexParts.join("|")})`, "g");

    const tokens = chunkText.split(searchRegex);

    return tokens.map((token, idx) => {
      const matchHighlight = sortedHighlights.find((h) => h.text === token);
      if (!matchHighlight) {
        return <React.Fragment key={idx}>{token}</React.Fragment>;
      }

      const isYellow = matchHighlight.color === "yellow";
      const highlightBg = isYellow
        ? "bg-amber-200/90 text-slate-900 border-b-2 border-amber-400"
        : "bg-sky-200/90 text-slate-900 border-b-2 border-sky-400";

      return (
        <mark
          key={idx}
          onClick={() => {
            setActiveNoteModal({
              highlightId: matchHighlight.id,
              text: matchHighlight.text,
              note: matchHighlight.note || "",
            });
            setNoteInput(matchHighlight.note || "");
          }}
          title={matchHighlight.note ? `笔记: ${matchHighlight.note}` : "点击查看 / 添加笔记或清除高亮"}
          className={`ielts-highlight-mark cursor-pointer rounded-sm px-1 py-0.5 mx-0.5 transition hover:opacity-80 ${highlightBg}`}
        >
          {token}
          {matchHighlight.note && (
            <span className="inline-flex items-center justify-center ml-1 px-1 bg-amber-600 text-white text-[10px] font-bold rounded-full h-3.5 min-w-3.5 leading-none">
              📝
            </span>
          )}
        </mark>
      );
    });
  };

  // Parse paragraph into plain text chunks and interactive Cloze blanks
  const parseParagraphSegments = (text: string) => {
    const blankRegex = /(?:\[\s*(\d{1,2})\s*\]|【\s*(\d{1,2})\s*】|（\s*(\d{1,2})\s*）|\(\s*(\d{1,2})\s*\)|_{2,}\s*(\d{1,2})\s*_{2,}|\b(\d{1,2})\s*_{2,})/g;
    const segments: Array<{ isBlank: boolean; blankNum?: number; text: string }> = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;

    while ((m = blankRegex.exec(text)) !== null) {
      if (m.index > lastIndex) {
        segments.push({ isBlank: false, text: text.slice(lastIndex, m.index) });
      }
      const rawNumStr = m[1] || m[2] || m[3] || m[4] || m[5] || m[6];
      const blankNum = parseInt(rawNumStr, 10);

      // Verify if this corresponds to an existing question in the exam
      const hasMatchingQuestion = Boolean(findQuestionForBlank(blankNum));

      if (hasMatchingQuestion) {
        segments.push({ isBlank: true, blankNum, text: m[0] });
      } else {
        segments.push({ isBlank: false, text: m[0] });
      }
      lastIndex = blankRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      segments.push({ isBlank: false, text: text.slice(lastIndex) });
    }

    return segments;
  };

  const renderParagraph = (paraText: string, paraIndex: number) => {
    const segments = parseParagraphSegments(paraText);

    return segments.map((seg, sIdx) => {
      if (!seg.isBlank || !seg.blankNum) {
        return <React.Fragment key={sIdx}>{renderHighlightedChunk(seg.text)}</React.Fragment>;
      }

      const blankNum = seg.blankNum;
      const question = findQuestionForBlank(blankNum);
      if (!question) {
        return <React.Fragment key={sIdx}>{renderHighlightedChunk(seg.text)}</React.Fragment>;
      }

      const userAnswer = answers ? answers[question.id] : undefined;
      const isActive = currentQuestionNumber === question.number;
      const answeredWord = userAnswer && question.options ? question.options[userAnswer as keyof typeof question.options] : null;
      const displayWord = answeredWord ? (answeredWord.length > 18 ? answeredWord.slice(0, 16) + "…" : answeredWord) : "";

      return (
        <span
          key={`blank-${blankNum}-${sIdx}`}
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onSelectQuestionNumber?.(question.number);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectQuestionNumber?.(question.number);
            }
          }}
          title={`第 ${blankNum} 空 (试卷第 ${question.number} 题) · 点击切换作答${userAnswer ? `（当前已选: ${userAnswer}. ${answeredWord}）` : "（未作答，点击答题）"}`}
          className={`inline-flex items-center gap-1.5 mx-1 px-2.5 py-0.5 rounded-lg font-sans text-xs select-none cursor-pointer transition-all duration-150 align-baseline ${
            isActive
              ? "ring-2 ring-blue-500 ring-offset-1 bg-blue-600 text-white font-bold shadow-md scale-105"
              : userAnswer
              ? "bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400 font-semibold shadow-xs"
              : "bg-amber-50 hover:bg-blue-50 text-amber-800 hover:text-blue-700 border border-dashed border-amber-300 hover:border-blue-400 font-medium"
          }`}
        >
          <span
            className={`inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-mono font-bold leading-none ${
              isActive
                ? "bg-white/25 text-white"
                : userAnswer
                ? "bg-emerald-200 text-emerald-900"
                : "bg-amber-200/80 text-amber-900"
            }`}
          >
            {blankNum}
          </span>

          {userAnswer ? (
            <span className="inline-flex items-center gap-1">
              <span className="font-bold underline decoration-1 underline-offset-2">
                {userAnswer}
              </span>
              {displayWord && <span className="opacity-90 font-normal">· {displayWord}</span>}
            </span>
          ) : (
            <span className="font-mono tracking-widest text-[11px] opacity-60">
              ____
            </span>
          )}
        </span>
      );
    });
  };

  useEffect(() => {
    if (!activeNoteModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveNoteModal(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeNoteModal]);

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      className={`h-full min-h-0 flex flex-col overflow-hidden border-r select-text relative transition-colors duration-200 ${themeClasses}`}
    >
      {/* Passage Header Bar */}
      <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b flex flex-wrap items-center justify-between gap-2 flex-shrink-0 bg-slate-50/70 border-slate-200/70">
        <div className="flex items-center flex-wrap gap-2 min-w-0 flex-1">
          {isListeningPane ? (
            <Headphones className="w-4 h-4 text-amber-600 flex-shrink-0" />
          ) : (
            <BookOpen className="w-4 h-4 text-red-600 flex-shrink-0" />
          )}
          <h2 className="font-bold text-sm min-w-0 break-words leading-snug text-slate-900">
            {passageTitle || (isListeningPane ? "雅思听力音频与原文" : "阅读原文")}
          </h2>
          {isListeningPane && (
            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-bold rounded-full border border-amber-200 whitespace-nowrap">
              听力错题精听重练
            </span>
          )}
          {isClozePassage && (
            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full border border-amber-200 whitespace-normal leading-tight max-w-full">
              完形填空模式 · 点击空格直达试题
            </span>
          )}
          {(!isListeningPane || showListeningScript) && wordCount > 0 && (
            <span className="text-[11px] text-slate-400 font-mono hidden sm:inline whitespace-nowrap">
              (约 {wordCount} 词)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {isListeningPane && passageContent && (
            <button
              type="button"
              onClick={() => setShowListeningScript((v) => !v)}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                showListeningScript
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800"
              }`}
            >
              {showListeningScript ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{showListeningScript ? "隐藏听力原文" : "展开听力原文"}</span>
            </button>
          )}
          {currentPassageHighlights.length > 0 && (
            <button
              type="button"
              onClick={() => onClearPassageHighlights(passageId)}
              className="text-[11px] text-slate-500 hover:text-red-600 px-2 py-1 rounded hover:bg-red-50 border border-slate-200 hover:border-red-200 transition flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3" />
              <span>清除高亮 ({currentPassageHighlights.length})</span>
            </button>
          )}
          {(!isListeningPane || showListeningScript) && (
            <span className="text-[11px] text-slate-400 hidden lg:inline whitespace-nowrap">
              选词即可高亮 / 做笔记
            </span>
          )}
        </div>
      </div>

      {/* Built-in IELTS Listening Audio Player Bar (when retesting listening mistakes) */}
      {resolvedAudioUrl && (
        <div className="px-4 sm:px-5 py-3 border-b border-amber-200/80 bg-amber-50/70 flex-shrink-0 space-y-2 select-none font-sans">
          <audio
            ref={audioElRef}
            src={resolvedAudioUrl}
            preload="metadata"
            onPlay={() => setAudioPlaying(true)}
            onPause={() => setAudioPlaying(false)}
            onEnded={() => setAudioPlaying(false)}
            onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setAudioDuration(d);
            }}
            onDurationChange={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setAudioDuration(d);
            }}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => seekRetestAudioBy(-10)}
                disabled={audioDuration <= 0}
                aria-label="后退 10 秒"
                title="后退 10 秒"
                className="p-1.5 rounded-lg bg-white border border-amber-200 text-slate-700 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleRetestAudio}
                aria-label={audioPlaying ? "暂停音频" : "播放音频"}
                title={audioPlaying ? "暂停音频" : "播放音频"}
                className="w-9 h-9 rounded-full bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center shadow-xs cursor-pointer"
              >
                {audioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekRetestAudioBy(10)}
                disabled={audioDuration <= 0}
                aria-label="前进 10 秒"
                title="前进 10 秒"
                className="p-1.5 rounded-lg bg-white border border-amber-200 text-slate-700 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-w-[140px] flex items-center gap-2">
              <span className="text-[11px] font-mono tabular-nums text-slate-700 shrink-0">
                {formatAudioClock(audioTime)}
              </span>
              <input
                type="range"
                min={0}
                max={audioDuration > 0 ? audioDuration : 1}
                step={0.1}
                disabled={audioDuration <= 0}
                value={audioDuration > 0 ? Math.min(audioTime, audioDuration) : 0}
                aria-label="音频播放进度条"
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (audioElRef.current && audioDuration > 0) {
                    audioElRef.current.currentTime = v;
                    setAudioTime(v);
                  }
                }}
                className="flex-1 min-w-0 accent-amber-600 cursor-pointer disabled:opacity-40"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                {audioDuration > 0 ? formatAudioClock(audioDuration) : "--:--"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 bg-white/90 border border-amber-200/80 px-2 py-1 rounded-lg">
              <button
                type="button"
                onClick={() => setAudioMuted((m) => !m)}
                aria-label={audioMuted || audioVolume === 0 ? "取消静音" : "静音"}
                className="text-slate-600 hover:text-amber-700 cursor-pointer"
              >
                {audioMuted || audioVolume === 0 ? (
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
                value={audioMuted ? 0 : audioVolume}
                aria-label="音量调节"
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setAudioVolume(val);
                  if (val > 0 && audioMuted) setAudioMuted(false);
                  if (val === 0 && !audioMuted) setAudioMuted(true);
                }}
                className="w-16 accent-amber-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1">
              {[0.75, 1, 1.25, 1.5].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setAudioRate(spd)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition ${
                    audioRate === spd
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-amber-200/80 text-slate-600 hover:bg-amber-100"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Passage Body Area (Independent Scrolling) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 pt-6 pb-16 space-y-5 font-serif">
        {isListeningPane && !showListeningScript && parsedParagraphs.length > 0 ? (
          <div className="py-14 px-6 text-center rounded-2xl border border-dashed border-amber-300/90 bg-amber-50/40 font-sans space-y-3 select-none">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <Headphones className="w-6 h-6" />
            </div>
            <div className="text-sm font-extrabold text-slate-800">
              听力闭卷重练保护（原文已默认折叠）
            </div>
            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
              请先点击上方音频播放器盲听重做右侧错题，还原真实听力考场体验；如需对照精听或划词做笔记，可随时展开原文。
            </p>
            <button
              type="button"
              onClick={() => setShowListeningScript(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold shadow-2xs transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>展开听力原文对照</span>
            </button>
          </div>
        ) : parsedParagraphs.length === 0 ? (
          <div className="py-24 text-center text-slate-400 text-sm select-none">
            <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30 text-slate-500" />
            <p className="font-sans font-medium text-slate-600">本题为独立单题，材料在右侧呈现。</p>
            <p className="text-xs text-slate-400 font-sans mt-1">请阅读右侧题目及选项进行深度逻辑剖析与作答。</p>
          </div>
        ) : (
          parsedParagraphs.map((para, pIdx) => {
            const badgeLetter = para.sectionLabel || para.autoLabel;
            return (
              <div key={pIdx} className="flex items-start gap-3 group">
                {badgeLetter ? (
                  <span
                    className={`inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 font-sans font-bold text-xs rounded border flex-shrink-0 select-none mt-1 shadow-2xs transition-colors ${
                      theme === "inverted"
                        ? "bg-slate-800 text-amber-300 border-slate-700"
                        : theme === "sepia"
                        ? "bg-[#f2e2c4] text-[#6b4c1b] border-[#dec293]"
                        : theme === "yellow-black"
                        ? "bg-black text-yellow-300 border-black"
                        : para.sectionLabel
                        ? "bg-rose-50 text-rose-700 border-rose-200 font-extrabold"
                        : "bg-indigo-50/95 text-indigo-700 border-indigo-200 group-hover:bg-indigo-100"
                    }`}
                    title={para.sectionLabel ? `第 ${para.sectionLabel} 段` : `段落 ${pIdx + 1} (${badgeLetter})`}
                  >
                    {para.sectionLabel ? para.sectionLabel : `[${badgeLetter}]`}
                  </span>
                ) : hasExplicitSections ? (
                  <span className="min-w-[28px] flex-shrink-0 select-none" aria-hidden="true" />
                ) : null}
                <div className={`flex-1 text-justify ${fontSizeClasses}`}>
                  {renderParagraph(para.text, pIdx)}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Toolbar on Text Selection (Fixed / Absolute) */}
      {selectionPopover.visible && (
        <div
          style={{
            position: "fixed",
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
          }}
          className="ielts-highlight-popover z-50 flex items-center gap-1 bg-slate-900 text-white px-2 py-1.5 rounded-xl shadow-2xl border border-slate-700 animate-fade-in text-xs select-none"
        >
          <button
            type="button"
            onClick={() => handleApplyHighlight("yellow")}
            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-800 text-amber-300 font-bold transition"
            title="黄色高亮"
          >
            <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
            <span>高亮</span>
          </button>

          <button
            type="button"
            onClick={() => handleApplyHighlight("blue")}
            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-800 text-sky-300 font-bold transition"
            title="蓝色高亮"
          >
            <span className="w-3 h-3 rounded-full bg-sky-400 inline-block" />
          </button>

          <div className="w-[1px] h-4 bg-slate-700 mx-0.5" />

          <button
            type="button"
            onClick={handleOpenNoteInput}
            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-800 text-emerald-300 font-bold transition"
            title="添加笔记便签"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>便签笔记</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectionPopover((p) => ({ ...p, visible: false }))}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="取消"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Note View / Edit / Delete Modal */}
      {activeNoteModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveNoteModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 animate-scale-in"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <StickyNote className="w-4 h-4 text-amber-600" />
                <span>做题便签笔记</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveNoteModal(null)}
                aria-label="关闭便签弹窗"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200 mb-4 line-clamp-3 font-serif italic">
              "{activeNoteModal.text}"
            </div>

            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                便签内容（随时记录段落主旨、定位词或排除依据）：
              </label>
              <textarea
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="例如：本段说明 AI 对医疗行业的影响；题 21 对应核心句..."
                rows={3}
                className="w-full text-xs p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800 leading-relaxed"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  onRemoveHighlight(activeNoteModal.highlightId);
                  setActiveNoteModal(null);
                }}
                className="text-xs text-red-600 hover:text-red-700 font-medium flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除高亮/便签</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNoteModal(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateNote(activeNoteModal.highlightId, noteInput.trim());
                    setActiveNoteModal(null);
                  }}
                  className="px-4 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition shadow-sm"
                >
                  保存便签
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IeltsPassagePane;
