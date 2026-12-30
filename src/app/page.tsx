"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import {
  getRecentExams,
  getExamStatusSummary,
  ExamStatusSummary,
  RecentExamItem,
  saveDraftExam,
  saveActiveExam,
  loadExam,
  deleteRecentExam,
  clearAllRecentExams,
  importBatchExamsToRecents,
} from "@/utils/storage";
import { Exam } from "@/types/exam";
import { getVipStatus, isExamFree, VipStatus } from "@/utils/license";
import { getBuiltinExamApiUrl } from "@/utils/examSubject";
import { isPoliticsExamIdOrTitle } from "@/utils/answerUtils";
import ActivationModal from "@/components/common/ActivationModal";
import DataBackupModal from "@/components/common/DataBackupModal";
import StudyDashboardBanner from "@/components/home/StudyDashboardBanner";
import MathText from "@/utils/katexRenderer";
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
  Play,
  RotateCcw,
  Compass,
  ArrowRight,
  Check,
  Database,
} from "lucide-react";

export type HomeSubjectTab = "english" | "math" | "politics" | "suda858" | "recents";
export type EnglishSubTab = "english1" | "english2" | "ielts" | "gmat" | "vocab";

export default function HomePage() {
  const router = useRouter();
  const [recents, setRecents] = useState<RecentExamItem[]>([]);
  const [currentTab, setCurrentTab] = useState<HomeSubjectTab>("english");
  const [englishSubTab, setEnglishSubTab] = useState<EnglishSubTab>("english1");
  const [recentsFilterSubject, setRecentsFilterSubject] = useState<string>("all");
  const [recentsFilterStatus, setRecentsFilterStatus] = useState<string>("all");

  const [loadingSample, setLoadingSample] = useState(false);
  const [loadingXutao, setLoadingXutao] = useState<number | null>(null);
  const [loadingXiaoba, setLoadingXiaoba] = useState<number | null>(null);
  const [loadingXiaosi, setLoadingXiaosi] = useState<number | null>(null);
  const [loadingPoliticsPredict, setLoadingPoliticsPredict] = useState<number | null>(null);
  const [importingAll, setImportingAll] = useState(false);
  const [loadingEnglish, setLoadingEnglish] = useState<number | null>(null);
  const [importingAllEnglish, setImportingAllEnglish] = useState(false);
  const [loadingSuda858, setLoadingSuda858] = useState<string | null>(null);
  const [importingAllSuda858, setImportingAllSuda858] = useState(false);
  const [loadingEnglish2, setLoadingEnglish2] = useState<string | null>(null);
  const [importingAllEnglish2, setImportingAllEnglish2] = useState(false);
  const [english2Exams, setEnglish2Exams] = useState<any[]>([]);
  const [english2Tab, setEnglish2Tab] = useState<"all" | "cloze" | "reading" | "full">("all");
  const [ieltsExams, setIeltsExams] = useState<any[]>([]);
  const [ieltsBookFilter, setIeltsBookFilter] = useState<number | "all">("all");
  const [loadingIelts, setLoadingIelts] = useState<string | null>(null);
  const [importingAllIelts, setImportingAllIelts] = useState(false);
  const [catalogSummary, setCatalogSummary] = useState({
    englishTotalSets: 56,
    english1: { sets: 18, questions: 810, minYear: 2010, maxYear: 2027 },
    english2: {
      sets: 15,
      questions: 340,
      clozeSets: 7,
      clozeQuestions: 140,
      readingSets: 6,
      readingQuestions: 120,
      fullSets: 2,
      fullQuestions: 80,
      minYear: 2010,
      maxYear: 2021,
    },
    gmat: { days: 23, articles: 23, logicQuestions: 115, readingQuestions: 79, questions: 194 },
    ielts: { books: 7, sets: 28, passages: 84, questions: 1120, listeningSets: 28, listeningQuestions: 1120, minBook: 15, maxBook: 21 },
    politics: { sets: 28 },
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [vipStatus, setVipStatus] = useState<VipStatus>({ isVip: false });
  const [activationModalOpen, setActivationModalOpen] = useState(false);
  const [activationTargetTitle, setActivationTargetTitle] = useState<string | undefined>();
  const [vipPreviewModal, setVipPreviewModal] = useState<{
    title: string;
    totalCount: number;
    questions: any[];
  } | null>(null);

  const openVipPreviewOrActivation = async (title: string, apiUrl: string) => {
    try {
      const res = await fetch(apiUrl);
      if (res.ok) {
        const data = await res.json();
        const qs = Array.isArray(data?.questions) ? data.questions.slice(0, 3) : [];
        if (qs.length > 0) {
          setVipPreviewModal({
            title: data.title || title,
            totalCount: data.questions.length,
            questions: qs,
          });
          return;
        }
      }
    } catch {
      // fallback to activation modal
    }
    setActivationTargetTitle(title);
    setActivationModalOpen(true);
  };
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ id: string; title: string } | null>(null);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [isRetaking, setIsRetaking] = useState(false);
  const [retakeModal, setRetakeModal] = useState<{
    isOpen: boolean;
    title: string;
    details?: string;
    onConfirm?: () => void;
    onRetakeNewSession?: () => void;
    onRetakeOverwrite?: () => void;
  } | null>(null);

  const confirmRetakeExam = (title: string, details: string, action: () => void) => {
    setRetakeModal({
      isOpen: true,
      title,
      details,
      onConfirm: () => {
        setRetakeModal(null);
        action();
      },
    });
  };

  const resolveCanonicalExamId = (id: string, title?: string): string => {
    if (id === "exam-mw0rratp-4i0a") return "kaoyan-english-2012";
    if (!id.startsWith("exam-")) return id;
    const t = title || "";
    const yr = t.match(/(20\d{2})/)?.[1];
    if (yr && (t.includes("英语（一）") || t.includes("英语(一)") || (t.includes("英语") && !t.includes("英语二") && !t.includes("英语（二）") && !t.includes("英语(二)")))) {
      return `kaoyan-english-${yr}`;
    }
    if (yr && t.includes("858") && t.includes("真题")) return `suda858-real-${yr}`;
    const xtSet = t.match(/徐涛[^0-9]*第?(\d+)套/);
    if (xtSet) return `xutao-set-${xtSet[1]}`;
    return id;
  };

  const handleStartRetakeRecent = (item: RecentExamItem) => {
    const canonicalId = resolveCanonicalExamId(item.id, item.title);
    setRetakeModal({
      isOpen: true,
      title: item.title,
      details: "重新模考该套试卷",
      onRetakeNewSession: async () => {
        setRetakeModal(null);
        setIsRetaking(true);
        try {
          const { loadExam, saveActiveExam } = await import("@/utils/storage");
          let baseExam = loadExam(canonicalId) || loadExam(item.id);
          if (!baseExam) {
            const apiUrl = getBuiltinExamApiUrl(canonicalId.replace(/-retake-.*$/, ""));
            if (apiUrl) {
              const res = await fetch(apiUrl);
              if (res.ok) {
                const data = await res.json();
                baseExam = {
                  id: canonicalId,
                  title: data.title || item.title,
                  questions: data.questions || [],
                  duration: data.duration || (data.durationMinutes || 60) * 60,
                  startTime: Date.now(),
                  answers: {},
                  markedQuestions: [],
                  currentQuestion: 0,
                  status: "in_progress",
                  answerMode: "official",
                };
              }
            }
          }
          if (baseExam) {
            const newExamId = `${canonicalId.replace(/-retake-.*$/, "")}-retake-${Date.now().toString(36)}`;
            const freshQuestions =
              (baseExam as any).masterQuestions &&
              (baseExam as any).masterQuestions.length > baseExam.questions.length
                ? (baseExam as any).masterQuestions
                : baseExam.questions;
            const newExam: Exam = {
              ...baseExam,
              id: newExamId,
              title: baseExam.title,
              questions: freshQuestions,
              startTime: Date.now(),
              answers: {},
              markedQuestions: [],
              currentQuestion: 0,
              status: "in_progress",
            };
            saveActiveExam(newExam);
            router.push(`/exam/${newExamId}`);
          } else {
            router.push(`/settings?id=${encodeURIComponent(canonicalId)}`);
          }
        } catch {
          router.push(`/settings?id=${encodeURIComponent(canonicalId)}`);
        } finally {
          setIsRetaking(false);
        }
      },
      onRetakeOverwrite: async () => {
        setRetakeModal(null);
        setIsRetaking(true);
        try {
          const { loadExam, saveActiveExam } = await import("@/utils/storage");
          if (typeof window !== "undefined") {
            localStorage.removeItem(`paper_result_${item.id}`);
            sessionStorage.removeItem(`paper_result_${item.id}`);
            if (canonicalId !== item.id) {
              localStorage.removeItem(`paper_result_${canonicalId}`);
              sessionStorage.removeItem(`paper_result_${canonicalId}`);
            }
          }
          let baseExam = loadExam(canonicalId) || loadExam(item.id);
          const overwriteApiUrl = !baseExam ? getBuiltinExamApiUrl(canonicalId.replace(/-retake-.*$/, "")) : null;
          if (!baseExam && overwriteApiUrl) {
            const res = await fetch(overwriteApiUrl);
            if (res.ok) {
              const data = await res.json();
              baseExam = {
                id: canonicalId,
                title: data.title || item.title,
                questions: data.questions || [],
                duration: data.duration || (data.durationMinutes || 60) * 60,
                startTime: Date.now(),
                answers: {},
                markedQuestions: [],
                currentQuestion: 0,
                status: "in_progress",
                answerMode: "official",
              };
            }
          }
          if (baseExam) {
            const freshQuestions =
              (baseExam as any).masterQuestions &&
              (baseExam as any).masterQuestions.length > baseExam.questions.length
                ? (baseExam as any).masterQuestions
                : baseExam.questions;
            const resetExam: Exam = {
              ...baseExam,
              id: canonicalId,
              questions: freshQuestions,
              startTime: Date.now(),
              answers: {},
              markedQuestions: [],
              currentQuestion: 0,
              status: "in_progress",
            };
            saveActiveExam(resetExam, { forceReset: true });
          }
          router.push(`/exam/${canonicalId}?retake=true`);
        } catch {
          router.push(`/exam/${canonicalId}?retake=true`);
        } finally {
          setIsRetaking(false);
        }
      },
    });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  // 持久化与初始化 Tab
  useEffect(() => {
    setRecents(getRecentExams());
    setVipStatus(getVipStatus());

    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam && ["english", "math", "politics", "suda858", "recents"].includes(tabParam)) {
        setCurrentTab(tabParam as HomeSubjectTab);
      } else {
        const savedTab = localStorage.getItem("paper_exam_home_tab");
        if (savedTab && ["english", "math", "politics", "suda858", "recents"].includes(savedTab)) {
          setCurrentTab(savedTab as HomeSubjectTab);
        }
      }

      const savedEngSub = localStorage.getItem("paper_exam_english_subtab");
      if (savedEngSub && ["english1", "english2", "ielts", "gmat", "vocab"].includes(savedEngSub)) {
        setEnglishSubTab(savedEngSub as EnglishSubTab);
      }
    }

    fetch("/api/english2-mutual?list=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.exams) setEnglish2Exams(data.exams);
      })
      .catch((err) => console.error("Failed to load english2 summary", err));

    fetch("/api/ielts-reading?list=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.exams) setIeltsExams(data.exams);
      })
      .catch((err) => console.error("Failed to load ielts reading summary", err));

    fetch("/api/catalog-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.english1 && data?.english2 && data?.gmat) {
          setCatalogSummary({
            englishTotalSets: data.englishTotalSets,
            english1: data.english1,
            english2: data.english2,
            gmat: data.gmat,
            ielts: data.ielts
              ? { listeningSets: 28, listeningQuestions: 1120, ...data.ielts }
              : { books: 7, sets: 28, passages: 84, questions: 1120, listeningSets: 28, listeningQuestions: 1120, minBook: 15, maxBook: 21 },
            politics: data.politics ? { sets: data.politics.sets } : { sets: 28 },
          });
        }
      })
      .catch(() => {});

    const handleVipChange = (e: any) => {
      if (e?.detail) {
        setVipStatus(e.detail);
      } else {
        setVipStatus(getVipStatus());
      }
    };

    const handleRecentsChange = () => {
      setRecents(getRecentExams());
    };

    window.addEventListener("vip-status-changed" as any, handleVipChange);
    window.addEventListener("paper-recent-exams-changed" as any, handleRecentsChange);
    window.addEventListener("paper-server-hydrated" as any, handleRecentsChange);
    window.addEventListener("storage", handleRecentsChange);
    window.addEventListener("focus", handleRecentsChange);
    return () => {
      window.removeEventListener("vip-status-changed" as any, handleVipChange);
      window.removeEventListener("paper-recent-exams-changed" as any, handleRecentsChange);
      window.removeEventListener("paper-server-hydrated" as any, handleRecentsChange);
      window.removeEventListener("storage", handleRecentsChange);
      window.removeEventListener("focus", handleRecentsChange);
    };
  }, []);

  useEffect(() => {
    if (!vipPreviewModal && !deleteConfirmItem && !showClearAllConfirm && !retakeModal?.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setVipPreviewModal(null);
        setDeleteConfirmItem(null);
        setShowClearAllConfirm(false);
        setRetakeModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [vipPreviewModal, deleteConfirmItem, showClearAllConfirm, retakeModal]);

  const handleSelectTab = (tab: HomeSubjectTab) => {
    setCurrentTab(tab);
    if (typeof window !== "undefined") {
      localStorage.setItem("paper_exam_home_tab", tab);
    }
  };

  const handleSelectEnglishSubTab = (sub: EnglishSubTab) => {
    setEnglishSubTab(sub);
    if (typeof window !== "undefined") {
      localStorage.setItem("paper_exam_english_subtab", sub);
    }
  };

  // 状态角标判断：综合穿透查询试卷是否处于"已交卷"或"答题中"
  const getExamBadgeStatus = (examId: string) => {
    const summary = getExamStatusSummary(examId);
    if (summary.status === "submitted") {
      return {
        type: "submitted",
        score: summary.score,
        accuracyRate: summary.accuracyRate,
        label: summary.score !== undefined ? `✅ 已考 · ${summary.score}分` : "✅ 已交卷",
        summary,
      };
    }
    if (summary.status === "in_progress") {
      return {
        type: "in_progress",
        label: summary.label || "⏳ 答题中",
        summary,
      };
    }
    return null;
  };

  // 首屏未完成考试 / 最近成绩捷径
  const recentInProgress = useMemo(() => {
    return recents.find((r) => r.status === "in_progress");
  }, [recents]);

  const recentSubmitted = useMemo(() => {
    return recents.find((r) => r.status === "submitted");
  }, [recents]);

  const handleStartEnglish = async (
    year: number,
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    const isFree = isExamFree("english", year);
    if (!isFree && !vipStatus.isVip) {
      const lockTitle = `考研英语（一）${year}年真题（全套45题）`;
      if (target === "review") {
        await openVipPreviewOrActivation(lockTitle, `/api/english?year=${year}`);
        return;
      }
      setActivationTargetTitle(lockTitle);
      setActivationModalOpen(true);
      return;
    }

    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(`kaoyan-english-${year}`);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/kaoyan-english-${year}`);
        return;
      }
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
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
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
      setActivationTargetTitle(
        `考研英语历年真题全题库 (${catalogSummary.english1.minYear}~${catalogSummary.english1.maxYear} 全${catalogSummary.english1.sets}年·${catalogSummary.english1.questions}题)`
      );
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
      const importedSets = Array.isArray(data.exams) ? data.exams.length : catalogSummary.english1.sets;
      const importedQuestions = Array.isArray(data.exams)
        ? data.exams.reduce((sum: number, item: any) => sum + (item.questions?.length || 0), 0)
        : catalogSummary.english1.questions;
      showToast(
        `🎉 已成功将 ${catalogSummary.english1.minYear}~${catalogSummary.english1.maxYear} 考研英语真题全 ${importedSets} 年（${importedQuestions}题·含新题型）导入至最近试卷库！`
      );
    } catch (e: any) {
      console.error("Failed to import all English exams", e);
      showToast(e.message || "导入英语真题失败");
    } finally {
      setImportingAllEnglish(false);
    }
  };

  const handleStartEnglish2 = async (
    examItem: any,
    mode: "standard" | "ielts" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    const isFree = isExamFree("english2", examItem.id);
    if (!isFree && !vipStatus.isVip) {
      if (mode === "review") {
        await openVipPreviewOrActivation(examItem.title, `/api/english2-mutual?id=${examItem.id}`);
        return;
      }
      setActivationTargetTitle(examItem.title);
      setActivationModalOpen(true);
      return;
    }

    if (mode !== "review" && !opts?.forceRestart) {
      const targetId = mode === "ielts" ? `ielts-${examItem.id}` : examItem.id;
      const existing = loadExam(targetId);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/${targetId}`);
        return;
      }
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

      saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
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
      setActivationTargetTitle(
        `考研英语二历年精选真题题库 (全${catalogSummary.english2.sets}套·${catalogSummary.english2.questions}题)`
      );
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
        status: "ready" as const,
        answerMode: "official" as const,
        questions: exam.questions,
      }));

      importBatchExamsToRecents(batch);
      setRecents(getRecentExams());
      const importedSets = batch.length;
      const importedQs = batch.reduce((sum: number, item: any) => sum + (item.questionCount || 0), 0);
      showToast(`🎉 已成功将 ${importedSets} 套考研英语二精选题库（${importedQs}题）导入至最近试卷库！`);
    } catch (e: any) {
      console.error("Failed to import all English2 exams", e);
      showToast(e.message || "导入失败");
    } finally {
      setImportingAllEnglish2(false);
    }
  };

  const handleStartIeltsReading = async (
    examItem: any,
    mode: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    setLoadingIelts(examItem.id);
    try {
      const res = await fetch(`/api/ielts-reading?id=${encodeURIComponent(examItem.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取雅思阅读试卷失败");

      saveDraftExam({
        id: data.id,
        subject: "ielts",
        source: "builtin",
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.md`,
        answerMode: "official",
      });

      if (mode === "review") {
        router.push("/review");
        return;
      }

      const activeExam: Exam = {
        id: data.id,
        subject: "ielts",
        source: "builtin",
        title: data.title,
        questions: data.questions,
        duration: data.duration || 3600,
        startTime: Date.now(),
        answers: {},
        markedQuestions: [],
        currentQuestion: 0,
        status: "in_progress",
        answerMode: "official",
        settings: {
          title: data.title,
          questionCount: data.questions.length,
          durationMinutes: Math.round((data.duration || 3600) / 60),
          allowPrev: true,
          allowMark: true,
          autoSubmit: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          answerMode: "official",
        },
      };

      saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
      router.push(`/exam/${data.id}`);
    } catch (e: any) {
      console.error("Failed to start IELTS reading exam", e);
      showToast(e.message || "开考失败，请重试");
    } finally {
      setLoadingIelts(null);
    }
  };

  const handleImportAllIelts = async () => {
    setImportingAllIelts(true);
    try {
      const res = await fetch("/api/ielts-reading?all=true");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取雅思阅读题库失败");

      const batch = data.exams.map((exam: any) => ({
        id: exam.id,
        subject: "ielts" as const,
        source: "builtin" as const,
        title: exam.title,
        questionCount: exam.questions.length,
        createdAt: Date.now(),
        status: "ready" as const,
        answerMode: "official" as const,
        questions: exam.questions,
      }));

      importBatchExamsToRecents(batch);
      setRecents(getRecentExams());
      showToast(`🎉 已将 ${batch.length} 套剑桥雅思阅读真题（剑15–21）存入我的题库！`);
    } catch (e: any) {
      console.error("Failed to import all IELTS exams", e);
      showToast(e.message || "导入失败");
    } finally {
      setImportingAllIelts(false);
    }
  };

  const handleStartXutao = async (
    setNum: number,
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    const isFree = isExamFree("xutao", setNum);
    if (!isFree && !vipStatus.isVip) {
      const lockTitle = `2026 徐涛政治核心模拟卷 · 第${setNum}套（33题·50分）`;
      if (target === "review") {
        await openVipPreviewOrActivation(lockTitle, `/api/xutao?set=${setNum}`);
        return;
      }
      setActivationTargetTitle(lockTitle);
      setActivationModalOpen(true);
      return;
    }

    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(`xutao-set-${setNum}`);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/xutao-set-${setNum}`);
        return;
      }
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
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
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

  const handleStartPoliticsPredict = async (
    setNum: number,
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(`politics2027-set-${setNum}`);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/politics2027-set-${setNum}`);
        return;
      }
    }
    setLoadingPoliticsPredict(setNum);
    try {
      const res = await fetch(`/api/politics-predict?set=${setNum}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取预测卷失败");

      saveDraftExam({
        id: data.id,
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.md`,
        answerMode: "official",
      });

      if (target === "exam") {
        const examId = `politics2027-set-${setNum}`;
        const activeExam: Exam = {
          id: examId,
          title: data.title,
          questions: data.questions,
          duration: 50 * 60,
          startTime: Date.now(),
          answers: {},
          markedQuestions: [],
          currentQuestion: 0,
          status: "in_progress",
          answerMode: "official",
          settings: {
            title: data.title,
            questionCount: data.questions.length,
            durationMinutes: 50,
            allowPrev: true,
            allowMark: true,
            autoSubmit: true,
            shuffleQuestions: false,
            shuffleOptions: false,
            answerMode: "official",
          },
        };
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
        router.push(`/exam/${examId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      showToast(e.message || "加载预测卷失败");
    } finally {
      setLoadingPoliticsPredict(null);
    }
  };

  const handleStartXiaoba = async (
    setNum: number,
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(`xiaoba-set-${setNum}`);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/xiaoba-set-${setNum}`);
        return;
      }
    }
    setLoadingXiaoba(setNum);
    try {
      const res = await fetch(`/api/xiaoba?set=${setNum}`);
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
        const examId = `xiaoba-set-${setNum}`;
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
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
        router.push(`/exam/${examId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      console.error("Failed to load Xiaoba exam", e);
      showToast(e.message || "加载试卷失败");
    } finally {
      setLoadingXiaoba(null);
    }
  };

  const handleStartXiaosi = async (
    setNum: number,
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(`xiaosi-set-${setNum}`);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/xiaosi-set-${setNum}`);
        return;
      }
    }
    setLoadingXiaosi(setNum);
    try {
      const res = await fetch(`/api/xiaosi?set=${setNum}`);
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
        const examId = `xiaosi-set-${setNum}`;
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
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
        router.push(`/exam/${examId}`);
      } else {
        router.push("/review");
      }
    } catch (e: any) {
      console.error("Failed to load Xiaosi exam", e);
      showToast(e.message || "加载试卷失败");
    } finally {
      setLoadingXiaosi(null);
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
    target: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    const isFree = isExamFree("suda858", identifier);
    if (!isFree && !vipStatus.isVip) {
      if (target === "review") {
        await openVipPreviewOrActivation(title, `/api/suda858?id=${examId}`);
        return;
      }
      setActivationTargetTitle(title);
      setActivationModalOpen(true);
      return;
    }

    if (target === "exam" && !opts?.forceRestart) {
      const existing = loadExam(examId);
      if (
        existing &&
        existing.status === "in_progress" &&
        Object.keys(existing.answers || {}).length > 0
      ) {
        router.push(`/exam/${examId}`);
        return;
      }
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
          subject: "suda858",
          source: "builtin",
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
        saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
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
      setActivationTargetTitle("苏州大学858材料学历年真题及预测模拟题库 (全31套·955题)");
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
      showToast("🎉 已成功将苏州大学858材料学真题与冲刺/预测/仿真新卷全31套（955题）导入至最近试卷库！");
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

  const handleLoadSample = async (type: "math" | "material" | "separate_answer" | "english" | "multi" | "cloze") => {
    setLoadingSample(true);
    try {
      const res = await fetch(`/api/sample?type=${type}`);
      const data = await res.json();
      if (!res.ok || !data?.questions?.length) {
        throw new Error(data?.error || "示例试卷加载失败");
      }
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
    } catch (e: any) {
      console.error("Failed to load sample", e);
      setToastMsg(e?.message || "加载示例试卷失败，请重试");
    } finally {
      setLoadingSample(false);
    }
  };

  // 统计各类试卷数量
  const submittedCount = useMemo(() => recents.filter((r) => r.status === "submitted").length, [recents]);
  const inProgressCount = useMemo(() => recents.filter((r) => r.status === "in_progress").length, [recents]);
  const readyCount = useMemo(() => recents.filter((r) => r.status === "ready" || r.status === "draft").length, [recents]);

  // 过滤后的最近记录
  const filteredRecents = useMemo(() => {
    const list = recents.filter((item) => {
      // 状态过滤
      if (recentsFilterStatus === "in_progress" && item.status !== "in_progress") return false;
      if (recentsFilterStatus === "submitted" && item.status !== "submitted") return false;
      if (recentsFilterStatus === "ready" && item.status !== "ready" && item.status !== "draft") return false;

      // 科目过滤
      if (recentsFilterSubject === "all") return true;
      const titleLower = item.title.toLowerCase();
      const idLower = item.id.toLowerCase();

      if (recentsFilterSubject === "english") {
        return titleLower.includes("英语") || titleLower.includes("雅思") || idLower.includes("english") || idLower.includes("gmat") || idLower.includes("ielts");
      }
      if (recentsFilterSubject === "math") {
        return titleLower.includes("数学") || idLower.includes("math");
      }
      if (recentsFilterSubject === "politics") {
        return isPoliticsExamIdOrTitle(item.id, item.title);
      }
      if (recentsFilterSubject === "suda858") {
        return titleLower.includes("858") || titleLower.includes("材料") || idLower.includes("suda858");
      }
      if (recentsFilterSubject === "retest") {
        return idLower.startsWith("retest-");
      }
      return true;
    });

    // 严密去重：避免交卷事件与列表刷新微小时差内多渲染一张重复卡片
    const uniqueMap = new Map<string, RecentExamItem>();
    list.forEach((item) => {
      if (item && item.id && !uniqueMap.has(item.id)) {
        uniqueMap.set(item.id, item);
      }
    });
    return Array.from(uniqueMap.values());
  }, [recents, recentsFilterSubject, recentsFilterStatus]);

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen font-sans">
      <Header />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12">
        {/* Toast notification */}
        {toastMsg && (
          <div className="fixed top-5 right-5 z-50 p-3.5 bg-slate-900 text-white text-xs font-semibold rounded-2xl flex items-center justify-between gap-3 shadow-xl animate-in fade-in slide-in-from-top-3 duration-200 border border-slate-700">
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

        {/* Central Hero Section */}
        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>AI 大模型高精度识别 · 完形空格动态填词 · 标准双栏分屏 · 错题3次掌握</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight mb-3">
            📚 在线选择题智能模考系统
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mb-6">
            支持上传试卷或<strong className="text-blue-600 font-semibold">试卷+答案多份文件</strong>，接入 <strong className="text-indigo-600 font-semibold">AI 智能深度识别</strong>，一键生成全真考场
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-4">
            <Link
              href="/upload"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-sm shadow-lg shadow-blue-500/25 transition-all transform hover:-translate-y-0.5"
            >
              <FileUp className="w-4 h-4" />
              <span>📄 上传本地试卷与答案</span>
            </Link>
          </div>

          {/* 3. 压缩「免上传即刻体验」为一行紧凑胶囊按钮 */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap text-xs pt-1">
            <span className="text-[11px] text-slate-400 font-bold mr-1">免上传体验:</span>

            <button
              type="button"
              onClick={() => handleLoadSample("cloze")}
              disabled={loadingSample}
              className="px-3 py-1.5 bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 rounded-xl font-medium transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <PenTool className="w-3 h-3 text-amber-600" />
              <span>完形填空 (20题)</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample("english")}
              disabled={loadingSample}
              className="px-3 py-1.5 bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-xl font-medium transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <Globe className="w-3 h-3 text-red-600" />
              <span>阅读长文 (Text 1)</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample("multi")}
              disabled={loadingSample}
              className="px-3 py-1.5 bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 rounded-xl font-medium transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <CheckSquare className="w-3 h-3 text-purple-600" />
              <span>多选题精练</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample("separate_answer")}
              disabled={loadingSample}
              className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl font-medium transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <Layers className="w-3 h-3 text-emerald-600" />
              <span>卷答分离映射</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample("math")}
              disabled={loadingSample}
              className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-xl font-medium transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <FileCheck2 className="w-3 h-3 text-blue-600" />
              <span>数学公式图表</span>
            </button>
          </div>
        </div>

        {/* 2. 首屏「继续学习」快捷横幅（置顶最近进度） */}
        {(recentInProgress || recentSubmitted) && (
          <div className="max-w-4xl mx-auto mb-8 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {recentInProgress && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50/70 border border-blue-200/90 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm group hover:border-blue-400 transition">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-blue-700 font-bold text-xs mb-1">
                    <Clock className="w-3.5 h-3.5 animate-pulse" />
                    <span>检测到未完成答题</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 truncate">
                    {recentInProgress.title}
                  </h4>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    共 {recentInProgress.questionCount} 道题 · 状态：作答中
                  </div>
                </div>

                <Link
                  href={`/exam/${recentInProgress.id}`}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 flex-shrink-0 shadow-sm cursor-pointer"
                >
                  <span>继续答题</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {recentSubmitted && (
              <div className="bg-gradient-to-r from-emerald-50 to-teal-50/70 border border-emerald-200/90 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm group hover:border-emerald-400 transition">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-xs mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>最近完成考试报告</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 truncate">
                    {recentSubmitted.title}
                  </h4>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                    {recentSubmitted.score !== undefined && (
                      <span className="text-emerald-700 font-bold">
                        得分: {recentSubmitted.score}分
                      </span>
                    )}
                    <span>{new Date(recentSubmitted.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <Link
                  href={`/result/${recentSubmitted.id}`}
                  className="px-4 py-2 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition flex items-center gap-1 flex-shrink-0 shadow-2xs cursor-pointer"
                >
                  <span>查看报告</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* 考研目标倒计时 + 每日任务 + 35天学习热力图 */}
        <StudyDashboardBanner />

        {/* 1. 吸顶科目 Tab 切换导航栏 (Sticky Tab Navigation) */}
        <div className="sticky top-0 z-30 bg-slate-50/95 backdrop-blur-md py-3 mb-8 border-b border-slate-200/80 -mx-4 sm:-mx-6 px-4 sm:px-6 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-start sm:justify-center gap-2 overflow-x-auto sm:overflow-visible pb-1 no-scrollbar">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap sm:flex-wrap sm:justify-center">
              <button
                type="button"
                onClick={() => handleSelectTab("english")}
                className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                  currentTab === "english"
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                    : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>考研英语</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  currentTab === "english" ? "bg-indigo-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  {catalogSummary.englishTotalSets}套
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab("math")}
                className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                  currentTab === "math"
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>考研数学</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  currentTab === "math" ? "bg-blue-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  10套
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab("politics")}
                className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                  currentTab === "politics"
                    ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                    : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <Flame className="w-4 h-4" />
                <span>考研政治</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  currentTab === "politics" ? "bg-red-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  {catalogSummary.politics?.sets || 28}套
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab("suda858")}
                className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                  currentTab === "suda858"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                    : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <Atom className="w-4 h-4" />
                <span>858 材料学</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  currentTab === "suda858" ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  31套
                </span>
              </button>

              <Link
                href="/ielts"
                className="px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 bg-gradient-to-r from-rose-50 to-amber-50 text-rose-800 hover:from-rose-100 hover:to-amber-100 border border-rose-200 shadow-2xs"
              >
                <Globe className="w-4 h-4 text-rose-600" />
                <span>雅思专区</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-rose-600 text-white font-bold">
                  {catalogSummary.ielts.sets + (catalogSummary.ielts.listeningSets || 0)}套
                </span>
              </Link>

              <button
                type="button"
                onClick={() => handleSelectTab("recents")}
                className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer flex-shrink-0 ${
                  currentTab === "recents"
                    ? "bg-slate-900 text-white shadow-md"
                    : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <History className="w-4 h-4" />
                <span>作答与题库</span>
                {recents.length > 0 && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      currentTab === "recents" ? "bg-slate-700 text-white" : "bg-blue-100 text-blue-700"
                    }`}
                    title={`已交卷: ${submittedCount} 套 | 正在作答: ${inProgressCount} 套 | 题库待做: ${readyCount} 套`}
                  >
                    {submittedCount > 0 ? `已考 ${submittedCount} · 题库 ${recents.length}` : `题库 ${recents.length}`}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* -------------------- TAB CONTENT 1: 考研英语 -------------------- */}
        {currentTab === "english" && (
          <div className="space-y-6">
            {/* English Subtabs Switcher */}
            <div className="flex items-center gap-2 p-1.5 bg-indigo-50/80 border border-indigo-100 rounded-2xl w-fit flex-wrap">
              <button
                type="button"
                onClick={() => handleSelectEnglishSubTab("english1")}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  englishSubTab === "english1"
                    ? "bg-white text-indigo-900 shadow-sm border border-indigo-200"
                    : "text-slate-600 hover:text-indigo-700"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                <span>英语（一）历年真题 ({catalogSummary.english1.sets}年)</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectEnglishSubTab("english2")}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  englishSubTab === "english2"
                    ? "bg-white text-indigo-900 shadow-sm border border-indigo-200"
                    : "text-slate-600 hover:text-indigo-700"
                }`}
              >
                <Shuffle className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  英语（二）精选互刷 ({catalogSummary.english2.sets}套·{catalogSummary.english2.questions}题)
                </span>
              </button>

              <Link
                href="/ielts"
                className="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5 text-rose-700 hover:bg-rose-50"
              >
                <Globe className="w-3.5 h-3.5 text-rose-600" />
                <span>雅思专区 (阅读{catalogSummary.ielts.sets}+听力{catalogSummary.ielts.listeningSets || 28}) →</span>
              </Link>

              <button
                type="button"
                onClick={() => handleSelectEnglishSubTab("gmat")}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  englishSubTab === "gmat"
                    ? "bg-white text-indigo-900 shadow-sm border border-indigo-200"
                    : "text-slate-600 hover:text-indigo-700"
                }`}
              >
                <Award className="w-3.5 h-3.5 text-emerald-600" />
                <span>GMAT {catalogSummary.gmat.days}天双轨集训</span>
              </button>

              <Link
                href="/vocab"
                className="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-indigo-800 bg-white shadow-sm border border-indigo-200/80 hover:bg-indigo-50 transition flex items-center gap-1.5"
                title="配套真题 1000 核心高频词与熟词僻义卡片背诵"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>📖 1000高频词 (背单词) →</span>
              </Link>
            </div>

            {/* Sub-tab 1: 英语一真题 */}
            {englishSubTab === "english1" && (
              <div className="bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40 border-2 border-indigo-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-indigo-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                        <Globe className="w-3.5 h-3.5" />
                        考研英语（一）官方真题
                      </span>
                      <span className="text-xs font-bold text-indigo-700 bg-indigo-100/80 px-2.5 py-0.5 rounded-md border border-indigo-200">
                        🇬🇧 {catalogSummary.english1.minYear}~{catalogSummary.english1.maxYear} 完整收录（全{catalogSummary.english1.sets}年 · {catalogSummary.english1.questions}题已内置 · 含新题型）
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <BookOpen className="w-6 h-6 text-indigo-600 flex-shrink-0" />
                      <span>
                        历年真题客观选择题专项（{catalogSummary.english1.minYear}-{catalogSummary.english1.maxYear} · 含Part B新题型）
                      </span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                      标准考研英语规格：每套含 <strong className="text-slate-800 font-semibold">完形填空20题（各0.5分）+ 传统四篇阅读20题（各2分）+ Part B新题型5题（各2分）</strong>，满分 60 分。
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                    <button
                      type="button"
                      onClick={handleImportAllEnglish}
                      disabled={importingAllEnglish}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                      title={`将全部${catalogSummary.english1.sets}年英语真题一次性存入本地最近试卷列表`}
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {importingAllEnglish
                          ? `正在导入全${catalogSummary.english1.sets}年...`
                          : `一键存入我的题库 (全${catalogSummary.english1.sets}年·${catalogSummary.english1.questions}题)`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* All Years Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {Array.from(
                    { length: Math.max(1, catalogSummary.english1.maxYear - catalogSummary.english1.minYear + 1) },
                    (_, i) => catalogSummary.english1.minYear + i
                  ).map((year) => {
                    const isLoading = loadingEnglish === year;
                    const isFree = isExamFree("english", year);
                    const isUnlocked = isFree || vipStatus.isVip;
                    const badge = getExamBadgeStatus(`kaoyan-english-${year}`);

                    const isSubmitted = badge?.type === "submitted";
                    const isInProgress = badge?.type === "in_progress";
                    const cardExamId = `kaoyan-english-${year}`;

                    return (
                      <div
                        key={year}
                        className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                          isSubmitted
                            ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                            : isInProgress
                            ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                            : isUnlocked
                            ? "bg-white border-indigo-100 hover:border-indigo-400 hover:shadow-md"
                            : "bg-white border-amber-200 hover:border-amber-400 hover:shadow-md"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200/50">
                              {year} 年
                            </span>

                            {isSubmitted ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>{badge.label}</span>
                              </span>
                            ) : isInProgress ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                <span>{badge.label}</span>
                              </span>
                            ) : isUnlocked ? (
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

                        {isSubmitted ? (
                          <div className="grid grid-cols-2 gap-1 pt-2 border-t border-emerald-200/70 mt-1">
                            <Link
                              href={`/result/${badge?.summary?.resultExamId || cardExamId}`}
                              className="w-full py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                              title="查看上次交卷成绩分析与错题"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>看成绩</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                confirmRetakeExam(
                                  `${year}年考研英语（一）全国统考真题`,
                                  `该卷上次提交成绩将重置覆盖`,
                                  () => handleStartEnglish(year, "exam", { forceRestart: true })
                                )
                              }
                              disabled={isLoading}
                              className="w-full py-1.5 px-1 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                              title="重新作答此套试卷"
                            >
                              <span>重测</span>
                            </button>
                          </div>
                        ) : isInProgress ? (
                          <div className="grid grid-cols-2 gap-1 pt-2 border-t border-blue-200/70 mt-1">
                            <Link
                              href={`/exam/${cardExamId}`}
                              className="w-full py-1.5 px-1 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                            >
                              <span>继续答题</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleStartEnglish(year, "review")}
                              disabled={isLoading}
                              className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                            >
                              审题
                            </button>
                          </div>
                        ) : (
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
                            >
                              审题
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sub-tab 2: 英语二精选互刷 */}
            {englishSubTab === "english2" && (
              <div className="bg-gradient-to-br from-blue-50/80 via-white to-purple-50/40 border-2 border-blue-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-blue-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                        <Shuffle className="w-3.5 h-3.5" />
                        考研英语一专属备考 · 互做难度贴近原则
                      </span>
                      <span className="text-xs font-bold text-blue-800 bg-blue-100/80 px-2.5 py-0.5 rounded-md border border-blue-200">
                        🎯 历年精选真题互刷题库（全{catalogSummary.english2.sets}套 · {catalogSummary.english2.questions}题已内置）
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <Sparkles className="w-6 h-6 text-blue-600 flex-shrink-0" />
                      <span>英语（二）历年精选真题专项互刷题库</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                      精选收录 {catalogSummary.english2.minYear}~{catalogSummary.english2.maxYear} 年英语二高价值真题：完形填空精练（{catalogSummary.english2.clozeSets}套·{catalogSummary.english2.clozeQuestions}题）+ 传统阅读4篇（{catalogSummary.english2.readingSets}套·{catalogSummary.english2.readingQuestions}题）+ 完整套卷模拟（{catalogSummary.english2.fullSets}套·{catalogSummary.english2.fullQuestions}题）。支持全真双栏分屏模考！
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                    <button
                      type="button"
                      onClick={handleImportAllEnglish2}
                      disabled={importingAllEnglish2}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {importingAllEnglish2
                          ? "正在导入..."
                          : `一键存入我的题库 (全${catalogSummary.english2.sets}套·${catalogSummary.english2.questions}题)`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Sub Module Tabs */}
                <div className="flex items-center gap-2 mb-6 p-1.5 bg-blue-50/80 rounded-2xl w-fit flex-wrap border border-blue-100">
                  <button
                    type="button"
                    onClick={() => setEnglish2Tab("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      english2Tab === "all" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-blue-700"
                    }`}
                  >
                    全部 {catalogSummary.english2.sets} 套
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnglish2Tab("cloze")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      english2Tab === "cloze" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-blue-700"
                    }`}
                  >
                    完形填空 ({catalogSummary.english2.clozeSets}套)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnglish2Tab("reading")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      english2Tab === "reading" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-blue-700"
                    }`}
                  >
                    传统阅读4篇 ({catalogSummary.english2.readingSets}套)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnglish2Tab("full")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      english2Tab === "full" ? "bg-white text-blue-900 shadow-sm" : "text-slate-600 hover:text-blue-700"
                    }`}
                  >
                    完整套卷 ({catalogSummary.english2.fullSets}套)
                  </button>
                </div>

                {/* English 2 Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {(english2Exams.length > 0 ? english2Exams : [
                    { id: "english2-full-2024", year: 2024, title: "2024年 英语二真题套卷", subtitle: "完形填空20题 + 传统阅读4篇20题", moduleType: "full", questionCount: 40, totalPoints: 50 },
                    { id: "english2-full-2023", year: 2023, title: "2023年 英语二真题套卷", subtitle: "完形填空20题 + 传统阅读4篇20题", moduleType: "full", questionCount: 40, totalPoints: 50 },
                    { id: "english2-cloze-2024", year: 2024, title: "2024年 英语二完形填空", subtitle: "英国农业生产与环境生态平衡", moduleType: "cloze", questionCount: 20, totalPoints: 10 },
                    { id: "english2-reading-2024", year: 2024, title: "2024年 英语二传统阅读4篇", subtitle: "城市化交通 · 科技伦理 · 生态保育 · 远程办公", moduleType: "reading", questionCount: 20, totalPoints: 40 },
                    { id: "english2-cloze-2023", year: 2023, title: "2023年 英语二完形填空", subtitle: "职场心理与工作倦怠调适", moduleType: "cloze", questionCount: 20, totalPoints: 10 },
                    { id: "english2-reading-2023", year: 2023, title: "2023年 英语二传统阅读4篇", subtitle: "人工智能教育 · 森林野火 · 习惯养成 · 消费心理", moduleType: "reading", questionCount: 20, totalPoints: 40 },
                  ])
                    .filter((item) => english2Tab === "all" || item.moduleType === english2Tab)
                    .map((item) => {
                      const isLoading = loadingEnglish2 === item.id;
                      const isFree = isExamFree("english2", item.id);
                      const isUnlocked = isFree || vipStatus.isVip;
                      const badge = getExamBadgeStatus(item.id);

                      const isCloze = item.moduleType === "cloze";
                      const isReading = item.moduleType === "reading";
                      const badgeColor = isCloze
                        ? "bg-amber-100 text-amber-800 border-amber-200"
                        : isReading
                        ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                        : "bg-purple-100 text-purple-800 border-purple-200";

                      const isSubmitted = badge?.type === "submitted";
                      const isInProgress = badge?.type === "in_progress";

                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                            isSubmitted
                              ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                              : isInProgress
                              ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                              : "bg-white/90 border-blue-100 hover:border-blue-300 shadow-2xs hover:shadow-sm"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badgeColor}`}>
                                {isCloze ? "完型 · 10分" : isReading ? "阅读 · 40分" : "综合 · 50分"}
                              </span>
                              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {item.year} 年
                              </span>

                              {isSubmitted ? (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>{badge.label}</span>
                                </span>
                              ) : isInProgress ? (
                                <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                  <span>{badge.label}</span>
                                </span>
                              ) : isUnlocked ? (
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

                          {isSubmitted ? (
                            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-emerald-200/70">
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || item.id}`}
                                className="py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                                title="查看成绩单与错题"
                              >
                                <FileCheck2 className="w-3 h-3" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    `2026考研英语二联考模拟 · ${item.title}`,
                                    `该卷上次提交成绩将重置覆盖`,
                                    () => handleStartEnglish2(item, "ielts", { forceRestart: true })
                                  )
                                }
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold text-center transition cursor-pointer"
                                title="机考重测"
                              >
                                机考重测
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
                          ) : isInProgress ? (
                            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-blue-200/70">
                              <Link
                                href={`/exam/${item.id}`}
                                className="col-span-2 py-1.5 px-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                              >
                                <span>继续答题</span>
                                <ChevronRight className="w-3 h-3" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleStartEnglish2(item, "review")}
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                              >
                                审题
                              </button>
                            </div>
                          ) : (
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
                                title="以全真双栏分屏界面模考"
                              >
                                机考分屏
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
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Sub-tab 2.5: 剑桥雅思阅读 (剑15–21) */}
            {englishSubTab === "ielts" && (
              <div className="bg-gradient-to-br from-rose-50/70 via-white to-amber-50/40 border-2 border-rose-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-rose-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                        <Globe className="w-3.5 h-3.5" />
                        Cambridge IELTS Academic Reading
                      </span>
                      <span className="text-xs font-bold text-rose-800 bg-rose-100/80 px-2.5 py-0.5 rounded-md border border-rose-200">
                        剑{catalogSummary.ielts.minBook}–{catalogSummary.ielts.maxBook} 共 {catalogSummary.ielts.books} 本 · {catalogSummary.ielts.sets} 套 · {catalogSummary.ielts.passages} 篇（全部免费开放）
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <BookOpen className="w-6 h-6 text-rose-600 flex-shrink-0" />
                      <span>剑桥雅思真题阅读分屏机考库（剑15–21）</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                      完整收录剑 15–21 全部 Academic 阅读真题（每套 3 篇 · 满分 40 分 · 60 分钟），涵盖单选、多选（选两项）、T/F/NG、Y/N/NG、段落/标题/人物匹配、选词填空与笔记/表格/摘要填空，默认以雅思双栏分屏界面开考并支持高亮划词与错题沉淀。
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                    <button
                      type="button"
                      onClick={handleImportAllIelts}
                      disabled={importingAllIelts}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {importingAllIelts
                          ? "正在导入..."
                          : `一键存入我的题库 (全${catalogSummary.ielts.sets}套)`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Book Filter Pills */}
                <div className="flex items-center gap-1.5 mb-6 p-1.5 bg-rose-50/80 rounded-2xl w-fit flex-wrap border border-rose-100">
                  <button
                    type="button"
                    onClick={() => setIeltsBookFilter("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      ieltsBookFilter === "all" ? "bg-white text-rose-900 shadow-sm" : "text-slate-600 hover:text-rose-700"
                    }`}
                  >
                    全部 {catalogSummary.ielts.sets} 套
                  </button>
                  {[15, 16, 17, 18, 19, 20, 21].map((bk) => (
                    <button
                      key={bk}
                      type="button"
                      onClick={() => setIeltsBookFilter(bk)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        ieltsBookFilter === bk ? "bg-white text-rose-900 shadow-sm" : "text-slate-600 hover:text-rose-700"
                      }`}
                    >
                      剑 {bk}
                    </button>
                  ))}
                </div>

                {/* IELTS Reading Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {ieltsExams
                    .filter((item) => ieltsBookFilter === "all" || item.book === ieltsBookFilter)
                    .map((item) => {
                      const isLoading = loadingIelts === item.id;
                      const badge = getExamBadgeStatus(item.id);
                      const isSubmitted = badge?.type === "submitted";
                      const isInProgress = badge?.type === "in_progress";

                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                            isSubmitted
                              ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                              : isInProgress
                              ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                              : "bg-white/95 border-rose-100 hover:border-rose-300 shadow-2xs hover:shadow-sm"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                                剑 {item.book} · Test {item.testNumber}
                              </span>
                              {isSubmitted ? (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>{badge.label}</span>
                                </span>
                              ) : isInProgress ? (
                                <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                  <span>{badge.label}</span>
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  3篇 · 40分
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

                          {isSubmitted ? (
                            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-emerald-200/70">
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || item.id}`}
                                className="py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                              >
                                <FileCheck2 className="w-3 h-3" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    item.title,
                                    "该套雅思阅读上次提交成绩将重置覆盖",
                                    () => handleStartIeltsReading(item, "exam", { forceRestart: true })
                                  )
                                }
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold text-center transition cursor-pointer"
                              >
                                重测
                              </button>
                            </div>
                          ) : isInProgress ? (
                            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-blue-200/70">
                              <Link
                                href={`/exam/${item.id}`}
                                className="py-1.5 px-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                              >
                                <span>继续答题</span>
                                <ChevronRight className="w-3 h-3" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleStartIeltsReading(item, "review")}
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                              >
                                审题
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => handleStartIeltsReading(item, "exam")}
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50"
                              >
                                {isLoading ? "..." : (
                                  <>
                                    <span>分屏开考</span>
                                    <ChevronRight className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartIeltsReading(item, "review")}
                                disabled={isLoading}
                                className="py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                              >
                                审题
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Sub-tab 3: GMAT 23天双轨集训 */}
            {englishSubTab === "gmat" && (
              <div className="bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border-2 border-emerald-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-emerald-100">
                  <div>
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                        <Globe className="w-3.5 h-3.5" />
                        GMAT 考研英语一双轨集训
                      </span>
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-md border border-emerald-200">
                        📖 {catalogSummary.gmat.days}天全周期精编题库（共{catalogSummary.gmat.questions}题 · 逻辑{catalogSummary.gmat.logicQuestions}题 + 阅读{catalogSummary.gmat.articles}篇已内置）
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <Award className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                      <span>GMAT 逻辑 × 阅读 · 考研英语一双轨集训（{catalogSummary.gmat.days} 份独立训练单元）</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                      严格划分为 {catalogSummary.gmat.days} 份独立单元，完整保留逻辑题型（削弱、加强、假设、解释、评价）与阅读精读篇章，支持双栏分屏与错题3次掌握！
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                    <Link
                      href="/practice/english"
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>进入 {catalogSummary.gmat.days} 天集训中心</span>
                    </Link>
                  </div>
                </div>

                {/* 23 Days Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {Array.from({ length: catalogSummary.gmat.days }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const badge = getExamBadgeStatus(`gmat-day-${dayNum}`);
                    const isSubmitted = badge?.type === "submitted";
                    const isInProgress = badge?.type === "in_progress";
                    const resultId = badge?.summary?.resultExamId || `gmat-day-${dayNum}`;
                    const targetHref = isSubmitted
                      ? resultId.startsWith("practice")
                        ? `/${resultId}`
                        : `/result/${resultId}`
                      : `/practice/english/${dayNum}`;

                    return (
                      <div
                        key={dayNum}
                        className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                          isSubmitted
                            ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                            : isInProgress
                            ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                            : "bg-white border-emerald-100 hover:border-emerald-400 hover:shadow-md"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/50">
                              Day {dayNum.toString().padStart(2, "0")}
                            </span>

                            {isSubmitted ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>{badge.label}</span>
                              </span>
                            ) : isInProgress ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                <span>{badge.label}</span>
                              </span>
                            ) : (
                              <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded font-bold border border-emerald-200/60">
                                免费
                              </span>
                            )}
                          </div>

                          <div className="text-xs font-bold text-slate-800 line-clamp-1 mb-1 group-hover:text-emerald-700 transition">
                            第 {dayNum} 份训练
                          </div>
                          <div className="text-[10px] text-slate-400 mb-2 flex items-center gap-1 flex-wrap">
                            <span>8题</span>
                            <span>·</span>
                            <span>20分</span>
                            <span>·</span>
                            <span className="text-emerald-700 font-medium">逻辑+阅读</span>
                          </div>
                        </div>

                        {/* Action buttons */}
                        {isSubmitted ? (
                          <div className="grid grid-cols-2 gap-1 pt-2 border-t border-emerald-200/70 mt-1">
                            <Link
                              href={targetHref}
                              className="w-full py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                              title="查看上次交卷成绩分析与错题"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>看成绩</span>
                            </Link>
                            <Link
                              href={`/practice/english/${dayNum}`}
                              className="w-full py-1.5 px-1 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                              title="重新练习这套题"
                            >
                              <span>再练</span>
                            </Link>
                          </div>
                        ) : isInProgress ? (
                          <div className="grid grid-cols-2 gap-1 pt-2 border-t border-blue-200/70 mt-1">
                            <Link
                              href={`/exam/${badge?.summary?.resultExamId || `gmat-day-${dayNum}`}`}
                              className="w-full py-1.5 px-1 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                            >
                              <span>继续答题</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                            <Link
                              href={`/practice/english/${dayNum}`}
                              className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer flex items-center justify-center"
                            >
                              练题
                            </Link>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1 pt-2 border-t border-slate-100 mt-1">
                            <Link
                              href={`/practice/english/${dayNum}`}
                              className="w-full py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                              title={`进入 Day ${dayNum} 逐题精练与 AI 私教解析`}
                            >
                              <span>练题</span>
                              <ChevronRight className="w-3 h-3" />
                            </Link>
                            <Link
                              href={`/settings?examId=gmat-day-${dayNum}`}
                              className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer flex items-center justify-center"
                              title={`进入 Day ${dayNum} 计时与分屏模考设置`}
                            >
                              模考
                            </Link>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* -------------------- TAB CONTENT 2: 考研数学 -------------------- */}
        {currentTab === "math" && (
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

              <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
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
                const paddedId = `math2027-set-${setNum.toString().padStart(2, "0")}`;
                const legacyId = `math2027-set-${setNum}`;
                const paddedBadge = getExamBadgeStatus(paddedId);
                const legacyBadge = paddedBadge ? null : getExamBadgeStatus(legacyId);
                const badge = paddedBadge || legacyBadge;
                const targetId = legacyBadge ? legacyId : paddedId;
                const isSubmitted = badge?.type === "submitted";
                const isInProgress = badge?.type === "in_progress";
                return (
                  <Link
                    key={setNum}
                    href={isSubmitted ? `/result/${badge?.summary?.resultExamId || targetId}` : isInProgress ? `/exam/${targetId}` : "/practice/math"}
                    className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group ${
                      isSubmitted
                        ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                        : isInProgress
                        ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                        : "bg-white border-blue-100 hover:border-blue-400 hover:shadow-md"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/50">
                          SET - {setNum.toString().padStart(2, "0")}
                        </span>
                        {isSubmitted ? (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                            <span>{badge.label}</span>
                          </span>
                        ) : isInProgress ? (
                          <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                            <span>{badge.label}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">16题·80分</span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-800 line-clamp-1 group-hover:text-blue-700 transition">
                        特训客观题第 {setNum} 套
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {isSubmitted ? "✅ 已完成 · 点击查看报告" : isInProgress ? "⏳ 正在作答中" : "单选10 + 填空6"}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* -------------------- TAB CONTENT 3: 考研政治 -------------------- */}
        {currentTab === "politics" && (
          <div className="bg-gradient-to-br from-red-50 via-white to-amber-50/40 border-2 border-red-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-red-100">
              <div className="min-w-0 flex-1">
          {/* 2027 肖秀荣终极预测4套卷（肖四） */}
          <div className="mb-8 rounded-3xl border border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-rose-50/50 p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Flame className="w-3.5 h-3.5" />
                    2027 考前终极押题
                  </span>
                  <span className="text-xs font-bold text-amber-800 bg-amber-100/90 px-2.5 py-0.5 rounded-md border border-amber-200">
                    🔥 肖秀荣终极预测4套卷（肖四）· 全4套已内置（共132题）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-amber-600 flex-shrink-0" />
                  <span>2027 肖秀荣考研政治终极预测4套卷（肖四选择题）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  每套严格对标考研真题规格：含 <strong className="text-slate-800 font-semibold">16道单选题（各1分）+ 17道多选题（各2分）</strong>，满分 50 分。配套官方答案与逐题深度解析！
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, idx) => {
                const setNum = idx + 1;
                const isLoading = loadingXiaosi === setNum;
                const badge = getExamBadgeStatus(`xiaosi-set-${setNum}`);
                const isSubmitted = badge?.type === "submitted";
                const isInProgress = badge?.type === "in_progress";

                return (
                  <div
                    key={setNum}
                    className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                      isSubmitted
                        ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                        : isInProgress
                        ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                        : "bg-white border-amber-100 hover:border-amber-400 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/70">
                        第 {setNum} 套
                      </span>
                      {isSubmitted ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          已完成 {badge?.score !== undefined ? `${badge.score}分` : ""}
                        </span>
                      ) : isInProgress ? (
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                          进行中
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">
                          33题·50分
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-800 mb-3 line-clamp-1">
                      2027 肖四预测卷（{["一", "二", "三", "四"][idx]}）
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isSubmitted ? (
                        <>
                          <Link
                            href={`/result/${badge?.summary?.resultExamId || `xiaosi-set-${setNum}`}`}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center transition cursor-pointer"
                          >
                            看成绩
                          </Link>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() =>
                              confirmRetakeExam(
                                `2027 肖四终极预测（${["一", "二", "三", "四"][idx]}）`,
                                "该卷上次提交成绩将重置覆盖",
                                () => handleStartXiaosi(setNum, "exam", { forceRestart: true })
                              )
                            }
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            重刷
                          </button>
                        </>
                      ) : isInProgress ? (
                        <>
                          <Link
                            href={`/exam/xiaosi-set-${setNum}`}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold text-center transition cursor-pointer"
                          >
                            继续答题
                          </Link>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaosi(setNum, "review")}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            背题
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaosi(setNum, "exam")}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                          >
                            {isLoading ? "加载中..." : "刷题"}
                          </button>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaosi(setNum, "review")}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            背题
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2027 肖秀荣冲刺8套卷 */}
          <div className="mb-8 rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-orange-50/40 p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Flame className="w-3.5 h-3.5" />
                    2027 考研政治重磅
                  </span>
                  <span className="text-xs font-bold text-rose-700 bg-rose-100/80 px-2.5 py-0.5 rounded-md border border-rose-200">
                    🔥 肖秀荣冲刺8套卷 · 全8套已内置（共264题）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-rose-600 flex-shrink-0" />
                  <span>2027 肖秀荣考研政治冲刺8套卷（1~8套完整题库）</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  每套严格对标考研真题规格：含 <strong className="text-slate-800 font-semibold">16道单选题（各1分）+ 17道多选题（各2分）</strong>，满分 50 分。含官方答案与逐题解析！
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, idx) => {
                const setNum = idx + 1;
                const isLoading = loadingXiaoba === setNum;
                const badge = getExamBadgeStatus(`xiaoba-set-${setNum}`);
                const isSubmitted = badge?.type === "submitted";
                const isInProgress = badge?.type === "in_progress";

                return (
                  <div
                    key={setNum}
                    className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                      isSubmitted
                        ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                        : isInProgress
                        ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                        : "bg-white border-rose-100 hover:border-rose-400 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                        第 {setNum} 套
                      </span>
                      {isSubmitted ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          已完成 {badge?.score !== undefined ? `${badge.score}分` : ""}
                        </span>
                      ) : isInProgress ? (
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                          进行中
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">
                          33题·50分
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-800 mb-3 line-clamp-1">
                      2027 肖八冲刺卷（{["一", "二", "三", "四", "五", "六", "七", "八"][idx]}）
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isSubmitted ? (
                        <>
                          <Link
                            href={`/result/${badge?.summary?.resultExamId || `xiaoba-set-${setNum}`}`}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center transition cursor-pointer"
                          >
                            看成绩
                          </Link>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() =>
                              confirmRetakeExam(
                                `2027 肖八冲刺卷（${["一", "二", "三", "四", "五", "六", "七", "八"][idx]}）`,
                                "该卷上次提交成绩将重置覆盖",
                                () => handleStartXiaoba(setNum, "exam", { forceRestart: true })
                              )
                            }
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            重刷
                          </button>
                        </>
                      ) : isInProgress ? (
                        <>
                          <Link
                            href={`/exam/xiaoba-set-${setNum}`}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold text-center transition cursor-pointer"
                          >
                            继续答题
                          </Link>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaoba(setNum, "review")}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            背题
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaoba(setNum, "exam")}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                          >
                            {isLoading ? "加载中..." : "刷题"}
                          </button>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleStartXiaoba(setNum, "review")}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            背题
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Flame className="w-3.5 h-3.5" />
                <div className="bg-gradient-to-br from-amber-50/70 via-white to-orange-50/40 border-2 border-amber-200/90 rounded-3xl p-6 sm:p-7 shadow-sm">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-amber-100">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                          <Sparkles className="w-3.5 h-3.5" />
                          2027 考研政治押题预测
                        </span>
                        <span className="text-xs font-bold text-amber-800 bg-amber-100/80 px-2.5 py-0.5 rounded-md border border-amber-200">
                          ✨ 预测卷（一）～（三）+ A/B/C 卷 · 全 6 套已内置（共 198 题）
                        </span>
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                        <GraduationCap className="w-6 h-6 text-amber-600 flex-shrink-0" />
                        <span>2027 考研政治选择题预测卷（6 套全收录）</span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                        每套严格对标考研政治客观题规格：含 <strong className="text-slate-800 font-semibold">16 道单选题（各 1 分）+ 17 道多选题（各 2 分）</strong>，满分 50 分，均附标准答案与逐题解析。
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { setNum: 1, short: "预测卷（一）", sub: "2027 选择题预测卷（一）" },
                      { setNum: 2, short: "预测卷（二）", sub: "2027 选择题预测卷（二）" },
                      { setNum: 3, short: "预测卷（三）", sub: "2027 选择题预测卷（三）" },
                      { setNum: 4, short: "预测卷 A", sub: "十五五 + 党建 + 长征" },
                      { setNum: 5, short: "预测卷 B", sub: "2027 政治预测卷 B" },
                      { setNum: 6, short: "预测卷 C", sub: "2027 政治预测卷 C" },
                    ].map(({ setNum, short, sub }) => {
                      const isLoading = loadingPoliticsPredict === setNum;
                      const cardExamId = `politics2027-set-${setNum}`;
                      const badge = getExamBadgeStatus(cardExamId);
                      const isSubmitted = badge?.type === "submitted";
                      const isInProgress = badge?.type === "in_progress";

                      return (
                        <div
                          key={setNum}
                          className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                            isSubmitted
                              ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                              : isInProgress
                              ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                              : "bg-white border-amber-100 hover:border-amber-400 hover:shadow-md"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-2">
                            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">
                              {short}
                            </span>
                            {badge && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                  isSubmitted
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {badge.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-900 mb-1 truncate">{sub}</div>
                          <div className="text-[11px] text-slate-500 mb-3">33 题 · 满分 50 分</div>
                          <div className="flex items-center gap-1.5">
                            {isSubmitted ? (
                              <>
                                <Link
                                  href={`/result/${badge?.summary?.resultExamId || cardExamId}`}
                                  className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold text-center transition cursor-pointer"
                                >
                                  看成绩
                                </Link>
                                <button
                                  type="button"
                                  onClick={() =>
                                    confirmRetakeExam(
                                      short,
                                      "该卷上次提交成绩将重置覆盖",
                                      () => handleStartPoliticsPredict(setNum, "exam", { forceRestart: true })
                                    )
                                  }
                                  disabled={isLoading}
                                  className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  重测
                                </button>
                              </>
                            ) : isInProgress ? (
                              <>
                                <Link
                                  href={`/exam/${cardExamId}`}
                                  className="flex-1 py-1.5 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold text-center transition cursor-pointer"
                                >
                                  继续作答
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleStartPoliticsPredict(setNum, "review")}
                                  disabled={isLoading}
                                  className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  审题
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartPoliticsPredict(setNum, "exam")}
                                  disabled={isLoading}
                                  className="flex-1 py-1.5 px-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                >
                                  {isLoading ? "加载中..." : "立即模考"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartPoliticsPredict(setNum, "review")}
                                  disabled={isLoading}
                                  className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  审题
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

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
                  每套严格对标考研真题规格：含 <strong className="text-slate-800 font-semibold">16道单选题（各1分）+ 17道多选题（各2分）</strong>，满分 50 分。精准紧扣最新大纲与时事热点！
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                <button
                  type="button"
                  onClick={handleImportAllXuTao}
                  disabled={importingAll}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAll ? "正在导入全10套..." : "一键存入我的题库 (全10套·330题)"}</span>
                </button>
              </div>
            </div>

            {/* Xu Tao 10 Sets Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {Array.from({ length: 10 }).map((_, idx) => {
                const setNum = idx + 1;
                const isLoading = loadingXutao === setNum;
                const isFree = isExamFree("xutao", setNum);
                const isUnlocked = isFree || vipStatus.isVip;
                const badge = getExamBadgeStatus(`xutao-set-${setNum}`);

                const isSubmitted = badge?.type === "submitted";
                const isInProgress = badge?.type === "in_progress";
                const cardExamId = `xutao-set-${setNum}`;

                return (
                  <div
                    key={setNum}
                    className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                      isSubmitted
                        ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                        : isInProgress
                        ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                        : isUnlocked
                        ? "bg-white border-red-100 hover:border-red-400 hover:shadow-md"
                        : "bg-white border-amber-200 hover:border-amber-400 hover:shadow-md"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-black text-red-700 bg-red-50 px-2 py-0.5 rounded-md border border-red-200/50">
                          第 {setNum} 套
                        </span>
                        {isSubmitted ? (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{badge.label}</span>
                          </span>
                        ) : isInProgress ? (
                          <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                            <span>{badge.label}</span>
                          </span>
                        ) : isUnlocked ? (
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

                      <div className="text-xs font-bold text-slate-800 line-clamp-1 mb-1 group-hover:text-red-700 transition">
                        徐涛核心模拟卷
                      </div>

                      <div className="text-[10px] text-slate-400 mb-2.5 flex items-center gap-1 flex-wrap">
                        <span>33题</span>
                        <span>·</span>
                        <span>单选16</span>
                        <span>·</span>
                        <span className="text-red-600 font-semibold">多选17</span>
                      </div>
                    </div>

                    {isSubmitted ? (
                      <div className="grid grid-cols-2 gap-1 pt-2 border-t border-emerald-200/70 mt-1">
                        <Link
                          href={`/result/${badge?.summary?.resultExamId || cardExamId}`}
                          className="w-full py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                          title="查看该套政治卷成绩与错题"
                        >
                          <FileCheck2 className="w-3 h-3" />
                          <span>看成绩</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            confirmRetakeExam(
                              `2026徐涛考研政治冲刺模考 · 第 ${setNum} 套`,
                              `该卷上次提交成绩将重置覆盖`,
                              () => handleStartXutao(setNum, "exam", { forceRestart: true })
                            )
                          }
                          disabled={isLoading}
                          className="w-full py-1.5 px-1 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                        >
                          <span>重测</span>
                        </button>
                      </div>
                    ) : isInProgress ? (
                      <div className="grid grid-cols-2 gap-1 pt-2 border-t border-blue-200/70 mt-1">
                        <Link
                          href={`/exam/${cardExamId}`}
                          className="w-full py-1.5 px-1 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                        >
                          <span>继续答题</span>
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleStartXutao(setNum, "review")}
                          disabled={isLoading}
                          className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                        >
                          审题
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1 pt-2 border-t border-slate-100 mt-1">
                        <button
                          type="button"
                          onClick={() => handleStartXutao(setNum, "exam")}
                          disabled={isLoading}
                          className={`w-full py-1.5 px-1 ${
                            isUnlocked
                              ? "bg-red-600 hover:bg-red-700 active:bg-red-800 text-white"
                              : "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white"
                          } rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50`}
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
                          onClick={() => handleStartXutao(setNum, "review")}
                          disabled={isLoading}
                          className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                        >
                          审题
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* -------------------- TAB CONTENT 4: 858 材料学 -------------------- */}
        {currentTab === "suda858" && (
          <div className="bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border-2 border-emerald-200/90 rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-emerald-100">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold tracking-wide shadow-sm">
                    <Atom className="w-3.5 h-3.5" />
                    苏大 858 材料学官方专区
                  </span>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-md border border-emerald-200">
                    🧪 历年真题200题 + 2027冲刺卷165题 + 预测&仿真&模考新卷390题 + 模拟强化200题（全31套·955题）
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <FlaskConical className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                  <span>苏州大学858材料学历年真题与2027预测模拟题库</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  全面收录苏州大学858材料学（F）初试历年真题客观选择题（2010~2026年，共10年·200题）、2027考研冲刺预测卷（卷一至卷六·165题）、2027 Muse版/EP版/第1·4·5·6套预测押题卷及辅导班模考（三/四）（共13套·390题），以及百题强化卷（200题）。
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                <button
                  type="button"
                  onClick={handleImportAllSuda858}
                  disabled={importingAllSuda858}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{importingAllSuda858 ? "正在导入全31套..." : "一键存入我的题库 (全31套·955题)"}</span>
                </button>
              </div>
            </div>

            {/* 特别推荐：铁碳相图与多类型相图交互研学平台 */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 border-2 border-emerald-500/40 rounded-3xl p-5 sm:p-6 text-white shadow-lg relative overflow-hidden group">
              <div className="absolute -right-10 -bottom-10 w-52 h-52 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none group-hover:bg-emerald-500/25 transition-all duration-500" />
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-500/50 text-[11px] font-black tracking-wide shadow-xs">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      苏大 858 材料学王牌教具 · 互动平台
                    </span>
                    <span className="text-[11px] text-slate-300 bg-slate-800/90 px-2.5 py-1 rounded-md border border-slate-700">
                      🧪 纯前端高保真微积分相图内核
                    </span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                    <span>🔬 铁碳相图（Fe-Fe₃C）与多类型二元相图交互研学实验台</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                    集成 PCHIP 高精插值相界、杠杆定律动态系线自动计算、结晶冷却相变动画模拟器，以及匀晶/共晶/包晶等 5 类经典相图研学与题库引擎。
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
                  <Link
                    href="/fec"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 rounded-2xl text-xs sm:text-sm font-black transition shadow-md hover:shadow-lg cursor-pointer"
                  >
                    <span>进入相图实验台</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                  <a
                    href="/tools/fec/index.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-3 bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white rounded-2xl text-xs font-semibold transition border border-slate-700 cursor-pointer"
                    title="新窗口全屏独立打开"
                  >
                    <span>独立全屏</span>
                  </a>
                </div>
              </div>
            </div>

            {/* 新增重磅：2027 Muse版预测卷 & 第一套仿真押题卷（答案均衡版 · 全4套 · 120题） */}
            <div>
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center justify-between flex-wrap gap-2">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block" />
                  <span>🆕 2027 预测卷、仿真押题卷与辅导班模考（全13套 · 390题）</span>
                </span>
                <span className="text-[11px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200 font-semibold">
                  每卷30题·满分60分
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[
                  {
                    id: "suda858-muse-a",
                    tag: "Muse版预测 · A卷",
                    title: "苏州大学858材料学2027 Muse版预测卷（A卷）",
                    desc: "覆盖结合键电负性计算、晶体学参数、点缺陷扩散、相图相变与 XRD 表征等高频考点，附易错提醒与真题溯源。",
                  },
                  {
                    id: "suda858-muse-b",
                    tag: "Muse版预测 · B卷",
                    title: "苏州大学858材料学2027 Muse版预测卷（B卷）",
                    desc: "涵盖能带与半导体掺杂、滑移系与位错强化机制、铁碳相图及高分子聚集态等核心重难点。",
                  },
                  {
                    id: "suda858-sim1-a",
                    tag: "第一套仿真押题 · A卷",
                    title: "苏州大学858材料学2027第一套仿真押题卷（A卷）",
                    desc: "高精公式与机理辨析：材料四要素、原子势能曲线弹性模量、晶体缺陷与 CFRP 复合材料力学性能。",
                  },
                  {
                    id: "suda858-sim1-b",
                    tag: "第一套仿真押题 · B卷",
                    title: "苏州大学858材料学2027第一套仿真押题卷（B卷）",
                    desc: "聚焦能级杂化、密堆积几何、液相烧结动力学、成分过冷、韧脆转变与冷变形退火再结晶。",
                  },
                  {
                    id: "suda858-ep-a",
                    tag: "EP标准版预测 · A卷",
                    title: "苏州大学858材料学2027押题预测卷（EP版·A卷）",
                    desc: "高概率主流卷：量子数与电子层、混合结合键、晶面间距与体膨胀、柯肯达尔效应与扩散激活能。",
                  },
                  {
                    id: "suda858-ep-b",
                    tag: "EP标准版预测 · B卷",
                    title: "苏州大学858材料学2027押题预测卷（EP版·B卷）",
                    desc: "冷门补位与拔高卷：核外电子量子数判别、低频晶体缺陷与相变机制深度精解。",
                  },
                  {
                    id: "suda858-sim4-a",
                    tag: "第四套防撞全新 · A卷",
                    title: "苏州大学858材料学2027第四套防撞题全新卷（A卷）",
                    desc: "全真去重版 A卷：面向 2018–2026 真题与既有模拟卷全面去重，聚焦价键四面体、布拉菲点阵与深度防坑。",
                  },
                  {
                    id: "suda858-sim4-b",
                    tag: "第四套防撞全新 · B卷",
                    title: "苏州大学858材料学2027第四套防撞题全新卷（B卷）",
                    desc: "全真去重版 B卷：独立防撞题库，覆盖晶体结构、缺陷热力学、相平衡与功能材料高频盲区。",
                  },
                  {
                    id: "suda858-sim5-a",
                    tag: "第五套迁移趋势 · A卷",
                    title: "苏州大学858材料学2027第五套真题迁移趋势预测卷（A卷）",
                    desc: "2022–2026 实证版：含真题平行迁移、问法转换与概率等级标注，精准对标最新命题趋势。",
                  },
                  {
                    id: "suda858-sim5-b",
                    tag: "第五套创新覆盖 · B卷",
                    title: "苏州大学858材料学2027第五套创新覆盖预测卷（B卷）",
                    desc: "2022–2026 实证筛查低频与未考考纲盲区，含深度辨析与命制依据。",
                  },
                  {
                    id: "suda858-sim6",
                    tag: "第六套终极收官 · 教材溯源版",
                    title: "苏州大学858材料学2027第六套终极收官预测卷",
                    desc: "100% 溯源顾宜《材料科学与工程基础》第三版，涵盖四量子数、硅酸盐骨架、铁氧体烧成与单向板模量等核心考点。",
                  },
                  {
                    id: "suda858-tutor-3",
                    tag: "畅研辅导班 · 模考三",
                    title: "苏州大学858材料学2027辅导班专属模考卷（三）",
                    desc: "2027 畅研考研辅导班专属第三次模拟考试 30 道选择题，覆盖量子数、杂化、固溶体与复合材料。",
                  },
                  {
                    id: "suda858-tutor-4",
                    tag: "畅研辅导班 · 模考四",
                    title: "苏州大学858材料学2027辅导班专属模考卷（四）",
                    desc: "2027 畅研考研辅导班专属第四次模拟考试 30 道选择题，覆盖结合键、晶体间距、热膨胀与高分子。",
                  },
                ].map((item) => {
                  const examId = item.id;
                  const isLoading = loadingSuda858 === examId;
                  const isUnlocked = vipStatus.isVip;
                  const canCustom = isExamFree("suda858", examId) || vipStatus.isVip;
                  const badge = getExamBadgeStatus(examId);
                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";

                  return (
                    <div
                      key={examId}
                      className={`rounded-2xl border p-4 flex flex-col justify-between transition group ${
                        isSubmitted
                          ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                          : isInProgress
                          ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                          : "bg-white border-indigo-200 hover:border-indigo-400 hover:shadow-md"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                            <span>📘 {item.tag}</span>
                          </span>
                          {badge ? (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                isSubmitted
                                  ? "text-emerald-800 bg-emerald-100 border-emerald-300"
                                  : "text-blue-700 bg-blue-100 border-blue-200"
                              }`}
                            >
                              {isSubmitted ? `✅ ${badge.label}` : `⏳ ${badge.label}`}
                            </span>
                          ) : isUnlocked ? (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200 flex items-center gap-0.5">
                              <Crown className="w-2.5 h-2.5 text-amber-500" />
                              VIP已解锁
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                              <Lock className="w-2.5 h-2.5" />
                              VIP 专享
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition mb-1">
                          {item.title}
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed mb-3">
                          {item.desc}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共30题 · 满分60分</span>
                        <div className="flex items-center gap-2">
                          {isSubmitted ? (
                            <>
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || examId}`}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    item.title,
                                    "该卷上次提交成绩将重置覆盖",
                                    () => handleStartSuda858(examId, item.title, examId, "exam", { forceRestart: true })
                                  )
                                }
                                disabled={isLoading}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                              >
                                重测
                              </button>
                            </>
                          ) : (
                            <>
                              {isInProgress ? (
                                <Link
                                  href={`/exam/${examId}`}
                                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                                >
                                  <span>继续答题</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStartSuda858(examId, item.title, examId, "exam")}
                                  disabled={isLoading}
                                  className={`px-4 py-1.5 ${
                                    isUnlocked
                                      ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                                      : "bg-amber-500 hover:bg-amber-600 text-white"
                                  } rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer`}
                                >
                                  {isLoading ? "加载中..." : isUnlocked ? "开始模考" : "解锁开考"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartSuda858(examId, item.title, examId, "review")}
                                disabled={isLoading}
                                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                              >
                                全卷审题
                              </button>
                              {canCustom && (
                                <Link
                                  href={`/settings?examId=${examId}`}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                                  title="自定义设置：限时、抽题范围与题量"
                                >
                                  自定义设置
                                </Link>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Part 1: 置顶 2027 预测模拟卷一/二 (200题) */}
            <div>
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-500 inline-block" />
                <span>置顶重磅 · 2027 考研预测模拟强化卷（深度精析 + 四源综合 · 全2套 · 200题）</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Mock 1: Depth 100 */}
                {(() => {
                  const examId = "suda858-mock-depth";
                  const isLoading = loadingSuda858 === examId;
                  const isUnlocked = vipStatus.isVip;
                  const badge = getExamBadgeStatus(examId);
                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";
                  const canCustom = isExamFree("suda858", examId) || vipStatus.isVip;

                  return (
                    <div className="bg-white rounded-2xl border border-teal-200 p-4 flex flex-col justify-between hover:shadow-md transition group">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                            <span>✨ 预测模拟卷一</span>
                          </span>
                          {badge ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              {badge.label}
                            </span>
                          ) : isUnlocked ? (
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
                          858材料学100道预测选择题（深度解析版）
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed mb-3">
                          紧扣苏大858材料科学基础高频大纲，涵盖晶体学、扩散、位错相图等精髓考点，每题附权威考点精析。
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共100题 · 满分200分</span>
                        <div className="flex items-center gap-2">
                          {isSubmitted ? (
                            <>
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || examId}`}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    "苏州大学858材料学100道预测选择题（深度解析版）",
                                    "该卷上次提交成绩将重置覆盖",
                                    () =>
                                      handleStartSuda858(
                                        examId,
                                        "苏州大学858材料学100道预测选择题（深度解析版）",
                                        "depth",
                                        "exam",
                                        { forceRestart: true }
                                      )
                                  )
                                }
                                disabled={isLoading}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                              >
                                重测
                              </button>
                            </>
                          ) : isInProgress ? (
                            <>
                              <Link
                                href={`/exam/${examId}`}
                                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <span>继续答题</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </Link>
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
                              {canCustom && (
                                <Link
                                  href={`/settings?examId=${examId}`}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                                  title="自定义设置：限时、抽题范围与题量"
                                >
                                  自定义设置
                                </Link>
                              )}
                            </>
                          ) : (
                            <>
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
                              {canCustom && (
                                <Link
                                  href={`/settings?examId=${examId}`}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                                  title="自定义设置：限时、抽题范围与题量"
                                >
                                  自定义设置
                                </Link>
                              )}
                            </>
                          )}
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
                  const badge = getExamBadgeStatus(examId);
                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";
                  const canCustom = isExamFree("suda858", examId) || vipStatus.isVip;

                  return (
                    <div className="bg-white rounded-2xl border border-teal-200 p-4 flex flex-col justify-between hover:shadow-md transition group">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                            <span>✨ 预测模拟卷二</span>
                          </span>
                          {badge ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              {badge.label}
                            </span>
                          ) : isUnlocked ? (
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
                          整合四大复习核心考点源，全面覆盖晶体缺陷、相图相变、材料电磁光性能等考点。
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共100题 · 满分200分</span>
                        <div className="flex items-center gap-2">
                          {isSubmitted ? (
                            <>
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || examId}`}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    "苏州大学858材料学100道预测选择题（2027版·四源综合）",
                                    "该卷上次提交成绩将重置覆盖",
                                    () =>
                                      handleStartSuda858(
                                        examId,
                                        "苏州大学858材料学100道预测选择题（2027版·四源综合）",
                                        "2027",
                                        "exam",
                                        { forceRestart: true }
                                      )
                                  )
                                }
                                disabled={isLoading}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                              >
                                重测
                              </button>
                            </>
                          ) : isInProgress ? (
                            <>
                              <Link
                                href={`/exam/${examId}`}
                                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <span>继续答题</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </Link>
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
                              {canCustom && (
                                <Link
                                  href={`/settings?examId=${examId}`}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                                  title="自定义设置：限时、抽题范围与题量"
                                >
                                  自定义设置
                                </Link>
                              )}
                            </>
                          ) : (
                            <>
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
                              {canCustom && (
                                <Link
                                  href={`/settings?examId=${examId}`}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                                  title="自定义设置：限时、抽题范围与题量"
                                >
                                  自定义设置
                                </Link>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

                        {/* Part 2: 2027 考研冲刺预测卷（卷一至卷六 · 全6套 · 165题深度辨析版） */}
            <div>
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                  <span>🔥 重磅必刷 · 2027 考研冲刺预测卷（卷一至卷六 · 全6套 · 165题逐项深度辨析版）</span>
                </span>
                <span className="text-[11px] text-slate-400 font-normal">冲刺卷（一）免费试做</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {[
                  { num: 1, char: "一", count: 30, points: 60, focus: "晶体学基础、结合键杂化、波尔模型与量子数" },
                  { num: 2, char: "二", count: 30, points: 60, focus: "空间点阵对称性、密排结构、点线面缺陷动力学" },
                  { num: 3, char: "三", count: 30, points: 60, focus: "二元相图与杠杆定律、固相扩散机制、位错交互作用" },
                  { num: 4, char: "四", count: 25, points: 50, focus: "固态相变动力学、固溶体与中间相、成分过冷与晶体生长" },
                  { num: 5, char: "五", count: 25, points: 50, focus: "材料力学性能（屈服/断裂/蠕变）、再结晶与冷变形退火" },
                  { num: 6, char: "六", count: 25, points: 50, focus: "功能物理性质（铁电/压电/超导/半导体能隙与光吸收特性）" },
                ].map((item) => {
                  const examId = `suda858-sprint-${item.num}`;
                  const isLoading = loadingSuda858 === examId;
                  const isFree = isExamFree("suda858", examId);
                  const isUnlocked = isFree || vipStatus.isVip;
                  const badge = getExamBadgeStatus(examId);

                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";

                  return (
                    <div
                      key={item.num}
                      className={`rounded-2xl border p-4 flex flex-col justify-between transition group relative ${
                        isSubmitted
                          ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                          : isInProgress
                          ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                          : "bg-white border-amber-200/90 hover:shadow-md hover:border-amber-400"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <span>⚡ 冲刺预测卷（{item.char}）</span>
                          </span>
                          {isSubmitted ? (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{badge.label}</span>
                            </span>
                          ) : isInProgress ? (
                            <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                              <span>{badge.label}</span>
                            </span>
                          ) : isUnlocked ? (
                            isFree ? (
                              <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded font-bold border border-emerald-200/60">
                                免费试做
                              </span>
                            ) : (
                              <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200 flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5 text-amber-500" />
                                VIP已解锁
                              </span>
                            )
                          ) : (
                            <span className="text-[10px] text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5 shadow-xs">
                              <Lock className="w-2.5 h-2.5" />
                              VIP 专享
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 group-hover:text-amber-700 transition mb-1">
                          858材料学冲刺预测卷（{item.char}）
                        </h4>
                        <p className="text-xs text-slate-500 leading-relaxed mb-3">
                          重点涵盖：{item.focus}。每题均附四选项逐项深度正误辨析与考点机理说明。
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                        <span className="text-[11px] text-slate-400 font-medium">共{item.count}题 · 满分{item.points}分</span>
                        <div className="flex items-center gap-2">
                          {isSubmitted ? (
                            <>
                              <Link
                                href={`/result/${badge?.summary?.resultExamId || examId}`}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                                title="查看该场考试作答报告与错题"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                <span>看成绩</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmRetakeExam(
                                    `苏州大学858材料学2027考研冲刺预测卷（${item.char}）`,
                                    "该卷上次提交成绩将重置覆盖",
                                    () =>
                                      handleStartSuda858(
                                        examId,
                                        `苏州大学858材料学2027考研冲刺预测卷（${item.char}）`,
                                        examId,
                                        "exam",
                                        { forceRestart: true }
                                      )
                                  )
                                }
                                disabled={isLoading}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                                title="重新作答该套试卷"
                              >
                                重测
                              </button>
                            </>
                          ) : isInProgress ? (
                            <Link
                              href={`/exam/${examId}`}
                              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                              <span>继续答题</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStartSuda858(
                                    examId,
                                    `苏州大学858材料学2027考研冲刺预测卷（${item.char}）`,
                                    examId,
                                    "exam"
                                  )
                                }
                                disabled={isLoading}
                                className={`px-3.5 py-1.5 ${
                                  isUnlocked
                                    ? "bg-amber-600 hover:bg-amber-700 text-white"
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
                                    `苏州大学858材料学2027考研冲刺预测卷（${item.char}）`,
                                    examId,
                                    "review"
                                  )
                                }
                                disabled={isLoading}
                                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition cursor-pointer"
                              >
                                全卷审题
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Part 3: 历年真题 10 套 (2010~2026) */}
            <div>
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
                  const badge = getExamBadgeStatus(examId);

                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";

                  return (
                    <div
                      key={item.year}
                      className={`rounded-2xl border transition-all p-3 flex flex-col justify-between group relative ${
                        isSubmitted
                          ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                          : isInProgress
                          ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                          : isUnlocked
                          ? "bg-white border-emerald-100 hover:border-emerald-400 hover:shadow-md"
                          : "bg-white border-amber-200 hover:border-amber-400 hover:shadow-md"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/50">
                            {item.year} 年
                          </span>
                          {isSubmitted ? (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{badge.label}</span>
                            </span>
                          ) : isInProgress ? (
                            <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                              <span>{badge.label}</span>
                            </span>
                          ) : isUnlocked ? (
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
                        </div>
                      </div>

                      {isSubmitted ? (
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-emerald-200/70">
                          <Link
                            href={`/result/${badge?.summary?.resultExamId || examId}`}
                            className="w-full py-1.5 px-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                            title="查看已完成考试成绩报告与错题"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            <span>看成绩</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              confirmRetakeExam(
                                `苏州大学858材料学${item.year}年考研真题选择题`,
                                "该卷上次提交成绩将重置覆盖",
                                () =>
                                  handleStartSuda858(
                                    examId,
                                    `苏州大学858材料学${item.year}年考研真题选择题`,
                                    item.year,
                                    "exam",
                                    { forceRestart: true }
                                  )
                              )
                            }
                            disabled={isLoading}
                            className="w-full py-1.5 px-1 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold text-center transition flex items-center justify-center gap-0.5 cursor-pointer"
                            title="重新做此套真题"
                          >
                            <span>重测</span>
                          </button>
                        </div>
                      ) : isInProgress ? (
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-blue-200/70">
                          <Link
                            href={`/exam/${examId}`}
                            className="w-full py-1.5 px-1 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold text-center transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs"
                          >
                            <span>继续答题</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>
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
                            className="w-full py-1.5 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium text-center transition cursor-pointer"
                          >
                            审题
                          </button>
                        </div>
                      ) : (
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
                          >
                            {isLoading ? (
                              <span className="text-[10px] animate-pulse">...</span>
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
                          >
                            审题
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* -------------------- TAB CONTENT 5: 作答记录与我的题库 -------------------- */}
        {currentTab === "recents" && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <History className="w-5 h-5 text-indigo-600" />
                    <span>我的题库与历史作答记录</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    集中查看已交卷试卷的得分报告与错题分析，继续进行中未提交的考试，或立即开考已存题库。
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowBackupModal(true)}
                    className="text-xs text-blue-700 hover:text-blue-800 font-bold flex items-center gap-1.5 transition px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer shadow-2xs"
                    title="全站作答记录、成绩单、错题与词汇一键导出备份/恢复"
                  >
                    <Database className="w-3.5 h-3.5 text-blue-600" />
                    <span>备份 / 恢复数据 (.json)</span>
                  </button>

                  {recents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowClearAllConfirm(true)}
                      className="text-xs text-slate-400 hover:text-red-600 flex items-center gap-1.5 transition px-3 py-1.5 rounded-xl hover:bg-red-50 border border-slate-200 cursor-pointer w-fit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清空全部记录</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Status Overview Cards */}
              <div className="grid grid-cols-3 gap-2.5 pt-4 pb-2 border-b border-slate-100 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-[11px] font-bold text-emerald-800">✅ 已交卷完成</div>
                  <div className="text-base sm:text-lg font-black text-emerald-700 mt-0.5">{submittedCount} <span className="text-xs font-normal">套</span></div>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                  <div className="text-[11px] font-bold text-blue-800">⏳ 正在作答中</div>
                  <div className="text-base sm:text-lg font-black text-blue-700 mt-0.5">{inProgressCount} <span className="text-xs font-normal">套</span></div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100/70 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-700">📁 题库待开考</div>
                  <div className="text-base sm:text-lg font-black text-slate-800 mt-0.5">{readyCount} <span className="text-xs font-normal">套</span></div>
                </div>
              </div>

              {/* Filtering Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                {/* Subject filters */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-slate-400 font-bold mr-1">科目:</span>
                  {[
                    { id: "all", label: "全部" },
                    { id: "english", label: "考研英语" },
                    { id: "math", label: "考研数学" },
                    { id: "politics", label: "考研政治" },
                    { id: "suda858", label: "858材料学" },
                    { id: "retest", label: "错题组卷" },
                  ].map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setRecentsFilterSubject(sub.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                        recentsFilterSubject === sub.id
                          ? "bg-slate-900 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {/* Status filters */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-slate-400 font-bold mr-1">状态:</span>
                  {[
                    { id: "all", label: `全部 (${recents.length})` },
                    { id: "submitted", label: `已交卷 (${submittedCount})` },
                    { id: "in_progress", label: `答题中 (${inProgressCount})` },
                    { id: "ready", label: `题库待做 (${readyCount})` },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setRecentsFilterStatus(st.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                        recentsFilterStatus === st.id
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Records List */}
            {filteredRecents.length > 0 ? (
              <div className="space-y-3">
                {filteredRecents.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-4 transition shadow-xs ${
                      item.status === "submitted"
                        ? "bg-gradient-to-r from-emerald-50/50 via-white to-white border-emerald-200 hover:border-emerald-300"
                        : item.status === "in_progress"
                        ? "bg-gradient-to-r from-blue-50/50 via-white to-white border-blue-200 hover:border-blue-300"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {item.title}
                        </span>
                        {item.status === "submitted" ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100/90 text-emerald-800 border border-emerald-300 flex items-center gap-1 shadow-2xs">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>已交卷 {item.score !== undefined ? `· ${item.score}分` : ""}</span>
                          </span>
                        ) : item.status === "in_progress" ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                            <Clock className="w-3 h-3 animate-pulse" />
                            <span>答题中</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
                            <BookOpen className="w-3 h-3 text-slate-400" />
                            <span>题库已存 · 未作答</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>{item.questionCount} 道题</span>
                        <span>·</span>
                        <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                        {item.score !== undefined && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-700 font-bold">
                              得分: {item.score}分
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.status === "submitted" ? (
                        <>
                          <Link
                            href={`/result/${resolveCanonicalExamId(item.id, item.title)}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>成绩报告</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleStartRetakeRecent(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <span>重测</span>
                          </button>
                        </>
                      ) : item.status === "in_progress" ? (
                        <Link
                          href={`/exam/${resolveCanonicalExamId(item.id, item.title)}`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                        >
                          <span>继续答题</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <Link
                          href={`/exam/${resolveCanonicalExamId(item.id, item.title)}`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                        >
                          <span>立即开考</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmItem({ id: item.id, title: item.title })}
                        className="p-2 rounded-xl text-slate-300 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                        title="删除此试卷记录"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400">
                <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-medium text-slate-600">暂无匹配的历史答题记录</p>
                <p className="text-xs text-slate-400 mt-1">
                  选择上方学科题库开考，或上传自定义试卷开始答题！
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="py-6 pb-20 sm:pb-8 border-t border-slate-200 bg-white text-center text-xs text-slate-400 mt-12">
        在线选择题智能模考系统 · 单选/多选 · 英语完形动态填词 · 标准双栏分屏 · 错题3次掌握 · 真实时钟防休眠
      </footer>

      {/* Delete Single Exam Confirmation Modal */}
      {deleteConfirmItem && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteConfirmItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                确认删除此试卷记录？
              </h3>
            </div>
            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p>
                即将删除试卷：<strong className="text-slate-900 font-bold">《{deleteConfirmItem.title}》</strong>
              </p>
              <p className="text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200/60">
                ⚠️ 注意：该试卷的成绩单与答卷缓存将被清理；<strong>错题本中的错题记录将继续完整保留</strong>。
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDeleteItem(deleteConfirmItem.id, deleteConfirmItem.title);
                  setDeleteConfirmItem(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition shadow-sm cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearAllConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowClearAllConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                确认清空全部记录？
              </h3>
            </div>
            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p className="text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200/60">
                ⚠️ 确定要清空所有试卷记录和答卷缓存吗？此操作不可逆。错题本与词汇数据不受影响。
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowClearAllConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllRecentExams();
                  setRecents([]);
                  setShowClearAllConfirm(false);
                  showToast("已清空所有试卷记录");
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition shadow-sm cursor-pointer"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Retake Confirmation Modal */}
      {retakeModal && retakeModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setRetakeModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                确认重新模考此试卷？
              </h3>
            </div>
            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p>
                即将重测：<strong className="text-slate-900 font-bold">{retakeModal.title}</strong>
              </p>
              {retakeModal.onRetakeNewSession ? (
                <div className="space-y-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-blue-900 text-[11px] leading-relaxed">
                    ✨ <strong>推荐模式：保留上次成绩并开新场</strong><br />
                    系统将新建独立模考会话，历史成绩、答题卡与错题本完整保留。
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-amber-900 text-[11px] leading-relaxed">
                    ⚠️ <strong>覆盖模式：重置覆盖上次提交成绩</strong><br />
                    上次提交的成绩将被清除覆盖，该试卷将重新计时开考（错题本错题保留）。
                  </div>
                </div>
              ) : (
                <>
                  {retakeModal.details && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-500 font-mono">
                      {retakeModal.details}
                    </div>
                  )}
                  <p className="text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200/60">
                    ⚠️ 注意：该试卷上次考试记录与成绩将被重置覆盖并重新开始答题；<strong>已收录到错题本的错题将完全保留</strong>。
                  </p>
                </>
              )}
            </div>

            {retakeModal.onRetakeNewSession ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRetakeModal(null)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer text-center"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={retakeModal.onRetakeOverwrite}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer text-center"
                >
                  重置覆盖旧成绩
                </button>
                <button
                  type="button"
                  onClick={retakeModal.onRetakeNewSession}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-sm cursor-pointer text-center"
                >
                  保留旧成绩开新场
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRetakeModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={retakeModal.onConfirm}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-sm cursor-pointer"
                >
                  确认重测
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIP 试看前 3 题预览弹窗 */}
      {vipPreviewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vip-preview-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setVipPreviewModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-amber-50 to-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    试看前 {vipPreviewModal.questions.length} 题 / 共 {vipPreviewModal.totalCount} 题
                  </span>
                  <span className="text-xs text-slate-400">VIP 专享完整解析</span>
                </div>
                <h3 id="vip-preview-modal-title" className="text-sm font-black text-slate-900 mt-1 truncate">
                  {vipPreviewModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVipPreviewModal(null)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {vipPreviewModal.questions.map((pq: any, idx: number) => (
                <div key={pq.id || idx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 font-mono">
                      第 {pq.number || idx + 1} 题
                    </span>
                    <span className="text-slate-400 font-normal">试看样题</span>
                  </div>
                  <div className="text-sm text-slate-900 leading-relaxed">
                    <MathText content={pq.content} />
                  </div>
                  {pq.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {Object.entries(pq.options).map(([ok, ov]) =>
                        ov ? (
                          <div key={ok} className="text-xs text-slate-700 bg-white px-3 py-2 rounded-xl border border-slate-200 flex items-start gap-2">
                            <span className="font-bold text-slate-500">{ok}.</span>
                            <div className="min-w-0 flex-1">
                              <MathText content={String(ov)} />
                            </div>
                          </div>
                        ) : null
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                激活 VIP 后即可解锁全卷 {vipPreviewModal.totalCount} 题作答、智能评分与逐题深度解析。
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVipPreviewModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  关闭预览
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetTitle = vipPreviewModal.title;
                    setVipPreviewModal(null);
                    setActivationTargetTitle(targetTitle);
                    setActivationModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 shadow-sm cursor-pointer"
                >
                  立即激活 VIP 解锁全卷
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Activation Modal */}
      <ActivationModal
        isOpen={activationModalOpen}
        onClose={() => setActivationModalOpen(false)}
        targetTitle={activationTargetTitle}
      />

      {/* Data Backup & Restore Modal */}
      <DataBackupModal
        isOpen={showBackupModal}
        onClose={() => setShowBackupModal(false)}
        onRestored={() => setRecents(getRecentExams())}
      />
    </div>
  );
}
