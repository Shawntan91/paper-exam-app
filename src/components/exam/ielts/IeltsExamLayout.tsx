"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Exam } from "@/types/exam";
import { Question } from "@/types/question";
import { IeltsHighlight, IeltsPassageGroup, IeltsTheme, IeltsFontSize } from "@/types/ielts";
import {
  loadIeltsHighlights,
  saveIeltsHighlights,
  loadIeltsTheme,
  saveIeltsTheme,
  loadIeltsFontSize,
  saveIeltsFontSize,
  groupQuestionsByPassage,
  formatQuestionNumberSpan,
  isIeltsListeningPassage,
} from "@/utils/ieltsStorage";
import IeltsHeader from "./IeltsHeader";
import IeltsPassagePane from "./IeltsPassagePane";
import IeltsQuestionPane from "./IeltsQuestionPane";
import IeltsBottomBar from "./IeltsBottomBar";
import IeltsHelpModal from "./IeltsHelpModal";

interface IeltsExamLayoutProps {
  exam: Exam;
  currentIndex: number;
  onSelectQuestionIndex: (index: number) => void;
  onSelectAnswer: (ans: string) => void;
  onToggleMark: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSubmitClick: () => void;
  onTimeUp: () => void;
  onToggleStandardLayout: () => void;
  onAdjustDuration?: (additionalMinutes: number) => void;
  onSetDuration?: (newMinutes: number) => void;
  strictTiming?: boolean;
  timerPaused?: boolean;
}

