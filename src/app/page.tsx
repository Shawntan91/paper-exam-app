"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import {
  getRecentExams,
  RecentExamItem,
  saveDraftExam,
  saveActiveExam,
  deleteRecentExam,
  clearAllRecentExams,
  importBatchExamsToRecents,
} from "@/utils/storage";
import { Exam } from "@/types/exam";
import { getVipStatus, isExamFree, VipStatus } from "@/utils/license";
import ActivationModal from "@/components/common/ActivationModal";
import {
  FileUp,
  Clock,
  Sparkles,
  ChevronRight,
  BookOpen,
  Award,
  Calendar,
  History,
  CheckCircle2,
  FileCheck2,
  Layers,
  CheckSquare,
  Globe,
  PenTool,
  Trash2,
  Flame,
  GraduationCap,
  Download,
  Lock,
  Crown,
  KeyRound,
  Atom,
  FlaskConical,
  Shuffle,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [recents, setRecents] = useState<RecentExamItem[]>([]);
  const [loadingSample, setLoadingSample] = useState(false);
  const [loadingXutao, setLoadingXutao] = useState<number | null>(null);
  const [importingAll, setImportingAll] = useState(false);
  const [loadingEnglish, setLoadingEnglish] = useState<number | null>(null);
  const [importingAllEnglish, setImportingAllEnglish] = useState(false);
  const [loadingSuda858, setLoadingSuda858] = useState<string | null>(null);
  const [importingAllSuda858, setImportingAllSuda858] = useState(false);
  const [loadingEnglish2, setLoadingEnglish2] = useState<string | null>(null);
  const [importingAllEnglish2, setImportingAllEnglish2] = useState(false);
  const [english2Exams, setEnglish2Exams] = useState<any[]>([]);
  const [english2Tab, setEnglish2Tab] = useState<"all" | "cloze" | "reading" | "full">("all");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [vipStatus, setVipStatus] = useState<VipStatus>({ isVip: false });
  const [activationModalOpen, setActivationModalOpen] = useState(false);
  const [activationTargetTitle, setActivationTargetTitle] = useState<string | undefined>();

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const handleStartEnglish = async (year: number, target: "exam" | "review") => {
    const isFree = isExamFree("english", year);
    if (!isFree && !vipStatus.isVip) {
      setActivationTargetTitle(`考研英语（一）${year}年真题（全套45题）`);
      setActivationModalOpen(true);
      return;
    }

    setLoadingEnglish(year);
    try {
      const res = await fetch(`/api/english?year=${year}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取英语真题失败");

      saveDraftExam({
        id: data.id,
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.docx`,
        answerMode: "official",
      });

      if (target === "exam") {
        const examId = `kaoyan-english-${year}`;
        const durationMinutes = 60;
        const activeExam: Exam = {
          id: examId,
          title: data.title,
          questions: data.questions,
          duration: durationMinutes * 60,
          startTime: Date.now(),
          answers: {},
          markedQuestions: [],
          currentQuestion: 0,
          status: "in_progress",
          answerMode: "official",
          settings: {
            title: data.title,
            questionCount: data.questions.length,
            durationMinutes,
            allowPrev: true,
            allowMark: true,
            autoSubmit: true,
            shuffleQuestions: false,
            shuffleOptions: false,
            answerMode: "official",
          },
        };
        saveActiveExam(activeExam);
        router.push(`/exam/${examId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      console.error("Failed to load English exam", e);
      showToast(e.message || "加载英语真题失败");
    } finally {
      setLoadingEnglish(null);
    }
  };

  const handleImportAllEnglish = async () => {
    if (!vipStatus.isVip) {
      setActivationTargetTitle("考研英语历年真题全题库 (2012~2026 全15年·675题)");
      setActivationModalOpen(true);
      return;
    }

    setImportingAllEnglish(true);
    try {
      const res = await fetch(`/api/english?all=true`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取英语题库失败");

      importBatchExamsToRecents(data.exams);
      setRecents(getRecentExams());
      showToast("🎉 已成功将 2012~2026 考研英语真题全 15 年（675题·含新题型）导入至最近试卷库！");
    } catch (e: any) {
      console.error("Failed to import all English exams", e);
      showToast(e.message || "导入英语真题失败");
    } finally {
      setImportingAllEnglish(false);
    }
  };

  const handleStartEnglish2 = async (
    examItem: any,
    mode: "standard" | "ielts" | "review"
  ) => {
    const isFree = isExamFree("english2", examItem.id);
    if (!isFree && !vipStatus.isVip) {
      setActivationTargetTitle(examItem.title);
      setActivationModalOpen(true);
      return;
    }

    setLoadingEnglish2(examItem.id);
    try {
      const res = await fetch(`/api/english2-mutual?id=${examItem.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取英语二真题失败");

      saveDraftExam({
        id: data.id,
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.docx`,
        answerMode: "official",
      });

      if (mode === "review") {
        router.push("/review");
        return;
      }

      const examId = mode === "ielts" ? `ielts-${examItem.id}` : examItem.id;

      const durationMinutes =
        Math.round(data.duration / 60) ||
        (data.questions.length <= 20 ? 20 : 60);

      const activeExam: Exam = {
        id: examId,
        title: data.title,
        questions: data.questions,
        duration: durationMinutes * 60,
        startTime: Date.now(),
        answers: {},
        markedQuestions: [],
        currentQuestion: 0,
        status: "in_progress",
        answerMode: "official",
        settings: {
          title: data.title,
          questionCount: data.questions.length,
          durationMinutes,
          allowPrev: true,
          allowMark: true,
          autoSubmit: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          answerMode: "official",
        },
      };

      saveActiveExam(activeExam);
      router.push(`/exam/${examId}`);
    } catch (e: any) {
      console.error("Failed to start english2 exam", e);
      showToast(e.message || "开考失败，请重试");
    } finally {
      setLoadingEnglish2(null);
    }
  };

  const handleImportAllEnglish2 = async () => {
    if (!vipStatus.isVip) {
      setActivationTargetTitle("考研英语二历年精选真题题库 (全15套·260题)");
      setActivationModalOpen(true);
      return;
    }

    setImportingAllEnglish2(true);
    try {
      const res = await fetch("/api/english2-mutual?all=true");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取英语二题库失败");

      const batch = data.exams.map((exam: any) => ({
        id: exam.id,
        title: exam.title,
        questionCount: exam.questions.length,
        createdAt: Date.now(),
        status: "draft" as const,
        answerMode: "official" as const,
        questions: exam.questions,
      }));

      importBatchExamsToRecents(batch);
      setRecents(getRecentExams());
      showToast("🎉 已成功将 15 套考研英语二精选题库（260题）导入至最近试卷库！");
    } catch (e: any) {
      console.error("Failed to import all English2 exams", e);
      showToast(e.message || "导入失败");
    } finally {
      setImportingAllEnglish2(false);
    }
  };

  const handleStartXutao = async (setNum: number, target: "exam" | "review") => {
    const isFree = isExamFree("xutao", setNum);
    if (!isFree && !vipStatus.isVip) {
      setActivationTargetTitle(`2026 徐涛政治核心模拟卷 · 第${setNum}套（33题·50分）`);
      setActivationModalOpen(true);
      return;
    }

    setLoadingXutao(setNum);
    try {
      const res = await fetch(`/api/xutao?set=${setNum}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取试卷失败");

      saveDraftExam({
        id: data.id,
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.md`,
        answerMode: "official",
      });

      if (target === "exam") {
        const examId = `xutao-set-${setNum}`;
        const durationMinutes = 50;
        const activeExam: Exam = {
          id: examId,
          title: data.title,
          questions: data.questions,
          duration: durationMinutes * 60,
          startTime: Date.now(),
          answers: {},
          markedQuestions: [],
          currentQuestion: 0,
          status: "in_progress",
          answerMode: "official",
          settings: {
            title: data.title,
            questionCount: data.questions.length,
            durationMinutes,
            allowPrev: true,
            allowMark: true,
            autoSubmit: true,
            shuffleQuestions: false,
            shuffleOptions: false,
            answerMode: "official",
          },
        };
        saveActiveExam(activeExam);
        router.push(`/exam/${examId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      console.error("Failed to load Xu Tao exam", e);
      showToast(e.message || "加载试卷失败");
    } finally {
      setLoadingXutao(null);
    }
  };

  const handleImportAllXuTao = async () => {
    if (!vipStatus.isVip) {
      setActivationTargetTitle("2026 徐涛考研政治核心模拟卷 (全10套·330题)");
      setActivationModalOpen(true);
      return;
    }

    setImportingAll(true);
    try {
      const res = await fetch(`/api/xutao?all=true`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取题库失败");

      importBatchExamsToRecents(data.sets);
      setRecents(getRecentExams());
      showToast("🎉 已成功将 2026 徐涛政治全 10 套（330题）导入至最近试卷库！");
    } catch (e: any) {
      console.error("Failed to import all exams", e);
      showToast(e.message || "导入试卷失败");
    } finally {
      setImportingAll(false);
    }
  };

  const handleStartSuda858 = async (
    examId: string,
    title: string,
    identifier: number | string,
    target: "exam" | "review"
  ) => {
    const isFree = isExamFree("suda858", identifier);
    if (!isFree && !vipStatus.isVip) {
      setActivationTargetTitle(title);
      setActivationModalOpen(true);
      return;
    }

    setLoadingSuda858(examId);
    try {
      const res = await fetch(`/api/suda858?id=${examId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取试卷失败");

      saveDraftExam({
        id: data.id,
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.docx`,
        answerMode: "official",
      });

      if (target === "exam") {
        const newExamId = examId;
        const durationMinutes = Math.max(20, Math.ceil(data.questions.length * 1.5));
        const activeExam: Exam = {
          id: newExamId,
          title: data.title,
          questions: data.questions,
          duration: durationMinutes * 60,
          startTime: Date.now(),
          answers: {},
          markedQuestions: [],
          currentQuestion: 0,
          status: "in_progress",
          answerMode: "official",
          settings: {
            title: data.title,
            questionCount: data.questions.length,
            durationMinutes,
            allowPrev: true,
            allowMark: true,
            autoSubmit: true,
            shuffleQuestions: false,
            shuffleOptions: false,
            answerMode: "official",
          },
        };
        saveActiveExam(activeExam);
        router.push(`/exam/${newExamId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      console.error("Failed to load SuDa 858 exam", e);
      showToast(e.message || "加载苏大858试卷失败");
    } finally {
      setLoadingSuda858(null);
    }
  };

  const handleImportAllSuda858 = async () => {
    if (!vipStatus.isVip) {
      setActivationTargetTitle("苏州大学858材料学历年真题及预测模拟题库 (全12套·400题)");
      setActivationModalOpen(true);
      return;
    }

    setImportingAllSuda858(true);
    try {
      const res = await fetch(`/api/suda858?all=true`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取苏大858题库失败");

      importBatchExamsToRecents(data.exams);
      setRecents(getRecentExams());
      showToast("🎉 已成功将苏州大学858材料学真题与模拟题全12套（400题）导入至最近试卷库！");
    } catch (e: any) {
      console.error("Failed to import all SuDa 858 exams", e);
      showToast(e.message || "导入试卷失败");
    } finally {
      setImportingAllSuda858(false);
    }
  };

  const handleDeleteItem = (id: string, title: string) => {
    deleteRecentExam(id);
    setRecents(getRecentExams());
    showToast(`已删除试卷记录《${title}》`);
  };

  const handleClearAll = () => {
    if (window.confirm("确定要清空所有试卷和答题记录吗？此操作不可逆。")) {
      clearAllRecentExams();
      setRecents([]);
      showToast("已清空所有试卷记录");
    }
  };

  useEffect(() => {
    setRecents(getRecentExams());
    setVipStatus(getVipStatus());

    fetch("/api/english2-mutual?list=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.exams) setEnglish2Exams(data.exams);
      })
      .catch((err) => console.error("Failed to load english2 summary", err));

    const handleVipChange = (e: any) => {
      if (e?.detail) {
        setVipStatus(e.detail);
      } else {
        setVipStatus(getVipStatus());
      }
    };

    window.addEventListener("vip-status-changed" as any, handleVipChange);
    return () => {
      window.removeEventListener("vip-status-changed" as any, handleVipChange);
    };
  }, []);

  const handleLoadSample = async (type: "math" | "material" | "separate_answer" | "english" | "multi" | "cloze") => {
    setLoadingSample(true);
    try {
      const res = await fetch(`/api/sample?type=${type}`);
      const data = await res.json();
      saveDraftExam({
        title: data.title,
        questions: data.questions,
        originalFileName:
          type === "cloze"
            ? "考研英语完形填空20题.pdf"
            : type === "english"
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
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      <Header />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-16">
        {/* Central Hero */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>AI 大模型高精度识别 · 单选 + 多选题 · 考研完形填空 · 英语长文分屏</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight mb-4">
            📚 在线选择题考试系统
          </h2>
          <p className="text-base sm:text-lg text-slate-600 mb-8">
            上传试卷或<strong className="text-blue-600 font-semibold">试卷+答案多份文件</strong>，接入 <strong className="text-indigo-600 font-semibold">AI 智能深度识别</strong>，自动攻克排版断句与复杂题型
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/upload"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-base shadow-lg shadow-blue-500/25 transition-all transform hover:-translate-y-0.5"
            >
              <FileUp className="w-5 h-5" />
              <span>📄 上传试卷与答案开始</span>
            </Link>
          </div>

          <p className="text-xs text-slate-400 mt-4">
            支持 DeepSeek / OpenAI / 通义千问 AI 识别 · 支持单选/多选题 · 完形填空动态填词 · 真实时钟防刷新防休眠
          </p>
        </div>

        {/* Quick Sample Demos */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                免上传即刻体验系统完整题型与特性
              </span>
              {loadingSample && <span className="text-xs text-blue-600 animate-pulse">正在加载...</span>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {/* Kaoyan English Cloze Test Sample */}
              <button
                type="button"
                onClick={() => handleLoadSample("cloze")}
                disabled={loadingSample}
                className="flex flex-col p-3.5 text-left rounded-xl border border-amber-200 bg-amber-50/40 hover:border-amber-500 hover:shadow-sm transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0 group-hover:bg-amber-600 group-hover:text-white transition mb-2">
                  <PenTool className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-amber-800 transition flex items-center gap-1 mb-1">
                  <span>考研完形填空真题</span>
                  <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded text-[9px] font-mono">20题真题</span>
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  Section I 知识运用真题，文中空格动态填词，点击空格即刻跳转答题
                </div>
              </button>

              {/* Kaoyan English Reading Sample */}
              <button
                type="button"
                onClick={() => handleLoadSample("english")}
                disabled={loadingSample}
                className="flex flex-col p-3.5 text-left rounded-xl border border-red-200 bg-red-50/30 hover:border-red-500 hover:shadow-sm transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center flex-shrink-0 group-hover:bg-red-600 group-hover:text-white transition mb-2">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-red-700 transition flex items-center gap-1 mb-1">
                  <span>考研英语阅读真题</span>
                  <span className="px-1.5 py-0.2 bg-red-100 text-red-800 rounded text-[9px] font-mono">Text 1真题</span>
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  考研真题Text 1长文、分屏阅读、划线高亮、做笔记、权威解析
                </div>
              </button>

              {/* Multi-Choice Sample */}
              <button
                type="button"
                onClick={() => handleLoadSample("multi")}
                disabled={loadingSample}
                className="flex flex-col p-3.5 text-left rounded-xl border border-purple-200 bg-purple-50/30 hover:border-purple-500 hover:shadow-sm transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0 group-hover:bg-purple-600 group-hover:text-white transition mb-2">
                  <CheckSquare className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-purple-700 transition flex items-center gap-1 mb-1">
                  <span>多项选择题精练</span>
                  <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 rounded text-[9px]">多选题</span>
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  复选框多选答题，全对判分与多选错题分析
                </div>
              </button>

              {/* Multi-File Separate Answer Sample */}
              <button
                type="button"
                onClick={() => handleLoadSample("separate_answer")}
                disabled={loadingSample}
                className="flex flex-col p-3.5 text-left rounded-xl border border-emerald-200 bg-emerald-50/30 hover:border-emerald-500 hover:shadow-sm transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition mb-2">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700 transition flex items-center gap-1 mb-1">
                  <span>试卷 + 独立答案</span>
                  <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[9px]">多文件</span>
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  试卷与答案分离，自动解析并精准映射
                </div>
              </button>

              {/* Math LaTeX Sample */}
              <button
                type="button"
                onClick={() => handleLoadSample("math")}
                disabled={loadingSample}
                className="flex flex-col p-3.5 text-left rounded-xl border border-blue-200 bg-blue-50/30 hover:border-blue-500 hover:shadow-sm transition group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 group-hover:bg-blue-600 group-hover:text-white transition mb-2">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition flex items-center gap-1 mb-1">
                  <span>考研数学二（公式图表）</span>
                  <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded text-[9px]">公式图表</span>
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  LaTeX 极限积分矩阵公式与函数图像
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* 苏州大学 858 材料学历年真题与2027模拟题库专区 */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border-2 border-emerald-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-emerald-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Atom className="w-3.5 h-3.5" />
                    苏大 858 材料学官方专区
                  </span>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-md border border-emerald-200">
                    🧪 历年真题200题 + 2027预测模拟200题（全12套·400题已内置）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <FlaskConical className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                  <span>苏州大学858材料学历年真题与2027预测模拟题库</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  全面收录苏州大学858材料学（F）初试历年真题客观选择题（2010~2026年，共10年·200题），以及 2027 考研预测模拟题库（深度精析卷 100 题 + 四源综合卷 100 题）。每题均已精确录入参考答案与考点精析！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleImportAllSuda858}
                  disabled={importingAllSuda858}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                  title="将全部12套苏大858试卷一次性存入本地最近试卷列表"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAllSuda858 ? "正在导入全12套..." : "一键存入我的题库 (全12套·400题)"}</span>
                </button>
              </div>
            </div>

            {/* Part 1: Real Exams Grid (10 Years) */}
            <div className="mb-6">
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  <span>历年真题选择题专项（2010~2026年 · 全10套 · 200题）</span>
                </span>
                <span className="text-[11px] text-slate-400 font-normal">2010/2018年免费试做</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {[
                  { year: 2010, count: 5, points: 10 },
                  { year: 2018, count: 10, points: 20 },
                  { year: 2019, count: 10, points: 20 },
                  { year: 2020, count: 20, points: 40 },
                  { year: 2021, count: 20, points: 40 },
                  { year: 2022, count: 25, points: 50 },
                  { year: 2023, count: 25, points: 50 },
                  { year: 2024, count: 30, points: 60 },
                  { year: 2025, count: 25, points: 50 },
                  { year: 2026, count: 30, points: 60 },
                ].map((item) => {
                  const examId = `suda858-real-${item.year}`;
                  const isLoading = loadingSuda858 === examId;
                  const isFree = isExamFree("suda858", item.year);
                  const isUnlocked = isFree || vipStatus.isVip;

                  return (
                    <div
                      key={item.year}
                      className={`bg-white rounded-2xl border ${
                        isUnlocked ? "border-emerald-100 hover:border-emerald-400" : "border-amber-200 hover:border-amber-400"
                      } hover:shadow-md transition-all p-3 flex flex-col justify-between group relative`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/50">
                            {item.year} 年
                          </span>
                          {isUnlocked ? (
                            isFree ? (
                              <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded font-bold border border-emerald-200/60">
                                免费
                              </span>
                            ) : (
                              <span className="text-[9px] text-amber-700 bg-amber-50 px-1 py-0.2 rounded font-bold border border-amber-200/60 flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5 text-amber-500" />
                                VIP
                              </span>
                            )
                          ) : (
                            <span className="text-[9px] text-amber-700 bg-amber-100/90 px-1 py-0.2 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                              <Lock className="w-2.5 h-2.5" />
                              VIP
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-bold text-slate-800 line-clamp-1 mb-1 group-hover:text-emerald-700 transition">
                          858真题选择题
                        </div>

                        <div className="text-[10px] text-slate-400 mb-2.5 flex items-center gap-1 flex-wrap">
                          <span>{item.count}题</span>
                          <span>·</span>
                          <span>{item.points}分</span>
                          <span>·</span>
                          <span className="text-emerald-600 font-semibold">含解析</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            handleStartSuda858(
                              examId,
                              `苏州大学858材料学${item.year}年考研真题选择题`,
                              item.year,
                              "exam"
                            )
                          }
                          disabled={isLoading}
                          className={`w-full py-1.5 px-1.5 ${
                            isUnlocked
                              ? "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white"
                              : "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white"
                          } rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50`}
                          title={isUnlocked ? "立即开考" : "VIP 专享，点击解锁"}
                        >
                          {isLoading ? (
                            <span className="text-[10px] animate-pulse">加载中...</span>
                          ) : isUnlocked ? (
                            <>
                              <span>开考</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>解锁</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleStartSuda858(
                              examId,
                              `苏州大学858材料学${item.year}年考研真题选择题`,
                              item.year,
                              "review"
                            )
                          }
                          disabled={isLoading}
                          className="w-full py-1.5 px-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                          title="查看题目与详细解析"
                        >
                          审题
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Part 2: 2027 Mock Prediction Exams (2 Sets, 200 Questions) */}
            <div className="pt-4 border-t border-emerald-100">
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-500 inline-block" />
                  <span>2027 考研预测模拟题库专项（全2套 · 200题）</span>
                </span>
                <span className="text-[11px] text-teal-600 font-semibold">四源综合 · 命题陷阱透视</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Mock 1: Depth Analysis */}
                {(() => {
                  const examId = "suda858-mock-depth";
                  const isLoading = loadingSuda858 === examId;
                  const isUnlocked = vipStatus.isVip;

                  return (
                    <div className="bg-white rounded-2xl border border-emerald-200 p-4 flex flex-col justify-between hover:shadow-md transition group">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            <span>🔥 预测模拟卷一</span>
                          </span>
                          {isUnlocked ? (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200 flex items-center gap-0.5">
                              <Crown className="w-2.5 h-2.5 text-amber-500" />
                              已解锁
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                              <Lock className="w-2.5 h-2.5" />
                              VIP 专享
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition mb-1">
                          858材料学100道预测选择题（深度解析版）
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed mb-3">
                          严格基于高频考点与苏大材料学命题趋势命制，全100题附带官方级精细解析与命题陷阱深度点拨！
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共100题 · 满分200分</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleStartSuda858(
                                examId,
                                "苏州大学858材料学100道预测选择题（深度解析版）",
                                "depth",
                                "exam"
                              )
                            }
                            disabled={isLoading}
                            className={`px-4 py-1.5 ${
                              isUnlocked
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-amber-500 hover:bg-amber-600 text-white"
                            } rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer`}
                          >
                            {isLoading ? "加载中..." : isUnlocked ? "开始模考" : "解锁开考"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleStartSuda858(
                                examId,
                                "苏州大学858材料学100道预测选择题（深度解析版）",
                                "depth",
                                "review"
                              )
                            }
                            disabled={isLoading}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                          >
                            全卷审题
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Mock 2: 2027 Four Sources */}
                {(() => {
                  const examId = "suda858-mock-2027";
                  const isLoading = loadingSuda858 === examId;
                  const isUnlocked = vipStatus.isVip;

                  return (
                    <div className="bg-white rounded-2xl border border-teal-200 p-4 flex flex-col justify-between hover:shadow-md transition group">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                            <span>✨ 预测模拟卷二</span>
                          </span>
                          {isUnlocked ? (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200 flex items-center gap-0.5">
                              <Crown className="w-2.5 h-2.5 text-amber-500" />
                              已解锁
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                              <Lock className="w-2.5 h-2.5" />
                              VIP 专享
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 group-hover:text-teal-700 transition mb-1">
                          858材料学100道预测选择题（2027版·四源综合）
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed mb-3">
                          整合四大复习核心考点源，全面覆盖晶体缺陷、相图相变、材料电磁光性能等考点，实战全真演练！
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共100题 · 满分200分</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleStartSuda858(
                                examId,
                                "苏州大学858材料学100道预测选择题（2027版·四源综合）",
                                "2027",
                                "exam"
                              )
                            }
                            disabled={isLoading}
                            className={`px-4 py-1.5 ${
                              isUnlocked
                                ? "bg-teal-600 hover:bg-teal-700 text-white"
                                : "bg-amber-500 hover:bg-amber-600 text-white"
                            } rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer`}
                          >
                            {isLoading ? "加载中..." : isUnlocked ? "开始模考" : "解锁开考"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleStartSuda858(
                                examId,
                                "苏州大学858材料学100道预测选择题（2027版·四源综合）",
                                "2027",
                                "review"
                              )
                            }
                            disabled={isLoading}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                          >
                            全卷审题
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* 2026 Xu Tao Politics Mock Exams Section */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-red-50 via-white to-amber-50/40 border-2 border-red-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-red-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Flame className="w-3.5 h-3.5" />
                    2026 考研政治重磅
                  </span>
                  <span className="text-xs font-bold text-red-700 bg-red-100/80 px-2.5 py-0.5 rounded-md border border-red-200">
                    🔥 徐涛核心模拟卷 · 全10套已内置（共330题）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-red-600 flex-shrink-0" />
                  <span>2026 徐涛政治核心模拟卷（1~10套完整题库）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  严格遵循考研大纲真题标准：每套含 <strong className="text-slate-800 font-semibold">16道单选题（各1分）+ 17道多选题（各2分）</strong>，满分 50 分，已精确录入官方参考答案与多选评分规则！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleImportAllXuTao}
                  disabled={importingAll}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                  title="将全部10套试卷一次性存入本地最近试卷列表"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAll ? "正在导入全10套..." : "一键存入我的题库 (全10套)"}</span>
                </button>
              </div>
            </div>

            {/* 10 Sets Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {Array.from({ length: 10 }).map((_, idx) => {
                const setNum = idx + 1;
                const isLoading = loadingXutao === setNum;
                const isFree = isExamFree("xutao", setNum);
                const isUnlocked = isFree || vipStatus.isVip;

                return (
                  <div
                    key={setNum}
                    className={`bg-white rounded-2xl border ${
                      isUnlocked ? "border-red-100 hover:border-red-400" : "border-amber-200 hover:border-amber-400"
                    } hover:shadow-md transition-all p-3.5 flex flex-col justify-between group relative`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-md border border-red-200/50">
                          第 {setNum < 10 ? `0${setNum}` : setNum} 套
                        </span>
                        {isUnlocked ? (
                          isFree ? (
                            <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded font-bold border border-emerald-200/60">
                              免费体验
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200/60 flex items-center gap-0.5">
                              <Crown className="w-2.5 h-2.5 text-amber-500" />
                              已解锁
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                            <Lock className="w-2.5 h-2.5" />
                            VIP 专享
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-bold text-slate-800 line-clamp-1 mb-1 group-hover:text-red-700 transition">
                        徐涛模拟卷 · 第{setNum}套
                      </div>

                      <div className="text-[10px] text-slate-400 mb-3 flex items-center gap-1 flex-wrap">
                        <span>单选16</span>
                        <span>·</span>
                        <span>多选17</span>
                        <span>·</span>
                        <span className="text-emerald-600 font-semibold">含答案</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 mt-1">
                      <button
                        type="button"
                        onClick={() => handleStartXutao(setNum, "exam")}
                        disabled={isLoading}
                        className={`w-full py-1.5 px-1.5 ${
                          isUnlocked
                            ? "bg-red-600 hover:bg-red-700 active:bg-red-800 text-white"
                            : "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white"
                        } rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50`}
                        title={isUnlocked ? "立即开始模拟考试" : "VIP 专享试卷，点击激活卡密"}
                      >
                        {isLoading ? (
                          <span className="text-[10px] animate-pulse">加载中...</span>
                        ) : isUnlocked ? (
                          <>
                            <span>开考</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>解锁</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartXutao(setNum, "review")}
                        disabled={isLoading}
                        className="w-full py-1.5 px-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                        title="查看/审核全部33道题目及答案"
                      >
                        审题
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2020-2026 English Real Exams Section */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40 border-2 border-indigo-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-indigo-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Globe className="w-3.5 h-3.5" />
                    考研英语（一）官方真题
                  </span>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-100/80 px-2.5 py-0.5 rounded-md border border-indigo-200">
                    🇬🇧 2012~2026 完整收录（全15年 · 675题已内置 · 含新题型）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-indigo-600 flex-shrink-0" />
                  <span>考研英语（一）历年真题客观选择题专项（2012-2026 · 含Part B新题型）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  标准考研英语规格：每套含 <strong className="text-slate-800 font-semibold">完形填空20题（各0.5分）+ 传统四篇阅读20题（各2分）+ Part B新题型5题（各2分）</strong>，客观题满分 60 分，支持空格动态填词、阅读分屏对照与段落匹配排序！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0 flex-wrap sm:flex-nowrap">
                <Link
                  href="/vocab"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow"
                  title="配套真题 1000 核心高频词与熟词僻义卡片背诵"
                >
                  <Sparkles className="w-4 h-4 text-yellow-200" />
                  <span>真题1000核心词库 (背单词)</span>
                </Link>
                <button
                  type="button"
                  onClick={handleImportAllEnglish}
                  disabled={importingAllEnglish}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                  title="将全部15年英语真题一次性存入本地最近试卷列表"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAllEnglish ? "正在导入全15年..." : "一键存入我的题库 (全15年·675题)"}</span>
                </button>
              </div>
            </div>

            {/* 15 Years Grid (2012~2026) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {[2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((year) => {
                const isLoading = loadingEnglish === year;
                const isFree = isExamFree("english", year);
                const isUnlocked = isFree || vipStatus.isVip;

                return (
                  <div
                    key={year}
                    className={`bg-white rounded-2xl border ${
                      isUnlocked ? "border-indigo-100 hover:border-indigo-400" : "border-amber-200 hover:border-amber-400"
                    } hover:shadow-md transition-all p-3 flex flex-col justify-between group relative`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200/50">
                          {year} 年
                        </span>
                        {isUnlocked ? (
                          isFree ? (
                            <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded font-bold border border-emerald-200/60">
                              免费
                            </span>
                          ) : (
                            <span className="text-[9px] text-amber-700 bg-amber-50 px-1 py-0.2 rounded font-bold border border-amber-200/60 flex items-center gap-0.5">
                              <Crown className="w-2.5 h-2.5 text-amber-500" />
                              VIP
                            </span>
                          )
                        ) : (
                          <span className="text-[9px] text-amber-700 bg-amber-100/90 px-1 py-0.2 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                            <Lock className="w-2.5 h-2.5" />
                            VIP
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-bold text-slate-800 line-clamp-1 mb-1 group-hover:text-indigo-700 transition">
                        英语一真题
                      </div>

                      <div className="text-[10px] text-slate-400 mb-2.5 flex items-center gap-1 flex-wrap">
                        <span>完形20</span>
                        <span>·</span>
                        <span>阅读20</span>
                        <span>·</span>
                        <span className="text-indigo-600 font-semibold">新题型5</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1 pt-2 border-t border-slate-100 mt-1">
                      <button
                        type="button"
                        onClick={() => handleStartEnglish(year, "exam")}
                        disabled={isLoading}
                        className={`w-full py-1.5 px-1 ${
                          isUnlocked
                            ? "bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white"
                            : "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white"
                        } rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50`}
                        title={isUnlocked ? "立即开始模拟考试" : "VIP 专享试卷，点击激活卡密"}
                      >
                        {isLoading ? (
                          <span className="text-[10px] animate-pulse">...</span>
                        ) : isUnlocked ? (
                          <>
                            <span>开考</span>
                            <ChevronRight className="w-3 h-3" />
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>解锁</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEnglish(year, "review")}
                        disabled={isLoading}
                        className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                        title="查看/审核全部45道题目及文章"
                      >
                        审题
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 考研英语二历年精选真题题库（英语一专属备考 · 互做难度贴近原则 · 全15套260题） */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-blue-50/80 via-white to-purple-50/40 border-2 border-blue-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-blue-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Shuffle className="w-3.5 h-3.5" />
                    考研英语二精选互刷题库
                  </span>
                  <span className="text-xs font-bold text-blue-700 bg-blue-100/80 px-2.5 py-0.5 rounded-md border border-blue-200">
                    📖 完型 7 年 140 题 + 传统阅读 6 年 24 篇 120 题（全 260 题已内置）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-blue-600 flex-shrink-0" />
                  <span>考研英语二历年精选真题题库（英语一专属互刷强化）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  严格根据英语一做英语二的“互做难度贴近原则”：精选 <strong className="text-slate-800 font-semibold">2010~2021年完型填空（140题）</strong> 与 <strong className="text-slate-800 font-semibold">2011~2020年传统阅读Part A（24篇·120题）</strong>，客观题总计 260 题。支持标准模拟开考、雅思机考双栏分屏、划线做笔记与自动判分！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <Link
                  href="/practice/english-mutual"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs sm:text-sm font-bold transition shadow-xs cursor-pointer"
                  title="进入英语二互刷刷题中心"
                >
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>进入互刷题库中心</span>
                </Link>

                <button
                  type="button"
                  onClick={handleImportAllEnglish2}
                  disabled={importingAllEnglish2}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                  title="将全部15套英语二精选试卷一次性存入本地最近试卷列表"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAllEnglish2 ? "正在导入全15套..." : "一键存入我的题库 (全15套·260题)"}</span>
                </button>
              </div>
            </div>

            {/* Sub-tabs for filtering */}
            <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setEnglish2Tab("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  english2Tab === "all"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                全部试卷 (15套)
              </button>
              <button
                type="button"
                onClick={() => setEnglish2Tab("cloze")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  english2Tab === "cloze"
                    ? "bg-amber-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                完型填空专项 (7套·140题)
              </button>
              <button
                type="button"
                onClick={() => setEnglish2Tab("reading")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  english2Tab === "reading"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                传统四篇阅读 (6套·120题)
              </button>
              <button
                type="button"
                onClick={() => setEnglish2Tab("full")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  english2Tab === "full"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                综合特训卷 (2套·80题)
              </button>
            </div>

            {/* Exams Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {(english2Exams.length > 0 ? english2Exams : [
                { id: "english2-cloze-2010", year: 2010, title: "2010年 英语二完型真题", subtitle: "H1N1流感疫情应对", moduleType: "cloze", questionCount: 20, totalPoints: 10 },
                { id: "english2-cloze-2011", year: 2011, title: "2011年 英语二完型真题", subtitle: "互联网匿名性与网络安全", moduleType: "cloze", questionCount: 20, totalPoints: 10 },
                { id: "english2-reading-2011", year: 2011, title: "2011年 英语二传统阅读4篇", subtitle: "外部董事 · 报业转型 · 极简建筑 · 欧债危机", moduleType: "reading", questionCount: 20, totalPoints: 40 },
                { id: "english2-full-2011", year: 2011, title: "2011年 英语二综合特训卷", subtitle: "完型20题 + 传统阅读20题", moduleType: "full", questionCount: 40, totalPoints: 50 },
                { id: "english2-cloze-2012", year: 2012, title: "2012年 英语二完型真题", subtitle: "G.I. Joe 与二战军人形象", moduleType: "cloze", questionCount: 20, totalPoints: 10 },
                { id: "english2-reading-2012", year: 2012, title: "2012年 英语二传统阅读4篇", subtitle: "家庭作业政策 · 粉色营销 · 基因专利 · 经济衰退", moduleType: "reading", questionCount: 20, totalPoints: 40 },
              ])
                .filter((item) => english2Tab === "all" || item.moduleType === english2Tab)
                .map((item) => {
                  const isLoading = loadingEnglish2 === item.id;
                  const isFree = isExamFree("english2", item.id);
                  const isUnlocked = isFree || vipStatus.isVip;

                  const isCloze = item.moduleType === "cloze";
                  const isReading = item.moduleType === "reading";
                  const badgeColor = isCloze
                    ? "bg-amber-100 text-amber-800 border-amber-200"
                    : isReading
                    ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                    : "bg-purple-100 text-purple-800 border-purple-200";

                  return (
                    <div
                      key={item.id}
                      className="bg-white/90 rounded-2xl p-4 border border-blue-100 hover:border-blue-300 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                            {isCloze ? "完型 · 10分" : isReading ? "阅读 · 40分" : "综合 · 50分"}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {item.year} 年
                          </span>
                          {isUnlocked ? (
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              {isFree ? "免费" : "已解锁"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                              <Lock className="w-2.5 h-2.5" />
                              <span>需卡密</span>
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-1 mb-1">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 leading-normal line-clamp-2 mb-3">
                          {item.subtitle}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleStartEnglish2(item, "standard")}
                          disabled={isLoading}
                          className={`py-1.5 px-1 rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50 ${
                            isUnlocked
                              ? "bg-blue-600 hover:bg-blue-700 text-white"
                              : "bg-amber-500 hover:bg-amber-600 text-white"
                          }`}
                        >
                          {isLoading ? "..." : isUnlocked ? "模考" : "解锁"}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEnglish2(item, "ielts")}
                          disabled={isLoading}
                          className="py-1.5 px-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold text-center transition cursor-pointer"
                          title="以雅思全真双栏分屏界面模考"
                        >
                          雅思机考
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEnglish2(item, "review")}
                          disabled={isLoading}
                          className="py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                        >
                          审题
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* 2027 考研数学（二）客观题特训 10 套卷专区 */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/40 border-2 border-blue-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-blue-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Sparkles className="w-3.5 h-3.5" />
                    2027 考研数学（二）客观题专项
                  </span>
                  <span className="text-xs font-bold text-blue-800 bg-blue-100/80 px-2.5 py-0.5 rounded-md border border-blue-200">
                    📐 10套全真模拟卷（共160题 · 单选100题 + 填空60题已内置）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-blue-600 flex-shrink-0" />
                  <span>2027 考研数学客观题专项强化 10 套卷（含填空人工自判与AI私教）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  每套严格对标真题：含 <strong className="text-slate-800 font-semibold">10道选择题（各5分）+ 6道填空题（各5分）</strong>，满分 80 分。填空题支持考生人工比对自判，连对3次掌握机制，并全面接入 AI 启发式私教答疑！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <Link
                  href="/practice/math"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>进入数学题库与刷题中心</span>
                </Link>
              </div>
            </div>

            {/* Quick 10 Sets Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {Array.from({ length: 10 }).map((_, idx) => {
                const setNum = idx + 1;
                return (
                  <Link
                    key={setNum}
                    href="/practice/math"
                    className="bg-white rounded-2xl border border-blue-100 hover:border-blue-400 hover:shadow-md transition-all p-3 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/50">
                          SET - {setNum.toString().padStart(2, "0")}
                        </span>
                        <span className="text-[10px] text-slate-400">16题·80分</span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 line-clamp-1 group-hover:text-blue-700 transition">
                        特训客观题第 {setNum} 套
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        单选10 + 填空6
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* GMAT 逻辑 × 阅读 · 考研英语一双轨集训 23 天精编题库专区 */}
        <div className="max-w-4xl mx-auto mb-14">
          <div className="bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border-2 border-emerald-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-emerald-100">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Globe className="w-3.5 h-3.5" />
                    GMAT 考研英语一双轨集训
                  </span>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-md border border-emerald-200">
                    📖 23天全周期精编题库（共194题 · 逻辑115题 + 阅读23篇已内置）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <Award className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                  <span>GMAT 逻辑 × 阅读 · 考研英语一双轨集训（23 份独立训练单元）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  独立于常规英语真题管理：严格划分为 <strong className="text-slate-800 font-semibold">23份独立单元</strong>，完整保留逻辑题型（削弱、加强、假设、解释、评价）与阅读精读篇章，支持文章-题目联动展示与错题强化机制！
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <Link
                  href="/practice/english"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>进入英语 23 天集训中心</span>
                </Link>
              </div>
            </div>

            {/* Quick 23 Days Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {Array.from({ length: 23 }).map((_, idx) => {
                const dayNum = idx + 1;
                return (
                  <Link
                    key={dayNum}
                    href={`/practice/english/${dayNum}`}
                    className="bg-white rounded-2xl border border-emerald-100 hover:border-emerald-400 hover:shadow-md transition-all p-2.5 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200/50">
                          Day {dayNum.toString().padStart(2, "0")}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-800 line-clamp-1 group-hover:text-emerald-700 transition">
                        第 {dayNum} 份训练
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recent Exams Section */}
        <div className="max-w-4xl mx-auto">
          {/* Toast notification */}
          {toastMsg && (
            <div className="mb-4 p-3 bg-slate-900 text-white text-xs font-semibold rounded-xl flex items-center justify-between shadow-lg animate-in fade-in slide-in-from-top-2 duration-150">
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

          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <span>最近试卷与答题记录</span>
            </h3>
            {recents.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs text-slate-400 hover:text-red-600 flex items-center gap-1.5 transition px-2.5 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
                title="清空所有试卷和答题记录"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空所有记录</span>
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
                      {item.title}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span>{item.questionCount} 道题目</span>
                      <span>·</span>
                      <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                      {item.score !== undefined && (
                        <>
                          <span>·</span>
                          <span className="text-blue-600 font-bold">得分: {item.score}分</span>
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
                        <span>成绩与错题</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <Link
                        href={`/exam/${item.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                      >
                        <span>继续考试</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id, item.title)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      title="删除此试卷记录"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">
              <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">暂无历史答题记录，上传试卷或点击上方试卷即可开始！</p>
            </div>
          )}
        </div>
      </main>

      <footer className="py-6 border-t border-slate-200 bg-white text-center text-xs text-slate-400">
        在线选择题考试系统 · 单选/多选 · 英语阅读篇章 · LaTeX 渲染 · 真实时钟防刷新防休眠
      </footer>

      {/* Activation Modal */}
      <ActivationModal
        isOpen={activationModalOpen}
        onClose={() => setActivationModalOpen(false)}
        targetTitle={activationTargetTitle}
      />
    </div>
  );
}
