"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
} from "lucide-react";
import {
  canonicalChoiceAnswer,
  estimateIeltsListeningBand,
  gradePairedChoiceGroup,
  isQuestionAnswerMatch,
} from "@/utils/answerUtils";

interface ListeningPart {
  part: number;
  title: string;
  audioUrl: string;
  contextMarkdown?: string;
  imageUrl?: string;
  imageUrls?: string[];
  script?: string;
}

interface ListeningQuestion {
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

interface ListeningExam {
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

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderInlineMarkdown(text: string): React.ReactNode {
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
      return <em className="italic text-slate-600">{renderInlineMarkdown(inner)}</em>;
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

function renderSimpleMarkdown(md: string) {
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
                      {renderInlineMarkdown(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr key={ri} className="bg-white even:bg-slate-50/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-200 px-3 py-2 text-slate-700 leading-relaxed">
                        {renderInlineMarkdown(cell)}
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
          {renderInlineMarkdown(headingText)}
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
          className={`text-xs sm:text-sm text-slate-700 leading-relaxed flex items-start gap-2 ${
            indent ? "pl-5" : "pl-1"
          }`}
        >
          <span className="text-amber-600 font-bold mt-0.5">•</span>
          <span>{renderInlineMarkdown(trimmed.slice(2))}</span>
        </div>
      );
    } else {
      blocks.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed mt-2">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
    i++;
  }
  return blocks;
}

export default function IeltsListeningPage() {
  const params = useParams<{ id: string }>();
  const examId = params?.id || "";

  const [exam, setExam] = useState<ListeningExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePart, setActivePart] = useState<number>(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [limitHintByKey, setLimitHintByKey] = useState<Record<string, string>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioReloadNonce, setAudioReloadNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioLoading, setAudioLoading] = useState(true);
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    if (!examId) return;
    fetch(`/api/ielts-listening?id=${encodeURIComponent(examId)}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) throw new Error(data.error || "加载失败");
        setExam(data);
        try {
          const saved = localStorage.getItem(`ielts_listening_${examId}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.answers) setAnswers(parsed.answers);
            if (parsed.submitted) setSubmitted(true);
          }
        } catch {}
      })
      .catch((err) => setErrorMsg(err.message))
      .finally(() => setLoading(false));
  }, [examId]);

  useEffect(() => {
    if (!showSubmitConfirm && !zoomImageUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSubmitConfirm(false);
        setZoomImageUrl(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSubmitConfirm, zoomImageUrl]);

  const currentPartObj = useMemo(
    () => exam?.parts.find((p) => p.part === activePart) || exam?.parts[0],
    [exam, activePart]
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
    () => (exam?.questions || []).filter((q) => q.part === activePart),
    [exam, activePart]
  );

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

  // Reset audio state cleanly on part switch or reload
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(false);
    setAudioLoading(true);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.playbackRate = playbackRate;
      a.load();
    }
  }, [activePart, currentPartObj?.audioUrl, audioReloadNonce]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const persistAnswers = (next: Record<string, string>) => {
    try {
      localStorage.setItem(
        `ielts_listening_${examId}`,
        JSON.stringify({ answers: next, submitted: false })
      );
    } catch {}
  };

  const setAnswer = (qId: string, val: string) => {
    if (submitted) return;
    setAnswers((prev) => {
      const next = { ...prev, [qId]: val };
      if (!val.trim()) delete next[qId];
      persistAnswers(next);
      return next;
    });
  };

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
      persistAnswers(next);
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
    if (!exam) {
      return {
        score: 0,
        total: 40,
        totalQuestions: 40,
        answered: 0,
        perQuestion: {} as Record<string, { isCorrect: boolean; earned: number; max: number }>,
        perPair: {} as Record<string, { earned: number; max: number; picked: string[]; matched: string[] }>,
      };
    }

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
    try {
      localStorage.setItem(
        `ielts_listening_${examId}`,
        JSON.stringify({
          answers,
          submitted: true,
          score: grading.score,
          totalPoints: grading.total,
          submittedAt: Date.now(),
        })
      );
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
  };

  const handleReset = () => {
    setAnswers({});
    setSubmitted(false);
    setShowScript(false);
    setLimitHintByKey({});
    try {
      localStorage.removeItem(`ielts_listening_${examId}`);
      window.dispatchEvent(new Event("paper-recents-changed"));
    } catch {}
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) {
      a.pause();
    } else {
      a.play().catch(() => {
        setAudioError(true);
        setAudioLoading(false);
      });
    }
  };

  const seekBy = (delta: number) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + delta));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header title="剑桥雅思听力" />
        <div className="max-w-5xl mx-auto p-8 text-center text-slate-500 text-sm">
          正在加载听力试卷...
        </div>
      </div>
    );
  }

  if (errorMsg || !exam || !currentPartObj) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header title="剑桥雅思听力" />
        <div className="max-w-3xl mx-auto p-8 text-center space-y-4">
          <p className="text-rose-600 font-bold">{errorMsg || "未找到该套听力试卷"}</p>
          <Link href="/ielts" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
            <ArrowLeft className="w-4 h-4" /> 返回雅思真题中心
          </Link>
        </div>
      </div>
    );
  }

  const unansweredCount = Math.max(0, grading.totalQuestions - grading.answered);

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/40 via-slate-50 to-slate-100/70 pb-24">
      <Header
        title={exam.title}
        subtitle={`剑桥雅思 ${exam.book} 听力真题 · 原版音频播放 · 自动判分 · 原文对照`}
      />

      {/* HTML5 Audio Element (keyed per audioUrl for clean reload and consistent error detection across parts) */}
      <audio
        key={`${currentPartObj.audioUrl}-${audioReloadNonce}`}
        ref={audioRef}
        src={currentPartObj.audioUrl}
        preload="auto"
        onLoadStart={() => {
          setAudioLoading(true);
          setAudioError(false);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setAudioLoading(false);
          setAudioError(false);
        }}
        onCanPlay={() => {
          setAudioLoading(false);
          setAudioError(false);
        }}
        onError={() => {
          setAudioLoading(false);
          setAudioError(true);
          setIsPlaying(false);
        }}
      />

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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowScript((v) => !v)}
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
                onClick={handleReset}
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
                <div className="text-2xl font-black">
                  {grading.score} / {grading.total} 分
                  <span className="ml-2 text-sm font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                    预估雅思 {estimateIeltsListeningBand(grading.score)} 分
                  </span>
                </div>
              </div>
            </div>
            <div className="text-xs text-emerald-50">
              已展示每题官方答案；点击上方「查看听力原文」可边听边精听复盘。
            </div>
          </div>
        )}

        {/* Sticky Part Switcher + Audio Player */}
        <div className="sticky top-14 sm:top-16 z-20 bg-white/95 backdrop-blur-md border border-amber-200 rounded-3xl p-4 shadow-md space-y-3">
          {/* Part Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {exam.parts.map((p) => (
              <button
                key={p.part}
                type="button"
                onClick={() => setActivePart(p.part)}
                className={`min-w-[74px] text-center px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  activePart === p.part
                    ? "bg-amber-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                }`}
              >
                第 {p.part} 部分
              </button>
            ))}
            <span className="ml-2 text-xs font-semibold text-slate-500 truncate">
              {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
            </span>
          </div>

          {/* Audio Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => seekBy(-10)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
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
                {audioLoading && !audioError && duration === 0 ? (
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
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                title="前进 10 秒"
                aria-label="前进 10 秒"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2.5">
              <span className="text-[11px] font-mono text-slate-600 w-10 text-right">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={currentTime}
                aria-label="音频播放进度条"
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = val;
                  setCurrentTime(val);
                }}
                className="flex-1 accent-amber-600 cursor-pointer"
              />
              <span className="text-[11px] font-mono text-slate-500 w-10">
                {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {[0.75, 1, 1.25, 1.5].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackRate(spd)}
                  className={`min-w-[46px] text-center px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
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

          {audioError && (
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
                onClick={() => setAudioReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>重新加载</span>
              </button>
            </div>
          )}
        </div>

        {/* Context Notes / Table / Map Images */}
        {(currentPartObj.contextMarkdown || partImages.length > 0) && (
          <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
            {currentPartObj.contextMarkdown && (
              <div>{renderSimpleMarkdown(currentPartObj.contextMarkdown)}</div>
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

        {/* Audioscript Panel (toggleable) */}
        {showScript && currentPartObj.script && (
          <section className="bg-slate-900 text-slate-100 rounded-3xl p-5 sm:p-6 shadow-md space-y-2">
            <div className="text-xs font-bold tracking-wider text-amber-400">
              听力原文 · 第 {currentPartObj.part} 部分 · {currentPartObj.title.replace(/^Part\s+\d+\s*[:：]\s*/i, "")}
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
                  className={`bg-white rounded-2xl border p-4 sm:p-5 transition ${
                    submitted
                      ? allCorrect
                        ? "border-emerald-300 bg-emerald-50/30"
                        : partialCorrect
                        ? "border-amber-300 bg-amber-50/30"
                        : "border-rose-300 bg-rose-50/25"
                      : "border-slate-200 shadow-2xs"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold whitespace-nowrap">
                        {qLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-purple-700 text-[11px] font-bold">
                        双选题 · 限选 {maxSel} 项（共 {groupQs.length} 分）
                      </span>
                    </div>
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
            const isCorrect = submitted && Boolean(grading.perQuestion[q.id]?.isCorrect);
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
            const isMediumGrid = !isMapOptions && !isShortWordsGrid && optionKeys.length >= 6 && optionKeys.length % 2 === 0 && optMaxLen <= 28;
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
                className={`bg-white rounded-2xl border p-4 sm:p-5 transition ${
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
                          <span className={isMapOptions ? "font-semibold whitespace-nowrap" : "flex-1 min-w-0 leading-relaxed"}>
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
                      你的作答：<strong className="font-mono text-slate-800">{ua || "未作答"}</strong>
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

        {/* Bottom Part Navigation */}
        <div className="flex items-center justify-between pt-4">
          <button
            type="button"
            disabled={activePart <= 1}
            onClick={() => setActivePart((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            ← 上一部分
          </button>
          {activePart < 4 ? (
            <button
              type="button"
              onClick={() => setActivePart((p) => Math.min(4, p + 1))}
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
              </div>
              {unansweredCount > 0 ? (
                <div className="text-amber-700 font-semibold">
                  还有 {unansweredCount} 题尚未作答，交卷后将立即核对官方答案并换算雅思预估分数。
                </div>
              ) : (
                <div className="text-emerald-700 font-semibold">
                  全部 {grading.totalQuestions} 题均已作答，可以交卷判分！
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
