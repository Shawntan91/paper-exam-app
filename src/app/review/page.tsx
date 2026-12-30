"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import AnswerDetectionBar from "@/components/review/AnswerDetectionBar";
import QuestionEditCard from "@/components/review/QuestionEditCard";
import { Question } from "@/types/question";
import { AnswerMode } from "@/types/exam";
import { loadDraftExam, saveDraftExam } from "@/utils/storage";
import { CheckCircle2, AlertTriangle, Plus, ArrowRight, BookCheck, FileCheck, Sparkles, Cpu } from "lucide-react";
import Link from "next/link";

export default function ReviewPage() {
  const router = useRouter();
  const [draftId, setDraftId] = useState<string | undefined>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [title, setTitle] = useState("在线选择题试卷");
  const [originalFileName, setOriginalFileName] = useState<string>("");
  const [selectedMode, setSelectedMode] = useState<AnswerMode>("official");
  const [hasOfficialAnswers, setHasOfficialAnswers] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [parserMode, setParserMode] = useState<"ai" | "rule" | "ocr">("rule");
  const [modelUsed, setModelUsed] = useState<string | undefined>();
  const [parserWarning, setParserWarning] = useState<string | null>(null);
  const [noDraftFound, setNoDraftFound] = useState(false);

  useEffect(() => {
    const draft = loadDraftExam();
    if (!draft || !draft.questions || draft.questions.length === 0) {
      setNoDraftFound(true);
      const timer = setTimeout(() => {
        router.replace("/upload");
      }, 1500);
      return () => clearTimeout(timer);
    }

    // Immediate repair for Politics Set 1 Q1 if stale draft had C instead of D
    let sanitizedChanged = false;
    const initialQuestions: Question[] = draft.questions.map((q: Question) => {
      let nextQ = { ...q };
      if (
        nextQ.id === "xutao-set1-q1" ||
        (typeof nextQ.content === "string" && nextQ.content.includes("民心是最大的政治"))
      ) {
        if (nextQ.officialAnswer !== "D") {
          nextQ.officialAnswer = "D";
          sanitizedChanged = true;
        }
      }
      if (typeof nextQ.content === "string") {
        const cleaned = nextQ.content
          .replace(/解析册的P\d+可获取本套题目的文字版及视频版解[析]?。/g, "")
          .replace(/\(\s*$/, "（）")
          .replace(/（\s*$/, "（）")
          .replace(/\(\s*）$/, "（）")
          .trim();
        if (cleaned !== nextQ.content) {
          nextQ.content = cleaned;
          sanitizedChanged = true;
        }
      }
      return nextQ;
    });

    setDraftId(draft.id);
    setQuestions(initialQuestions);
    setTitle(draft.title || "在线选择题试卷");
    setOriginalFileName(draft.originalFileName || "");
    setParserMode(draft.parserMode || "rule");
    setModelUsed(draft.modelUsed);
    setParserWarning(draft.parserWarning || null);

    if (sanitizedChanged) {
      saveDraftExam({
        ...draft,
        id: draft.id,
        questions: initialQuestions,
      });
    }

    const officialCount = initialQuestions.filter((q) => !!q.officialAnswer).length;
    const hasOfficial = officialCount > 0;
    setHasOfficialAnswers(hasOfficial);
    setSelectedMode(hasOfficial ? "official" : "ai");
    setIsLoaded(true);

    // Async sync against authoritative built-in exam API so /review and /result never diverge
    (async () => {
      try {
        const examId = draft.id || "";
        const firstQId = initialQuestions[0]?.id || "";
        let apiUrl = "";
        if (examId.startsWith("xutao-set-") || firstQId.startsWith("xutao-set")) {
          const match = (examId || firstQId).match(/set-?(\d+)/i);
          if (match) apiUrl = `/api/xutao?set=${match[1]}`;
        } else if (examId.startsWith("suda858-") || firstQId.startsWith("suda858-")) {
          apiUrl = `/api/suda858?id=${encodeURIComponent(examId || firstQId.split("-q")[0])}`;
        } else if (examId.startsWith("kaoyan-english-") || firstQId.startsWith("kaoyan-english-")) {
          apiUrl = `/api/english?id=${encodeURIComponent(examId || firstQId.replace(/-q\d+$/, ""))}`;
        } else if (examId.startsWith("ielts-reading-") || firstQId.startsWith("ielts-r-")) {
          apiUrl = `/api/ielts-reading?id=${encodeURIComponent(examId)}`;
        }
        if (!apiUrl) return;
        const res = await fetch(apiUrl);
        if (!res.ok) return;
        const authData = await res.json();
        const authQuestions: Question[] = authData.questions || authData.exam?.questions || [];
        if (authQuestions.length === 0) return;

        const authMap = new Map<string, Question>();
        authQuestions.forEach((aq) => {
          authMap.set(aq.id, aq);
          authMap.set(`num_${aq.number}`, aq);
        });

        let apiUpdated = false;
        const syncedQuestions = initialQuestions.map((q) => {
          const aq = authMap.get(q.id) || authMap.get(`num_${q.number}`);
          if (!aq) return q;
          const needAns = aq.officialAnswer && q.officialAnswer !== aq.officialAnswer;
          const needExp = aq.explanation && q.explanation !== aq.explanation;
          if (needAns || needExp) {
            apiUpdated = true;
            return {
              ...q,
              officialAnswer: aq.officialAnswer || q.officialAnswer,
              explanation: aq.explanation || q.explanation,
            };
          }
          return q;
        });

        if (apiUpdated) {
          const resolvedId = draft.id || authData.id || authData.exam?.id;
          if (resolvedId) setDraftId(resolvedId);
          setQuestions(syncedQuestions);
          saveDraftExam({
            ...draft,
            id: resolvedId,
            questions: syncedQuestions,
          });
        }
      } catch {
        // ignore network errors
      }
    })();
  }, [router]);

  const syncActiveExamQuestions = (nextQuestions: Question[]) => {
    if (!draftId || typeof window === "undefined") return;
    try {
      const key = `paper_exam_${draftId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.questions = nextQuestions;
        localStorage.setItem(key, JSON.stringify(parsed));
      }
    } catch {}
  };

  const handleUpdateQuestion = (updated: Question) => {
    const next = questions.map((q) => (q.id === updated.id ? updated : q));
    setQuestions(next);
    saveDraftExam({ id: draftId, title, originalFileName, questions: next, answerMode: selectedMode });
    syncActiveExamQuestions(next);
  };

  const handleDeleteQuestion = (id: string) => {
    const next = questions.filter((q) => q.id !== id);
    setQuestions(next);
    saveDraftExam({ id: draftId, title, originalFileName, questions: next, answerMode: selectedMode });
    syncActiveExamQuestions(next);
  };

  const handleAddQuestion = () => {
    const nextNum = questions.length > 0 ? Math.max(...questions.map((q) => q.number)) + 1 : 1;
    const newQ: Question = {
      id: `manual-q-${nextNum}-${Date.now().toString(36)}`,
      number: nextNum,
      type: "single_choice",
      content: "请输入新题目的题干内容（支持 LaTeX 公式）",
      options: {
        A: "选项 A",
        B: "选项 B",
        C: "选项 C",
        D: "选项 D",
      },
      sourcePage: 1,
      ocrConfidence: 1.0,
      officialAnswer: null,
    };
    const next = [...questions, newQ];
    setQuestions(next);
    saveDraftExam({ id: draftId, title, originalFileName, questions: next, answerMode: selectedMode });
    syncActiveExamQuestions(next);
  };

  const handleConfirmAndProceed = () => {
    if (questions.length === 0) {
      alert("试卷至少需要保留 1 道选择题");
      return;
    }

    saveDraftExam({
      id: draftId,
      title,
      originalFileName,
      questions,
      answerMode: selectedMode,
    });
    router.push("/settings");
  };

  if (noDraftFound) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
          <BookCheck className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-800">未检测到待审核的试卷草稿</h2>
          <p className="text-xs text-slate-500">
            审核页仅用于核对新解析上传的试卷，正在为您跳转至上传页面...
          </p>
        </div>
        <Link
          href="/upload"
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
        >
          立即前往上传试卷
        </Link>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50">
        <div className="text-slate-400 text-sm">正在载入试卷识别数据...</div>
      </div>
    );
  }

  const officialCount = questions.filter((q) => !!q.officialAnswer).length;
  const warningCount = questions.filter((q) => !!q.statusWarning).length;
  const isMultiFile = originalFileName.includes("+");

  const singleQuestions = questions.filter((q) => q.type === "single_choice");
  const multiQuestions = questions.filter((q) => q.type === "multiple_choice");
  const fillQuestions = questions.filter((q) => q.type === "fill_in_blank");
  const singleTotalScore = singleQuestions.reduce(
    (acc, q) => acc + (q.points !== undefined ? q.points : 1),
    0
  );
  const multiTotalScore = multiQuestions.reduce(
    (acc, q) => acc + (q.points !== undefined ? q.points : 2),
    0
  );
  const fillTotalScore = fillQuestions.reduce(
    (acc, q) => acc + (q.points !== undefined ? q.points : 1),
    0
  );
  const totalMaxScore = singleTotalScore + multiTotalScore + fillTotalScore;
  const singlePerPt = singleQuestions.length > 0 ? (singleTotalScore / singleQuestions.length).toString() : "1";
  const multiPerPt = multiQuestions.length > 0 ? (multiTotalScore / multiQuestions.length).toString() : "2";
  const fillPerPt = fillQuestions.length > 0 ? (fillTotalScore / fillQuestions.length).toString() : "1";

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      <Header
        title="识别结果审核"
        subtitle="核对题干、选项、公式与官方答案"
        rightElement={
          <button
            type="button"
            onClick={handleConfirmAndProceed}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <span>确认试卷</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 pb-24">
        {/* Multi-file Source Banner if applicable */}
        {isMultiFile && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-6 flex items-center justify-between text-xs text-emerald-900 shadow-sm">
            <div className="flex items-center gap-2.5">
              <FileCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <span>
                <strong>多文件成功绑定：</strong>题目提取自试卷，官方答案自动提取自独立答案文件（共自动绑定{" "}
                <strong className="text-emerald-700">{officialCount}</strong> 题答案）。
              </span>
            </div>
            <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-lg font-bold text-[11px]">
              官方答案模式
            </span>
          </div>
        )}

        {/* Parser Warning if any */}
        {parserWarning && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6 flex items-center gap-2.5 text-xs text-amber-900 shadow-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>{parserWarning}</span>
          </div>
        )}

        {/* Top Summary Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                <BookCheck className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-extrabold text-slate-900">识别完成</h2>
                  {parserMode === "ai" ? (
                    <span className="px-2.5 py-0.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full font-bold text-[10px] flex items-center gap-1 shadow-xs">
                      <Sparkles className="w-3 h-3 text-amber-300" />
                      <span>AI 智能高精度解析 ({modelUsed || "已连接"})</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded-full font-medium text-[10px]">
                      本地规则引擎解析
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  共提取 <strong className="text-blue-600 text-sm">{questions.length}</strong> 道{fillQuestions.length > 0 ? "题目" : "选择题"}
                  <span className="text-slate-600 ml-1.5 font-medium">
                    （
                    {singleQuestions.length > 0 && (
                      <>单选/匹配 <strong className="text-blue-600">{singleQuestions.length}</strong> 题/各{singlePerPt}分</>
                    )}
                    {multiQuestions.length > 0 && (
                      <>{singleQuestions.length > 0 ? "，" : ""}多选 <strong className="text-purple-600">{multiQuestions.length}</strong> 题/各{multiPerPt}分</>
                    )}
                    {fillQuestions.length > 0 && (
                      <>{singleQuestions.length > 0 || multiQuestions.length > 0 ? "，" : ""}填空 <strong className="text-teal-600">{fillQuestions.length}</strong> 题/各{fillPerPt}分</>
                    )}
                    ，总分 <strong className="text-slate-900">{totalMaxScore}</strong> 分）
                  </span>
                  {warningCount > 0 && (
                    <span className="text-amber-600 ml-2 font-medium">
                      （{warningCount} 道题需要检查）
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleAddQuestion}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4 text-slate-500" />
              <span>添加题目</span>
            </button>
            <button
              type="button"
              onClick={handleConfirmAndProceed}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition"
            >
              <span>确认试卷</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Answer Detection Status Bar */}
        <AnswerDetectionBar
          hasOfficialAnswers={hasOfficialAnswers}
          officialAnswerCount={officialCount}
          selectedMode={selectedMode}
          onSelectMode={(mode) => setSelectedMode(mode)}
        />

        {/* Question Cards List */}
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <QuestionEditCard
              key={q.id}
              question={q}
              index={idx}
              onUpdate={handleUpdateQuestion}
              onDelete={handleDeleteQuestion}
            />
          ))}
        </div>

        {/* Bottom Bar */}
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={handleConfirmAndProceed}
            className="flex items-center gap-2 px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-sm font-bold shadow-lg shadow-blue-500/20 transition transform hover:-translate-y-0.5"
          >
            <span>确认试卷并前往考试设置</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