export const IeltsExamLayout: React.FC<IeltsExamLayoutProps> = ({
  exam,
  currentIndex,
  onSelectQuestionIndex,
  onSelectAnswer,
  onToggleMark,
  onPrev,
  onNext,
  onSubmitClick,
  onTimeUp,
  onToggleStandardLayout,
  onAdjustDuration,
  onSetDuration,
  strictTiming = false,
  timerPaused = false,
}) => {
  // Mobile view switcher (passage vs question)
  const [mobilePane, setMobilePane] = useState<"passage" | "question">("question");

  // Themes & font sizes (hydrated in useEffect to avoid SSR mismatch)
  const [theme, setTheme] = useState<IeltsTheme>("standard");
  const [fontSize, setFontSize] = useState<IeltsFontSize>("standard");

  // Splitter ratio (percentage of left pane, default 50%)
  const [leftPercent, setLeftPercent] = useState<number>(50);

  useEffect(() => {
    setTheme(loadIeltsTheme());
    setFontSize(loadIeltsFontSize());
    try {
      const saved = localStorage.getItem("paper_ielts_split_percent");
      if (saved) {
        const parsed = parseFloat(saved);
        if (parsed >= 20 && parsed <= 80) setLeftPercent(parsed);
      }
    } catch {}
  }, []);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Highlighting & Notes
  const [highlights, setHighlights] = useState<IeltsHighlight[]>(() =>
    loadIeltsHighlights(exam.id)
  );

  // Help modal
  const [showHelpModal, setShowHelpModal] = useState(false);

  // Group questions by passage
  const passageGroups = React.useMemo(() => {
    return groupQuestionsByPassage(exam.questions);
  }, [exam.questions]);

  // Determine active passage group based on current question index
  const activeGroupIndex = React.useMemo(() => {
    const foundIdx = passageGroups.findIndex((g) =>
      g.questionIndices.includes(currentIndex)
    );
    return foundIdx !== -1 ? foundIdx : 0;
  }, [passageGroups, currentIndex]);

  const activeGroup = passageGroups[activeGroupIndex] || {
    passageId: "default",
    passageTitle: "Reading Passage",
    passageContent: "",
    questionIndices: [],
    questionNumbers: [],
  };

  // Persist highlights
  const handleAddHighlight = useCallback(
    (newHl: Omit<IeltsHighlight, "id" | "createdAt">) => {
      const item: IeltsHighlight = {
        ...newHl,
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setHighlights((prev) => {
        const next = [...prev, item];
        saveIeltsHighlights(exam.id, next);
        return next;
      });
    },
    [exam.id]
  );

  const handleRemoveHighlight = useCallback(
    (highlightId: string) => {
      setHighlights((prev) => {
        const next = prev.filter((h) => h.id !== highlightId);
        saveIeltsHighlights(exam.id, next);
        return next;
      });
    },
    [exam.id]
  );

  const handleUpdateNote = useCallback(
    (highlightId: string, note: string) => {
      setHighlights((prev) => {
        const next = prev.map((h) =>
          h.id === highlightId ? { ...h, note } : h
        );
        saveIeltsHighlights(exam.id, next);
        return next;
      });
    },
    [exam.id]
  );

  const handleClearPassageHighlights = useCallback(
    (pId: string) => {
      setHighlights((prev) => {
        const next = prev.filter((h) => h.passageId !== pId);
        saveIeltsHighlights(exam.id, next);
        return next;
      });
    },
    [exam.id]
  );

  const handleChangeTheme = (t: IeltsTheme) => {
    setTheme(t);
    saveIeltsTheme(t);
  };

  const handleChangeFontSize = (s: IeltsFontSize) => {
    setFontSize(s);
    saveIeltsFontSize(s);
  };

  // Splitter dragging logic
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    window.getSelection()?.removeAllRanges();
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const handleTouchStart = () => {
    setIsDragging(true);
    window.getSelection()?.removeAllRanges();
  };

  useEffect(() => {
    let animFrameId: number | null = null;

    const handleMove = (clientX: number) => {
      if (!isDragging || !containerRef.current) return;
      if (animFrameId) cancelAnimationFrame(animFrameId);

      animFrameId = requestAnimationFrame(() => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const currentWidth = rect.width;
        if (currentWidth <= 0) return;
        const relativeX = clientX - rect.left;
        const pct = (relativeX / currentWidth) * 100;
        // Clamp between 20% and 80% with 1-decimal precision
        const clamped = Math.max(20, Math.min(80, Math.round(pct * 10) / 10));
        setLeftPercent(clamped);
        try {
          localStorage.setItem("paper_ielts_split_percent", clamped.toString());
        } catch {}
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      handleMove(e.clientX);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handleMove(e.touches[0].clientX);
      }
    };

    const handleStopDrag = () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      setIsDragging(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.getSelection()?.removeAllRanges();
    };

    if (isDragging) {
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("mousemove", handleMouseMove, { passive: false });
      window.addEventListener("mouseup", handleStopDrag);
      window.addEventListener("touchmove", handleTouchMove, { passive: true });
      window.addEventListener("touchend", handleStopDrag);
    } else {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    return () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleStopDrag);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleStopDrag);
    };
  }, [isDragging]);

  // Reset splitter to 50% on double click
  const handleSplitterDoubleClick = () => {
    setLeftPercent(50);
    try {
      localStorage.setItem("paper_ielts_split_percent", "50");
    } catch {}
  };

  // Keyboard navigation shortcuts (Alt+P, Alt+N, Alt+R)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.altKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        onPrev();
      } else if (e.altKey && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        onNext();
      } else if (e.altKey && (e.key === "r" || e.key === "R")) {
        e.preventDefault();
        onToggleMark();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onPrev, onNext, onToggleMark]);

  const currentQ = exam.questions[currentIndex];
  const questionIds = exam.questions.map((q) => q.id);

  // For linked IELTS pair questions (e.g. Q23-24 Choose TWO), combine sibling letters into one synced selection string
  const currentSelectedAnswer = React.useMemo(() => {
    if (!currentQ) return "";
    if (!currentQ.pairGroupId) return exam.answers[currentQ.id] || "";
    const siblings = exam.questions.filter((q) => q.pairGroupId === currentQ.pairGroupId);
    const letters = new Set<string>();
    for (const sq of siblings) {
      const val = (exam.answers[sq.id] || "").toUpperCase();
      for (const ch of val) {
        if (/[A-K]/.test(ch)) letters.add(ch);
      }
    }
    return Array.from(letters).sort().join("");
  }, [currentQ, exam.questions, exam.answers]);

  // Map questions by their question number for fast blank lookups
  const questionsByNumber = React.useMemo(() => {
    const map: Record<number, Question> = {};
    exam.questions.forEach((q) => {
      map[q.number] = q;
    });
    return map;
  }, [exam.questions]);

  // Jump to question when clicking an interactive cloze blank in the passage
  const handleSelectQuestionNumber = useCallback(
    (qNum: number) => {
      const targetIdx = exam.questions.findIndex((q) => q.number === qNum);
      if (targetIdx !== -1) {
        onSelectQuestionIndex(targetIdx);
        setMobilePane("question");
      }
    },
    [exam.questions, onSelectQuestionIndex]
  );

  // Compute text for questions range in this passage, e.g. "第 1 – 13 题" or non-contiguous "第 1、6 题"
  const passageQuestionRangeText = formatQuestionNumberSpan(activeGroup.questionNumbers, true);
  const isListeningGroup = isIeltsListeningPassage(
    activeGroup.passageId,
    activeGroup.passageTitle,
    activeGroup.audioUrl
  );
  const currentHasPairedSiblings = Boolean(
    currentQ?.pairGroupId &&
      exam.questions.filter((q) => q.pairGroupId === currentQ.pairGroupId).length >= 2
  );

  return (
    <div className="ielts-exam-root fixed inset-0 z-20 flex flex-col bg-slate-100 overflow-hidden select-none font-sans">
      {/* 1. IELTS Official Header */}
      <IeltsHeader
        title={exam.title}
        startTime={exam.startTime || Date.now()}
        durationSeconds={exam.duration}
        onTimeUp={onTimeUp}
        onSubmitClick={onSubmitClick}
        onHelpClick={() => setShowHelpModal(true)}
        theme={theme}
        onChangeTheme={handleChangeTheme}
        fontSize={fontSize}
        onChangeFontSize={handleChangeFontSize}
        onToggleLayout={onToggleStandardLayout}
        activePassageTitle={activeGroup.passageTitle}
        onAdjustDuration={strictTiming ? undefined : onAdjustDuration}
        onSetDuration={strictTiming ? undefined : onSetDuration}
        strictTiming={strictTiming}
        paused={timerPaused}
      />

      {/* Mobile Passage / Question Switcher Bar (< md) */}
      <div className="md:hidden flex items-center bg-slate-200/90 border-b border-slate-300 px-3 py-1.5 gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={() => setMobilePane("passage")}
          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition text-center ${
            mobilePane === "passage"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {isListeningGroup ? "🎧 听力音频与原文" : "📄 查看英文原文"}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("question")}
          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition text-center ${
            mobilePane === "question"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          ✍️ 题目作答区 ({currentIndex + 1}/{exam.questions.length})
        </button>
      </div>

      {/* 2. Main Resizable 2-Pane Split Body */}
      <div
        ref={containerRef}
        className={`flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden relative ${
          isDragging ? "select-none cursor-col-resize" : ""
        }`}
      >
        {/* 全屏透明拖拽遮罩：拖动时完全拦截鼠标事件，杜绝意外划词高亮、选项点选与拖拽丢失 */}
        {isDragging && (
          <div
            className="fixed inset-0 z-50 cursor-col-resize select-none"
            style={{ userSelect: "none" }}
          />
        )}

        {/* Left Pane: Reading Passage with Highlight & Note Tools */}
        <div
          style={{ ["--left-pane-width" as any]: `${leftPercent}%` }}
          className={`h-full min-h-0 overflow-hidden relative flex-shrink-0 w-full md:w-[var(--left-pane-width)] ${
            mobilePane === "passage" ? "block flex-1 md:flex-none" : "hidden md:block"
          } ${isDragging ? "pointer-events-none select-none" : ""}`}
        >
          <IeltsPassagePane
            passageId={activeGroup.passageId}
            passageTitle={activeGroup.passageTitle}
            passageContent={activeGroup.passageContent}
            audioUrl={activeGroup.audioUrl}
            highlights={highlights}
            onAddHighlight={handleAddHighlight}
            onRemoveHighlight={handleRemoveHighlight}
            onUpdateNote={handleUpdateNote}
            onClearPassageHighlights={handleClearPassageHighlights}
            theme={theme}
            fontSize={fontSize}
            currentQuestionNumber={currentQ?.number}
            onSelectQuestionNumber={handleSelectQuestionNumber}
            answers={exam.answers}
            questionsByNumber={questionsByNumber}
          />
        </div>

        {/* Draggable Splitter Bar */}
        <div
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onDoubleClick={handleSplitterDoubleClick}
          title="按住鼠标左右拖拽调节文章与题目宽度，双击恢复 50%:50%"
          className={`w-2.5 hidden md:flex items-center justify-center cursor-col-resize z-30 transition-colors group flex-shrink-0 select-none relative ${
            isDragging
              ? "bg-blue-600 ring-2 ring-blue-400"
              : "bg-slate-300 hover:bg-blue-500"
          }`}
        >
          <div
            className={`w-1 h-8 rounded-full transition-colors ${
              isDragging ? "bg-white" : "bg-slate-400 group-hover:bg-white"
            }`}
          />
        </div>

        {/* Right Pane: Question Card & Options */}
        <div
          className={`flex-1 min-w-0 min-h-0 h-full overflow-hidden ${
            mobilePane === "question" ? "block" : "hidden md:block"
          } ${isDragging ? "pointer-events-none select-none" : ""}`}
        >
          {currentQ ? (
            <IeltsQuestionPane
              question={currentQ}
              currentIndex={currentIndex}
              totalQuestions={exam.questions.length}
              selectedAnswer={currentSelectedAnswer}
              isMarked={exam.markedQuestions.includes(currentQ.id)}
              onSelectAnswer={onSelectAnswer}
              onToggleMark={onToggleMark}
              onPrev={onPrev}
              onNext={onNext}
              isFirst={currentIndex === 0}
              isLast={currentIndex === exam.questions.length - 1}
              allowPrev={exam.settings?.allowPrev ?? true}
              theme={theme}
              fontSize={fontSize}
              passageQuestionRangeText={passageQuestionRangeText}
              hasPairedSiblings={currentHasPairedSiblings}
            />
          ) : (
            <div className="p-10 text-center text-slate-400">
              未找到题目
            </div>
          )}
        </div>
      </div>

      {/* 3. IELTS Bottom Navigation Bar */}
      <IeltsBottomBar
        passageGroups={passageGroups}
        activePassageIndex={activeGroupIndex}
        onSelectPassage={(gIdx) => {
          const targetGroup = passageGroups[gIdx];
          if (targetGroup && targetGroup.questionIndices.length > 0) {
            onSelectQuestionIndex(targetGroup.questionIndices[0]);
          }
        }}
        currentIndex={currentIndex}
        onSelectQuestionIndex={onSelectQuestionIndex}
        totalQuestions={exam.questions.length}
        answers={exam.answers}
        markedQuestions={exam.markedQuestions}
        questionIds={questionIds}
        onPrev={onPrev}
        onNext={onNext}
        isFirst={currentIndex === 0}
        isLast={currentIndex === exam.questions.length - 1}
        theme={theme}
      />

      {/* 4. IELTS Help Modal */}
      <IeltsHelpModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
      />
    </div>
  );
};

export default IeltsExamLayout;
