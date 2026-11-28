"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import FileUploader from "@/components/upload/FileUploader";
import { setUploadedFiles } from "@/utils/fileCache";
import {
  saveDraftExam,
  loadDraftExam,
  deleteDraftExam,
  getRecentExams,
  deleteRecentExam,
  clearAllRecentExams,
  RecentExamItem,
} from "@/utils/storage";
import {
  Trash2,
  History,
  CheckCircle2,
  ArrowRight,
  FileText,
  AlertCircle,
  FileCheck2,
  ChevronRight,
  Sparkles,
  Flame,
  Globe,
} from "lucide-react";
import Link from "next/link";

export default function UploadPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [recents, setRecents] = useState<RecentExamItem[]>([]);
  const [draft, setDraft] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [english1Summary, setEnglish1Summary] = useState({
    sets: 17,
    questions: 765,
    minYear: 2010,
    maxYear: 2026,
  });
  const [xutaoSummary, setXutaoSummary] = useState({
    sets: 10,
    questions: 330,
  });
  const [pendingDraftReplace, setPendingDraftReplace] = useState<{
    paperFile: File;
    answerFile: File | null;
    existingTitle: string;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  useEffect(() => {
    const recentList = getRecentExams();
    setRecents(recentList);
    const loadedDraft = loadDraftExam();
    // If draft was already confirmed into recents/active exam, hide it from unconfirmed draft banner
    const isAlreadyConfirmed = Boolean(
      loadedDraft &&
        recentList.some(
          (r) =>
            (loadedDraft.id && r.id === loadedDraft.id) ||
            (r.title === loadedDraft.title &&
              r.questionCount === (loadedDraft.questions?.length || 0))
        )
    );
    if (isAlreadyConfirmed) {
      deleteDraftExam();
      setDraft(null);
    } else {
      setDraft(loadedDraft);
    }
    fetch("/api/catalog-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.english1) setEnglish1Summary(data.english1);
        if (data?.politics) {
          setXutaoSummary({
            sets: data.politics.xutaoSets || 10,
            questions: data.politics.xutaoQuestions || 330,
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pendingDraftReplace) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPendingDraftReplace(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingDraftReplace]);

  const proceedToParsing = (paperFile: File, answerFile: File | null) => {
    setIsLoading(true);
    setUploadedFiles(paperFile, answerFile);
    router.push("/parsing");
  };

  const handleStartParsing = (paperFile: File, answerFile: File | null) => {
    const existingDraft = loadDraftExam();
    if (existingDraft && !draft?.isConfirmed) {
      setPendingDraftReplace({
        paperFile,
        answerFile,
        existingTitle: existingDraft.title || "未命名草稿",
      });
      return;
    }
    proceedToParsing(paperFile, answerFile);
  };

  const handleLoadSample = async (type: "math" | "material" | "separate_answer" | "english" | "multi") => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/sample?type=${type}`);
      const data = await res.json();
      saveDraftExam({
        title: data.title,
        questions: data.questions,
        originalFileName:
          type === "english"
            ? "英语阅读理解试卷.pdf"
            : type === "multi"
            ? "多选题专项精练.docx"
            : type === "separate_answer"
            ? "材料科学试卷.pdf + 独立答案.docx"
            : "考研试卷.pdf",
        answerMode: data.hasOfficialAnswers ? "official" : "ai",
      });
      router.push("/review");
    } catch (e) {
      console.error("Failed to load sample", e);
      setIsLoading(false);
    }
  };

  const handleDeleteItem = (id: string, title: string) => {
    deleteRecentExam(id);
    setRecents(getRecentExams());
    showToast(`已删除试卷上传记录《${title}》`);
  };

  const handleClearAll = () => {
    if (window.confirm("确定要清空所有试卷和答题记录吗？此操作不可逆。")) {
      clearAllRecentExams();
      setRecents([]);
      showToast("已清空所有试卷记录");
    }
  };

  const handleDeleteDraft = () => {
    deleteDraftExam();
    setDraft(null);
    showToast("已删除当前未完成的试卷草稿");
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      <Header title="上传试卷与答案" subtitle="支持单选/多选题识别、英语阅读理解文章自动关联" />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 pb-24 space-y-8">
        {/* Toast notification */}
        {toastMsg && (
          <div className="p-3 bg-slate-900 text-white text-xs font-semibold rounded-xl flex items-center justify-between shadow-lg animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{toastMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="text-slate-400 hover:text-white text-xs"
            >
              ✕
            </button>
          </div>
        )}

        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-slate-900 mb-2">上传试卷与答案文件</h2>
          <p className="text-sm text-slate-500 max-w-xl mx-auto">
            支持单选与多选题混合试卷、英语阅读理解篇章型试卷，支持试卷与答案独立上传并自动绑定。
          </p>
        </div>

        {/* Built-in Exam Quick Recommendations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* English Real Exams */}
          <div className="bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-transparent border border-indigo-200 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-100 text-indigo-600 rounded-xl flex-shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 flex-wrap">
                  <span>
                    🇬🇧 {english1Summary.minYear}~{english1Summary.maxYear} 考研英语（一）真题
                  </span>
                  <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-700 text-[10px] rounded font-medium">
                    全{english1Summary.sets}年·{english1Summary.questions}题（含新题型）
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  含完形填空（20题）+ 4篇阅读理解（20题）+ Part B新题型（5题），客观题满分60分，官方标准答案。
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <Link
                href="/#english-exams"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition shadow-xs"
              >
                <span>立即做题</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Xu Tao Mock Exams */}
          <div className="bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent border border-red-200 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-red-100 text-red-600 rounded-xl flex-shrink-0">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-red-800 flex items-center gap-1.5 flex-wrap">
                  <span>🔥 2026 考研政治徐涛模拟卷</span>
                  <span className="px-1.5 py-0.2 bg-red-100 text-red-700 text-[10px] rounded font-medium">
                    全{xutaoSummary.sets}套·{xutaoSummary.questions}题
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  单选16题(1分) + 多选17题(2分)，含官方答案，可在首页直接开考或导入题库。
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <Link
                href="/#xutao-exams"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition shadow-xs"
              >
                <span>去做政治卷</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Unfinished draft notice card if exists */}
        {draft && draft.questions && draft.questions.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-xl text-amber-700">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-amber-900 flex items-center gap-2">
                  <span>发现最近上传未完成草稿</span>
                  <span className="px-1.5 py-0.5 bg-amber-200/80 text-amber-800 text-[10px] rounded font-mono">
                    {draft.questions.length} 道题
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-800 truncate max-w-md mt-0.5">
                  {draft.title || draft.originalFileName || "试卷草稿"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleDeleteDraft}
                className="px-3 py-1.5 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition flex items-center gap-1 cursor-pointer"
                title="删除此草稿"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除草稿</span>
              </button>
              <Link
                href="/review"
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
              >
                <span>继续审核试卷</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Main File Uploader */}
        <FileUploader
          onStartParsing={handleStartParsing}
          onLoadSample={handleLoadSample}
          isLoading={isLoading}
        />

        {/* Upload Records Section */}
        <div className="pt-6 border-t border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <span>已导入试卷与历史作答记录</span>
            </h3>
            {recents.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs text-slate-400 hover:text-red-600 flex items-center gap-1.5 transition px-2.5 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
                title="清空所有上传记录"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空上传记录</span>
              </button>
            )}
          </div>

          {recents.length > 0 ? (
            <div className="space-y-3">
              {recents.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4 hover:border-slate-300 transition shadow-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-slate-900 truncate mb-1">
                      {item.title?.trim() || "未命名试卷"}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span>{item.questionCount} 道题目</span>
                      <span>·</span>
                      <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                      {item.score !== undefined ? (
                        <>
                          <span>·</span>
                          <span className="text-emerald-600 font-bold">已考: {item.score}分</span>
                        </>
                      ) : item.status === "in_progress" ? (
                        <>
                          <span>·</span>
                          <span className="text-blue-600 font-medium">答题中</span>
                        </>
                      ) : (
                        <>
                          <span>·</span>
                          <span className="text-slate-400">题库待开考</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.status === "submitted" ? (
                      <Link
                        href={`/result/${item.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                      >
                        <span>成绩明细</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <Link
                        href={`/exam/${item.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                      >
                        <span>进入考试</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id, item.title)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      title="删除此上传记录"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400 text-xs">
              暂无已保存的试卷上传记录，拖拽试卷文件至上方区域即可开始解析！
            </div>
          )}
        </div>
      </main>

      {pendingDraftReplace && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDraftReplace(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">替换未确认草稿？</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              当前已有未确认的试卷草稿《<strong className="text-slate-800">{pendingDraftReplace.existingTitle}</strong>》，继续解析新文件将覆盖该草稿。
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDraftReplace(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = pendingDraftReplace;
                  setPendingDraftReplace(null);
                  proceedToParsing(next.paperFile, next.answerFile);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition cursor-pointer"
              >
                继续解析并替换
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

