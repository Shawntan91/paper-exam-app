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
} from "lucide-react";
import { isQuestionAnswerMatch } from "@/utils/answerUtils";

interface ListeningPart {
  part: number;
  title: string;
  audioUrl: string;
  contextMarkdown?: string;
  imageUrl?: string;
  script?: string;
}

interface ListeningQuestion {
  id: string;
  number: number;
  part: number;
  type: "single_choice" | "multiple_choice" | "fill_in_blank";
  points: number;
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

function estimateBand(score: number): string {
  if (score >= 39) return "9.0";
  if (score >= 37) return "8.5";
  if (score >= 35) return "8.0";
  if (score >= 32) return "7.5";
  if (score >= 30) return "7.0";
  if (score >= 26) return "6.5";
  if (score >= 23) return "6.0";
  if (score >= 18) return "5.5";
  if (score >= 16) return "5.0";
  if (score >= 13) return "4.5";
  if (score >= 10) return "4.0";
  return "<4.0";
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
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr key={ri} className="bg-white even:bg-slate-50/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-200 px-3 py-2 text-slate-700 leading-relaxed">
                        {cell}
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
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith("**") && line.trim().endsWith("**")) {
      blocks.push(
        <h4 key={`h-${i}`} className="text-sm sm:text-base font-black text-slate-900 mt-3 mb-1">
          {line.trim().slice(2, -2)}
        </h4>
      );
    } else if (line.trim().startsWith("- ")) {
      const indent = line.startsWith("  - ");
      blocks.push(
        <div
          key={`li-${i}`}
          className={`text-xs sm:text-sm text-slate-700 leading-relaxed flex items-start gap-2 ${
            indent ? "pl-5" : "pl-1"
          }`}
        >
          <span className="text-amber-600 font-bold mt-0.5">•</span>
          <span>{line.trim().slice(2)}</span>
        </div>
      );
    } else {
      blocks.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed mt-2">
          {line}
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

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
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

  const currentPartObj = useMemo(
    () => exam?.parts.find((p) => p.part === activePart) || exam?.parts[0],
    [exam, activePart]
  );

  const partQuestions = useMemo(
    () => (exam?.questions || []).filter((q) => q.part === activePart),
    [exam, activePart]
  );

  // Reset audio state on part switch
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
      audioRef.current.playbackRate = playbackRate;
    }
  }, [activePart, currentPartObj?.audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const setAnswer = (qId: string, val: string) => {
    if (submitted) return;
    setAnswers((prev) => {
      const next = { ...prev, [qId]: val };
      try {
        localStorage.setItem(
          `ielts_listening_${examId}`,
          JSON.stringify({ answers: next, submitted: false })
        );
      } catch {}
      return next;
    });
  };

  const toggleMultiOption = (qId: string, optKey: string) => {
    if (submitted) return;
    const cur = (answers[qId] || "").split("").filter(Boolean);
    const next = cur.includes(optKey)
      ? cur.filter((k) => k !== optKey)
      : [...cur, optKey].sort();
    setAnswer(qId, next.join(""));
  };

  const scoreInfo = useMemo(() => {
    if (!exam) return { score: 0, total: 40, answered: 0 };
    let score = 0;
    let answered = 0;
    for (const q of exam.questions) {
      const ua = (answers[q.id] || "").trim();
      if (ua) answered += 1;
      if (ua && isQuestionAnswerMatch(ua, q.officialAnswer, q.type)) {
        score += q.points || 1;
      }
    }
    return { score, total: exam.totalPoints || 40, answered };
  }, [exam, answers]);

  const handleSubmit = () => {
    setSubmitted(true);
    try {
      localStorage.setItem(
        `ielts_listening_${examId}`,
        JSON.stringify({
          answers,
          submitted: true,
          score: scoreInfo.score,
          totalPoints: scoreInfo.total,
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
      a.play().catch(() => setAudioError(true));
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

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/40 via-slate-50 to-slate-100/70 pb-24">
      <Header title={exam.title} subtitle="Cambridge IELTS 20 Listening · 音频播放 + 自动判分 + 原文对照" />

      {/* Hidden HTML5 Audio Element */}
      <audio
        ref={audioRef}
        src={currentPartObj.audioUrl}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onError={() => setAudioError(true)}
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
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>交卷判分 ({scoreInfo.answered}/{exam.questions.length}题)</span>
              </button>
            )}
          </div>
        </div>

        {/* Score Result Banner */}
        {submitted && (
          <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs text-emerald-100 font-semibold">本套听力判分完成</div>
                <div className="text-2xl font-black">
                  {scoreInfo.score} / {scoreInfo.total} 分
                  <span className="ml-2 text-sm font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
                    预估 Band {estimateBand(scoreInfo.score)}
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
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activePart === p.part
                    ? "bg-amber-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                }`}
              >
                Part {p.part}
              </button>
            ))}
            <span className="ml-2 text-xs font-semibold text-slate-500 truncate">
              {currentPartObj.title}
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
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-10 h-10 rounded-full bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center shadow-sm cursor-pointer"
                title={isPlaying ? "暂停" : "播放"}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                title="前进 10 秒"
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
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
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
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
              <Headphones className="w-4 h-4 shrink-0" />
              <span>当前音频文件暂未加载成功（{currentPartObj.audioUrl}），请稍后刷新或联系管理员确认服务器音频目录。</span>
            </div>
          )}
        </div>

        {/* Context Notes / Table / Map Image */}
        {(currentPartObj.contextMarkdown || currentPartObj.imageUrl) && (
          <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-3">
            {currentPartObj.contextMarkdown && (
              <div>{renderSimpleMarkdown(currentPartObj.contextMarkdown)}</div>
            )}
            {currentPartObj.imageUrl && (
              <div className="pt-2 flex justify-center">
                <img
                  src={currentPartObj.imageUrl}
                  alt={`${currentPartObj.title} map`}
                  className="max-w-full max-h-[480px] rounded-2xl border border-slate-200 shadow-xs object-contain bg-white"
                />
              </div>
            )}
          </section>
        )}

        {/* Audioscript Panel (toggleable) */}
        {showScript && currentPartObj.script && (
          <section className="bg-slate-900 text-slate-100 rounded-3xl p-5 sm:p-6 shadow-md space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Audioscript · {currentPartObj.title}
            </div>
            <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-slate-200 max-h-96 overflow-y-auto pr-2">
              {currentPartObj.script}
            </div>
          </section>
        )}

        {/* Questions for Active Part */}
        <section className="space-y-3.5">
          {partQuestions.map((q) => {
            const ua = answers[q.id] || "";
            const isCorrect = submitted && isQuestionAnswerMatch(ua, q.officialAnswer, q.type);
            const optionKeys = Object.keys(q.options || {}).sort();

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
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold">
                      Q{q.number}
                    </span>
                    {q.questionType && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        {q.questionType}
                      </span>
                    )}
                    {q.points > 1 && (
                      <span className="px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-purple-700 text-[10px] font-bold">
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

                <p className="text-sm font-semibold text-slate-900 leading-relaxed mb-3">
                  {q.content}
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
                  <div className="grid grid-cols-1 gap-2">
                    {optionKeys.map((k) => {
                      const isMulti = q.type === "multiple_choice";
                      const selected = isMulti ? ua.split("").includes(k) : ua === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={submitted}
                          onClick={() => (isMulti ? toggleMultiOption(q.id, k) : setAnswer(q.id, k))}
                          className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-start gap-3 transition cursor-pointer disabled:cursor-default ${
                            selected
                              ? isMulti
                                ? "bg-purple-50 border-purple-500 text-purple-950 font-semibold"
                                : "bg-amber-50 border-amber-500 text-amber-950 font-semibold"
                              : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span
                            className={`w-5 h-5 flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              isMulti ? "rounded" : "rounded-full"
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
                          <span className="leading-relaxed">{q.options[k]}</span>
                        </button>
                      );
                    })}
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
              下一部分 (Part {activePart + 1}) →
            </button>
          ) : !submitted ? (
            <button
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              交卷判分 ✓
            </button>
          ) : null}
        </div>
      </main>
    </div>
  );
}
