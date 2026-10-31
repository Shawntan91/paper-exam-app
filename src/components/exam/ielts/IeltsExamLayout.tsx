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
}) => {
  // Themes & font sizes
  const [theme, setTheme] = useState<IeltsTheme>(() => loadIeltsTheme());
  const [fontSize, setFontSize] = useState<IeltsFontSize>(() => loadIeltsFontSize());

  // Splitter ratio (percentage of left pane, default 50%)
  const [leftPercent, setLeftPercent] = useState<number>(50);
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
  const handleMouseDown = () => {
    setIsDragging(true);
  };

  const handleTouchStart = () => {
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMove = (clientX: number) => {
      if (!isDragging || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const currentWidth = rect.width;
      const relativeX = clientX - rect.left;
      const pct = (relativeX / currentWidth) * 100;
      // Clamp between 25% and 75%
      const clamped = Math.max(25, Math.min(75, pct));
      setLeftPercent(clamped);
    };

    const handleMouseMove = (e: MouseEvent) => {
      handleMove(e.clientX);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handleMove(e.touches[0].clientX);
      }
    };

    const handleStopDrag = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleStopDrag);
      window.addEventListener("touchmove", handleTouchMove);
      window.addEventListener("touchend", handleStopDrag);
    } else {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleStopDrag);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleStopDrag);
    };
  }, [isDragging]);

  // Reset splitter to 50% on double click
  const handleSplitterDoubleClick = () => {
    setLeftPercent(50);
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
      }
    },
    [exam.questions, onSelectQuestionIndex]
  );

  // Compute text for questions range in this passage, e.g. "Questions 21 - 25"
  const startNum = activeGroup.questionNumbers[0] || 1;
  const endNum = activeGroup.questionNumbers[activeGroup.questionNumbers.length - 1] || exam.questions.length;
  const passageQuestionRangeText = `Questions ${startNum} – ${endNum}`;

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-slate-100 overflow-hidden select-none font-sans">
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
        onAdjustDuration={onAdjustDuration}
        onSetDuration={onSetDuration}
      />

      {/* 2. Main Resizable 2-Pane Split Body */}
      <div
        ref={containerRef}
        className="flex-1 flex flex-col md:flex-row overflow-hidden relative"
      >
        {/* Left Pane: Reading Passage with Highlight & Note Tools */}
        <div
          style={{ width: `${leftPercent}%` }}
          className="h-full hidden md:block overflow-hidden relative"
        >
          <IeltsPassagePane
            passageId={activeGroup.passageId}
            passageTitle={activeGroup.passageTitle}
            passageContent={activeGroup.passageContent}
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
          className="w-2 hidden md:flex items-center justify-center bg-slate-300 hover:bg-blue-500 cursor-col-resize z-20 transition-colors group flex-shrink-0"
        >
          <div className="w-1 h-8 rounded-full bg-slate-400 group-hover:bg-white transition-colors" />
        </div>

        {/* Right Pane: Question Card & Options */}
        <div
          style={{ width: `${100 - leftPercent}%` }}
          className="flex-1 h-full overflow-hidden"
        >
          {currentQ ? (
            <IeltsQuestionPane
              question={currentQ}
              currentIndex={currentIndex}
              totalQuestions={exam.questions.length}
              selectedAnswer={exam.answers[currentQ.id]}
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
            />
          ) : (
            <div className="p-10 text-center text-slate-400">
              No question found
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
