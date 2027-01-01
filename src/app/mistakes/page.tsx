"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ExportMistakesButton from "@/components/common/ExportMistakesButton";
import MathText from "@/utils/katexRenderer";
import AiTutorModal from "@/components/tutor/AiTutorModal";
import MistakePaperBuilderModal, {
  MistakePaperSource,
} from "@/components/mistakes/MistakePaperBuilderModal";
import ComposedMistakePapersVault from "@/components/mistakes/ComposedMistakePapersVault";
import {
  ComposedPaperSummary,
  collectComposedMistakeHistory,
} from "@/utils/mistakePaperBuilder";
import {
  MistakeItem,
  getMistakeBank,
  hydrateMistakeBankFromIdb,
  toggleMistakeMastered,
  updateMistakeNote,
  updateMistakeAiExplanation,
  deleteMistakeItem,
  clearMasteredMistakes,
  clearUnansweredMistakes,
  clearAllMistakes,
  inferSubject,
} from "@/utils/mistakeBank";
import { saveActiveExam, deleteRecentExam, safeSetLocalStorage } from "@/utils/storage";
import {
  FULL_MISTAKES_IDB_KEY,
  pushMistakeActionToServer,
  setMemoryFullMistakes,
  slimMistakesListForLocalStorage,
} from "@/utils/serverRecords";
import { setIdbCache } from "@/utils/examIndexedDb";
import { Exam } from "@/types/exam";
import { isQuestionAnswerMatch } from "@/utils/answerUtils";
import { inferIeltsListeningAudioUrl, isIeltsListeningPassage } from "@/utils/ieltsStorage";
import {
  BookX,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  Trash2,
  Play,
  RotateCcw,
  Sparkles,
  BookOpen,
  Headphones,
  ArrowRight,
  Edit3,
  Check,
  ChevronDown,
  Layers,
  GraduationCap,
  Bot,
  Send,
  Copy,
  Lightbulb,
  Loader2,
  BookmarkPlus,
  HelpCircle,
  Flame,
  FilePlus2,
  FolderArchive,
  CheckSquare,
  Square,
} from "lucide-react";

export default function MistakesBankPage() {
  const router = useRouter();
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [isClientReady, setIsClientReady] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "unmastered" | "mastered">("unmastered");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [selectedExam, setSelectedExam] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [expandedPassageId, setExpandedPassageId] = useState<string | null>(null);

  // AI Q&A States
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [aiPrompts, setAiPrompts] = useState<Record<string, string>>({});
  const [expandedAiIds, setExpandedAiIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteSuccessId, setSavedNoteSuccessId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmText?: string;
    isDanger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // AI Tutor Modal state
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorItem, setTutorItem] = useState<MistakeItem | null>(null);

  // Custom Paper Builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderSource, setBuilderSource] = useState<MistakePaperSource | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [composedPapers, setComposedPapers] = useState<ComposedPaperSummary[]>([]);
  const [vaultExpanded, setVaultExpanded] = useState<boolean>(true);
  const [showEmptyVault, setShowEmptyVault] = useState<boolean>(false);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedMistakes = useMemo(
    () => mistakes.filter((m) => selectedIdSet.has(m.id)),
    [mistakes, selectedIdSet]
  );

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredMistakes.map((m) => m.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedIdSet.has(id));
    if (allSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleOpenBuilder = (preferredSource?: MistakePaperSource) => {
    setBuilderSource(preferredSource);
    setBuilderOpen(true);
  };

  const handleStartAiTutor = (specificItem?: MistakeItem) => {
    if (specificItem) {
      setTutorItem(specificItem);
      setTutorOpen(true);
      return;
    }

    const pool = filteredMistakes.filter((m) => !m.mastered);
    const targetPool = pool.length > 0 ? pool : filteredMistakes;

    if (targetPool.length === 0) {
      alert("当前筛选条件下没有错题！");
      return;
    }

    // Smart priority: lowest consecutiveCorrect, then least recently reviewed
    const sorted = [...targetPool].sort((a, b) => {
      const ccA = a.consecutiveCorrect || 0;
      const ccB = b.consecutiveCorrect || 0;
      if (ccA !== ccB) return ccA - ccB;
      const revA = a.lastReviewedAt || 0;
      const revB = b.lastReviewedAt || 0;
      return revA - revB;
    });

    const topSlice = sorted.slice(0, Math.min(3, sorted.length));
    const picked = topSlice[Math.floor(Math.random() * topSlice.length)];
    setTutorItem(picked);
    setTutorOpen(true);
  };

  const handleNextTutorQuestion = () => {
    const pool = filteredMistakes.filter((m) => !m.mastered && m.id !== tutorItem?.id);
    const targetPool = pool.length > 0 ? pool : filteredMistakes.filter((m) => m.id !== tutorItem?.id);
    if (targetPool.length === 0) {
      if (filteredMistakes.length > 0) {
        setTutorItem(filteredMistakes[0]);
      }
      return;
    }
    const sorted = [...targetPool].sort((a, b) => (a.consecutiveCorrect || 0) - (b.consecutiveCorrect || 0));
    const picked = sorted[Math.floor(Math.random() * Math.min(3, sorted.length))];
    setTutorItem(picked);
  };

  const refreshComposedPapers = () => {
    setComposedPapers(collectComposedMistakeHistory().papers);
  };

  const loadData = () => {
    setMistakes(getMistakeBank());
    refreshComposedPapers();
    setIsClientReady(true);
  };

  useEffect(() => {
    loadData();
    void hydrateMistakeBankFromIdb();
    // Auto-sync authoritative officialAnswer & explanation for Xutao / Suda858 / English built-in items in mistake bank
    (async () => {
      try {
        const current = getMistakeBank();
        const qMap = new Map<string, any>();
        const aliasMap = new Map<string, any>();

        const hasXutao = current.some(
          (m) =>
            m.examId?.includes("xutao") ||
            m.question?.id?.includes("xutao") ||
            m.examTitle?.includes("徐涛") ||
            m.examTitle?.includes("考研政治")
        );
        if (hasXutao) {
          const res = await fetch("/api/xutao?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.sets || []) {
              const setNum = s.setNum || String(s.id || s.title || "").match(/\d+/)?.[0];
              for (const q of s.questions || []) {
                qMap.set(q.id, q);
                if (setNum) {
                  aliasMap.set(`xutao_${setNum}_${q.number}`, q);
                }
              }
            }
          }
        }

        const hasSuda858 = current.some(
          (m) =>
            m.examId?.includes("suda858") ||
            m.question?.id?.includes("suda858") ||
            m.examTitle?.includes("858")
        );
        if (hasSuda858) {
          const res = await fetch("/api/suda858?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.exams || []) {
              const yearMatch = String(s.id || s.title || "").match(/20\d{2}/);
              for (const q of s.questions || []) {
                qMap.set(q.id, q);
                if (yearMatch) {
                  aliasMap.set(`858_${yearMatch[0]}_${q.number}`, q);
                }
              }
            }
          }
        }

        const hasEnglish = current.some(
          (m) =>
            m.examId?.includes("kaoyan-english-") ||
            m.examId?.startsWith("eng-") ||
            m.question?.id?.startsWith("eng-") ||
            m.examTitle?.includes("考研英语")
        );
        if (hasEnglish) {
          const res = await fetch("/api/english?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.exams || []) {
              const yearMatch = String(s.id || s.title || "").match(/20\d{2}/);
              const isEng2 = String(s.id || s.title || "").includes("二") || String(s.id || "").includes("english2");
              for (const q of s.questions || []) {
                qMap.set(q.id, q);
                if (yearMatch) {
                  aliasMap.set(`eng_${isEng2 ? "2" : "1"}_${yearMatch[0]}_${q.number}`, q);
                }
              }
            }
          }
        }

        const hasXiaoba = current.some(
          (m) =>
            m.examId?.includes("xiaoba") ||
            m.question?.id?.includes("xiaoba") ||
            m.examTitle?.includes("肖八")
        );
        if (hasXiaoba) {
          const res = await fetch("/api/xiaoba?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.sets || []) {
              for (const q of s.questions || []) qMap.set(q.id, q);
            }
          }
        }

        const hasXiaosi = current.some(
          (m) =>
            m.examId?.includes("xiaosi") ||
            m.question?.id?.includes("xiaosi") ||
            m.examTitle?.includes("肖四")
        );
        if (hasXiaosi) {
          const res = await fetch("/api/xiaosi?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.sets || []) {
              for (const q of s.questions || []) qMap.set(q.id, q);
            }
          }
        }

        const hasPolitics2027 = current.some(
          (m) =>
            m.examId?.includes("politics2027") ||
            m.question?.id?.includes("politics2027")
        );
        if (hasPolitics2027) {
          const res = await fetch("/api/politics-predict?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.sets || []) {
              for (const q of s.questions || []) qMap.set(q.id, q);
            }
          }
        }

        const hasMath2027 = current.some(
          (m) =>
            m.examId?.includes("math2027") ||
            m.question?.id?.includes("math2027")
        );
        if (hasMath2027) {
          const res = await fetch("/api/math2027?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.exams || data.sets || []) {
              for (const q of s.questions || []) qMap.set(q.id, q);
            }
          }
        }

        const hasIeltsReading = current.some(
          (m) =>
            m.examId?.startsWith("ielts-reading-") ||
            m.question?.id?.startsWith("ielts-r-")
        );
        if (hasIeltsReading) {
          const res = await fetch("/api/ielts-reading?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.exams || []) {
              for (const q of s.questions || []) qMap.set(q.id, q);
            }
          }
        }

        const hasIeltsListening = current.some(
          (m) =>
            m.examId?.startsWith("ielts-listening-") ||
            m.question?.id?.startsWith("ielts-l-")
        );
        const listeningPartMap = new Map<string, { title: string; audioUrl?: string; script?: string }>();
        if (hasIeltsListening) {
          const res = await fetch("/api/ielts-listening?all=true");
          if (res.ok) {
            const data = await res.json();
            for (const s of data.exams || []) {
              for (const p of s.parts || []) {
                const cleanPartTitle = String(p.title || `第 ${p.part} 部分`).replace(/^Part\s+\d+\s*[:：]\s*/i, "");
                listeningPartMap.set(`${s.id}-part-${p.part}`, {
                  title: `${s.title} · 第 ${p.part} 部分（${cleanPartTitle}）`,
                  audioUrl: p.audioUrl,
                  script: p.script || p.contextMarkdown || "",
                });
              }
            }
          }
        }

        if (qMap.size > 0 || aliasMap.size > 0 || listeningPartMap.size > 0) {
          let updated = false;
          const removedIds: string[] = [];
          const cnMap: Record<string, string> = { 一: "1", 二: "2", 三: "3", 四: "4", 五: "5", 六: "6" };
          const syncedRaw = current.map((item) => {
            // Hydrate missing transcript / audioUrl on historical IELTS Listening mistake items
            if (
              listeningPartMap.size > 0 &&
              (item.examId?.startsWith("ielts-listening-") || item.question?.id?.startsWith("ielts-l-"))
            ) {
              const pMatch = `${item.question?.passageId || ""} ${item.question?.passageTitle || ""} ${item.question?.explanation || ""}`.match(
                /part-([1-4])|第\s*([1-4])\s*部分/i
              );
              const partNum = pMatch ? pMatch[1] || pMatch[2] : "";
              const pKey = item.question?.passageId || (partNum ? `${item.examId}-part-${partNum}` : "");
              const partMeta = pKey ? listeningPartMap.get(pKey) : undefined;
              if (
                partMeta &&
                (!item.question?.passageContent ||
                  !item.question?.passageTitle ||
                  !item.question?.audioUrl ||
                  item.subject !== "雅思听力")
              ) {
                updated = true;
                return {
                  ...item,
                  subject: "雅思听力",
                  question: {
                    ...item.question,
                    subject: "雅思听力",
                    passageId: item.question.passageId || pKey,
                    passageTitle: item.question.passageTitle || partMeta.title,
                    passageContent: item.question.passageContent || partMeta.script || "",
                    audioUrl: item.question.audioUrl || partMeta.audioUrl || null,
                  },
                };
              }
            }

            let authQ = qMap.get(item.question?.id);
            if (!authQ && item.question?.number) {
              const titleOrId = `${item.examTitle || ""} ${item.examId || ""}`;
              const yMatch = titleOrId.match(/20\d{2}/);
              if (titleOrId.includes("徐涛") || titleOrId.includes("政治")) {
                const setM = titleOrId.match(/第?\s*([1-6一二三四五六])\s*套|set-?(\d+)/i);
                const rawSn = setM ? (setM[1] || setM[2]) : "1";
                const sn = cnMap[rawSn] || rawSn;
                if (sn) authQ = aliasMap.get(`xutao_${sn}_${item.question.number}`);
              } else if (titleOrId.includes("858") || titleOrId.includes("suda858")) {
                if (yMatch) authQ = aliasMap.get(`858_${yMatch[0]}_${item.question.number}`);
              } else if (titleOrId.includes("英语") || titleOrId.includes("english")) {
                const isEng2 = titleOrId.includes("二") || titleOrId.includes("english2");
                if (yMatch) authQ = aliasMap.get(`eng_${isEng2 ? "2" : "1"}_${yMatch[0]}_${item.question.number}`);
              }
            }
            if (authQ) {
              const origOptVals = Object.values(authQ.options || {}).filter(Boolean).sort().join("||");
              const localOptVals = Object.values(item.question?.options || {}).filter(Boolean).sort().join("||");
              const isShuffled = Boolean(
                item.question?.optionsShuffled ||
                  (origOptVals &&
                    origOptVals === localOptVals &&
                    JSON.stringify(item.question?.options || {}) !== JSON.stringify(authQ.options || {}))
              );

              const needUpdateAns =
                !isShuffled && authQ.officialAnswer && item.correctAnswer !== authQ.officialAnswer;
              const needUpdateExp =
                authQ.explanation && item.question?.explanation !== authQ.explanation;
              const needUpdateStem =
                authQ.content && item.question?.content !== authQ.content;
              const needUpdateOpts =
                !isShuffled &&
                authQ.options &&
                JSON.stringify(authQ.options) !== JSON.stringify(item.question?.options || {});
              if (needUpdateAns || needUpdateExp || needUpdateStem || needUpdateOpts) {
                updated = true;
                return {
                  ...item,
                  correctAnswer: isShuffled ? item.correctAnswer : authQ.officialAnswer || item.correctAnswer,
                  question: {
                    ...item.question,
                    content: authQ.content || item.question.content,
                    options:
                      !isShuffled && authQ.options && Object.keys(authQ.options).length > 0
                        ? authQ.options
                        : item.question.options,
                    officialAnswer: isShuffled
                      ? item.question.officialAnswer
                      : authQ.officialAnswer || item.question.officialAnswer,
                    explanation: authQ.explanation || item.question.explanation,
                  },
                };
              }
            }
            return item;
          });

          const synced = syncedRaw.filter((it) => {
            if (isQuestionAnswerMatch(it.userAnswer, it.correctAnswer, it.question?.type)) {
              updated = true;
              if (it.id) removedIds.push(it.id);
              return false;
            }
            return true;
          });

          if (updated) {
            setMemoryFullMistakes(synced);
            void setIdbCache(FULL_MISTAKES_IDB_KEY, synced);
            safeSetLocalStorage(
              "paper_mistake_bank",
              JSON.stringify(slimMistakesListForLocalStorage(synced))
            );
            setMistakes(synced);
            if (synced.length > 0) {
              void pushMistakeActionToServer("upsert", { items: synced });
            }
            if (removedIds.length > 0) {
              void pushMistakeActionToServer("delete", { ids: removedIds });
            }
          }
        }
      } catch {
        // ignore network errors
      }
    })();
    window.addEventListener("mistake-bank-changed", loadData);
    window.addEventListener("paper-server-hydrated", loadData);
    window.addEventListener("paper-recent-exams-changed", refreshComposedPapers);
    window.addEventListener("storage", refreshComposedPapers);
    return () => {
      window.removeEventListener("mistake-bank-changed", loadData);
      window.removeEventListener("paper-server-hydrated", loadData);
      window.removeEventListener("paper-recent-exams-changed", refreshComposedPapers);
      window.removeEventListener("storage", refreshComposedPapers);
    };
  }, []);

  // Subject statistics
  const subjectStats = useMemo(() => {
    const counts: Record<string, number> = {
      all: 0,
      "雅思听力": 0,
      "雅思阅读": 0,
      "858材料学": 0,
      "考研英语": 0,
      "考研政治": 0,
      "考研数学": 0,
      "综合与其他": 0,
    };
    mistakes.forEach((m) => {
      if (activeTab === "unmastered" && m.mastered) return;
      if (activeTab === "mastered" && !m.mastered) return;

      counts.all++;
      const sub = m.subject || inferSubject(m.examTitle, m.examId);
      if (counts[sub] !== undefined) {
        counts[sub]++;
      } else {
        counts["综合与其他"] = (counts["综合与其他"] || 0) + 1;
      }
    });
    return counts;
  }, [mistakes, activeTab]);

  // Unique exams list (filtered by selectedSubject if subject selected)
  const examTitles = useMemo(() => {
    const set = new Set<string>();
    mistakes.forEach((m) => {
      const sub = m.subject || inferSubject(m.examTitle, m.examId);
      if (selectedSubject === "all" || sub === selectedSubject) {
        if (m.examTitle) set.add(m.examTitle);
      }
    });
    return Array.from(set);
  }, [mistakes, selectedSubject]);

  // Filtered mistakes
  const filteredMistakes = useMemo(() => {
    return mistakes.filter((item) => {
      const sub = item.subject || inferSubject(item.examTitle, item.examId);

      // Subject filter
      if (selectedSubject !== "all" && sub !== selectedSubject) return false;

      // Status tab filter
      if (activeTab === "unmastered" && item.mastered) return false;
      if (activeTab === "mastered" && !item.mastered) return false;

      // Exam title filter
      if (selectedExam !== "all" && item.examTitle !== selectedExam) return false;

      // Type filter
      if (selectedType === "multi" && item.question.type !== "multiple_choice") return false;
      if (selectedType === "single" && (item.question.type !== "single_choice" || item.question.isCloze)) return false;
      if (selectedType === "fill" && item.question.type !== "fill_in_blank") return false;
      if (selectedType === "cloze" && !item.question.isCloze) return false;
      if (selectedType === "part_b" && !(item.question as any).isPartB) return false;

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const contentMatch = item.question.content.toLowerCase().includes(query);
        const examMatch = item.examTitle.toLowerCase().includes(query);
        const subMatch = (item.subject || "").toLowerCase().includes(query);
        const noteMatch = (item.notes || "").toLowerCase().includes(query);
        const aiMatch = (item.aiExplanation || "").toLowerCase().includes(query);
        const optionsMatch = item.question.options
          ? Object.values(item.question.options).some((v) => (v || "").toLowerCase().includes(query))
          : false;
        if (!contentMatch && !examMatch && !subMatch && !noteMatch && !aiMatch && !optionsMatch) return false;
      }

      return true;
    });
  }, [mistakes, selectedSubject, activeTab, selectedExam, selectedType, searchQuery]);

  // Overall Statistics: dynamic based on current subject scope!
  const stats = useMemo(() => {
    const scopeMistakes =
      selectedSubject === "all"
        ? mistakes
        : mistakes.filter(
            (m) => (m.subject || inferSubject(m.examTitle, m.examId)) === selectedSubject
          );

    const total = scopeMistakes.length;
    const mastered = scopeMistakes.filter((m) => m.mastered).length;
    const unmastered = total - mastered;
    const rate = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return {
      total,
      mastered,
      unmastered,
      rate,
      scopeLabel: selectedSubject === "all" ? "全科" : selectedSubject,
    };
  }, [mistakes, selectedSubject]);

  // Check if there are unattempted/unanswered mistakes mistakenly recorded
  const hasUnansweredMistakes = useMemo(() => {
    return mistakes.some(
      (m) => !m.userAnswer || m.userAnswer === "未作答" || m.userAnswer.trim().length === 0
    );
  }, [mistakes]);

  // Toggle Mastered with instant reload
  const handleToggleMastered = (id: string) => {
    toggleMistakeMastered(id);
    loadData();
  };

  // Delete
  const handleDelete = (id: string) => {
    deleteMistakeItem(id);
    loadData();
    showToast("✅ 已从错题库中移除该题");
  };

  // Clear Mastered
  const handleClearMastered = () => {
    setConfirmModal({
      title: "清理已攻克题目",
      message: "确定清理所有已攻克（已掌握）的错题吗？清理后这些题目将从当前错题库中移除。",
      confirmText: "确认清理",
      isDanger: false,
      onConfirm: () => {
        clearMasteredMistakes();
        loadData();
        showToast("✅ 已成功清理所有已攻克的错题");
        setConfirmModal(null);
      },
    });
  };

  // Clear All
  const handleClearAll = () => {
    setConfirmModal({
      title: "清空整个错题库",
      message: "确定要彻底清空全局错题库吗？所有科目的错题记录与复习笔记都将被清除，此操作不可撤销！",
      confirmText: "确认彻底清空",
      isDanger: true,
      onConfirm: () => {
        clearAllMistakes();
        loadData();
        showToast("✅ 错题库已彻底清空");
        setConfirmModal(null);
      },
    });
  };

  // Clear Unanswered
  const handleClearUnanswered = () => {
    setConfirmModal({
      title: "清理未作答题目",
      message: "确定一键清理错题库中所有未作答的题目吗？真实错答的题目将完整保留不受影响。",
      confirmText: "一键清理未答题",
      isDanger: false,
      onConfirm: () => {
        clearUnansweredMistakes();
        loadData();
        showToast("✅ 已清理未作答题目");
        setConfirmModal(null);
      },
    });
  };

  // Save Note
  const handleSaveNote = (id: string) => {
    updateMistakeNote(id, noteText);
    setEditingNoteId(null);
    setNoteText("");
    loadData();
  };

  // Handle Ask AI
  const handleAskAi = async (item: MistakeItem, customPrompt?: string) => {
    const promptToSend = customPrompt !== undefined ? customPrompt : (aiPrompts[item.id] || "");
    setAiLoadingId(item.id);
    setExpandedAiIds((prev) => ({ ...prev, [item.id]: true }));

    try {
      const res = await fetch("/api/ai-explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: item.question,
          examId: item.examId,
          examTitle: item.examTitle,
          subject: item.subject || inferSubject(item.examTitle, item.examId),
          userAnswer: item.userAnswer || "未作答",
          correctAnswer: item.correctAnswer || item.question.officialAnswer,
          userPrompt: promptToSend,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取 AI 解析失败");

      if (data.explanation) {
        updateMistakeAiExplanation(item.id, data.explanation);
        loadData();
      }
    } catch (e: any) {
      alert("AI 解析请求失败: " + (e.message || "网络异常"));
    } finally {
      setAiLoadingId(null);
    }
  };

  // Copy AI Explanation
  const handleCopyAi = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // Append AI explanation to my notes
  const handleSaveAiToNote = (item: MistakeItem) => {
    if (!item.aiExplanation) return;
    const currentNote = item.notes || "";
    const newNote = currentNote
      ? `${currentNote}\n\n📌 【AI 核心考点点拨】：\n${item.aiExplanation}`
      : `📌 【AI 核心考点点拨】：\n${item.aiExplanation}`;
    updateMistakeNote(item.id, newNote);
    loadData();
    setSavedNoteSuccessId(item.id);
    setTimeout(() => setSavedNoteSuccessId(null), 2000);
  };

  // Launch Retest
  const handleStartRetest = () => {
    if (filteredMistakes.length === 0) return;

    const { classifyExamSubject, createNamespacedExamId } = require("@/utils/examSubject");
    const uniqueSubs = Array.from(
      new Set(filteredMistakes.map((m) => m.subject || inferSubject(m.examTitle, m.examId)))
    );
    const effectiveDisplaySub =
      selectedSubject !== "all"
        ? selectedSubject
        : uniqueSubs.length === 1
        ? uniqueSubs[0]
        : "";
    const retestSubject = classifyExamSubject(
      selectedSubject === "all" ? filteredMistakes[0]?.examId : selectedSubject,
      effectiveDisplaySub || filteredMistakes[0]?.examTitle
    );
    const retestExamId = createNamespacedExamId(retestSubject, "retest");
    const questions = filteredMistakes.map((m, idx) => ({
      ...m.question,
      number: idx + 1,
      officialAnswer: m.question.officialAnswer || m.correctAnswer || m.question.pairOfficialAnswers,
      // Single merged 2-point listening double-choice questions must not carry pairGroupId into standalone retest papers
      ...(m.question.type === "multiple_choice" && m.question.id?.includes("-pair-")
        ? { pairGroupId: undefined }
        : {}),
    }));

    const durationMinutes = Math.max(10, Math.ceil(questions.length * 2));

    const subjectLabel = effectiveDisplaySub ? `【${effectiveDisplaySub}】` : "";
    const exam: Exam = {
      id: retestExamId,
      subject: retestSubject,
      source: "uploaded",
      title: `${subjectLabel}错题专项重练卷（${questions.length}题）`,
      questions,
      duration: durationMinutes * 60,
      startTime: Date.now(),
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "in_progress",
      answerMode: "official",
      settings: {
        title: `${subjectLabel}错题专项重练卷`,
        questionCount: questions.length,
        durationMinutes,
        allowPrev: true,
        allowMark: true,
        autoSubmit: true,
        shuffleQuestions: false,
        shuffleOptions: false,
        answerMode: "official",
      },
    };

    saveActiveExam(exam);
    router.push(`/exam/${retestExamId}`);
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      <Header
        title="我的错题库"
        subtitle="智能学科分类 · 自动归档 · AI 智能名师深度答疑 · 多格式一键导出"
        rightElement={
          <div className="flex items-center gap-2">
            <ExportMistakesButton
              items={filteredMistakes}
              title={`错题复习本 - ${selectedSubject !== "all" ? selectedSubject : "全科"} (${filteredMistakes.length}题)`}
            />
          </div>
        }
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 pb-24">
        {/* Banner with Stats */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl mb-8 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur text-indigo-200 text-xs font-semibold mb-3 border border-white/10">
                <GraduationCap className="w-4 h-4 text-amber-400" />
                <span>靶向查漏补缺 · 分科目攻克薄弱盲区</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">全科错题全景归纳库</h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-xl leading-relaxed">
                支持按<strong>剑桥雅思、苏大858材料学、考研英语、考研政治、考研数学</strong>分科目精准检索。每道错题均支持<strong>🤖 询问 AI 深度解析</strong>、错因笔记归纳与 Word/PDF 原生排版一键导出。
              </p>
            </div>

            {/* Quick Stat Counter */}
            <div className="flex items-center gap-2 sm:gap-4 bg-white/10 backdrop-blur rounded-2xl p-3 sm:p-4 border border-white/10 flex-shrink-0 w-full sm:w-auto justify-around sm:justify-start">
              <div className="text-center px-1 sm:px-2">
                <div className="text-xl sm:text-3xl font-black text-red-400">{stats.unmastered}</div>
                <div className="text-[10px] sm:text-[11px] text-slate-300 font-medium">{stats.scopeLabel} · 待攻克</div>
              </div>
              <div className="w-px h-8 sm:h-10 bg-white/20" />
              <div className="text-center px-1 sm:px-2">
                <div className="text-xl sm:text-3xl font-black text-emerald-400">{stats.mastered}</div>
                <div className="text-[10px] sm:text-[11px] text-slate-300 font-medium">已攻克掌握</div>
              </div>
              <div className="w-px h-8 sm:h-10 bg-white/20" />
              <div className="text-center px-1 sm:px-2">
                <div className="text-xl sm:text-3xl font-black text-amber-400">{stats.rate}%</div>
                <div className="text-[10px] sm:text-[11px] text-slate-300 font-medium">{stats.scopeLabel} · 掌握率</div>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-6 mt-6 border-t border-white/15">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStartRetest}
                disabled={filteredMistakes.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition cursor-pointer disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>错题专项重练 ({filteredMistakes.length} 题)</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenBuilder()}
                disabled={mistakes.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer disabled:opacity-40"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>
                  {selectedMistakes.length > 0
                    ? `错题组卷 (已选 ${selectedMistakes.length} 题)`
                    : "错题组卷"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowEmptyVault(true);
                  setVaultExpanded(true);
                  setTimeout(() => {
                    document
                      .getElementById("composed-mistake-papers-vault")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 50);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-xs sm:text-sm transition cursor-pointer"
                title="查看并管理已生成保存的错题卷"
              >
                <FolderArchive className="w-4 h-4 text-emerald-300" />
                <span>错题组卷库 ({composedPapers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleStartAiTutor()}
                disabled={filteredMistakes.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-500/25 transition cursor-pointer disabled:opacity-40"
              >
                <Bot className="w-4 h-4 text-amber-300" />
                <span>AI 提问 ({stats.unmastered > 0 ? `${stats.unmastered}题待掌握` : `${filteredMistakes.length}题`})</span>
              </button>

              <ExportMistakesButton
                items={filteredMistakes}
                title={`考研错题复习本 - ${selectedSubject !== "all" ? selectedSubject : "全科"} (${filteredMistakes.length}题)`}
                variant="primary"
              />
            </div>

            <div className="flex items-center gap-2">
              {hasUnansweredMistakes && (
                <button
                  type="button"
                  onClick={handleClearUnanswered}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-300 hover:text-amber-200 hover:bg-amber-500/20 transition cursor-pointer"
                  title="一键清理历史模考中未作答而误记录的题目"
                >
                  清理未作答题目
                </button>
              )}
              {stats.mastered > 0 && (
                <button
                  type="button"
                  onClick={handleClearMastered}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  清理已攻克题目
                </button>
              )}
              {stats.total > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-300 hover:text-red-200 hover:bg-red-500/20 transition cursor-pointer"
                >
                  清空错题库
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated Storage Vault for Generated Mistake Papers */}
        {(composedPapers.length > 0 || showEmptyVault) && (
          <ComposedMistakePapersVault
            papers={composedPapers}
            expanded={vaultExpanded}
            onToggleExpand={() => setVaultExpanded((v) => !v)}
            onOpenBuilder={() => handleOpenBuilder("rule")}
            onDeletePaper={(paper) => {
              setConfirmModal({
                title: "删除错题组卷？",
                message: `确定删除《${paper.title}》吗？删除后该试卷及其做题进度将被移除，其中包含的 ${paper.questionCount} 道错题会自动释放回可组卷错题池。`,
                confirmText: "确定删除",
                isDanger: true,
                onConfirm: () => {
                  deleteRecentExam(paper.examId);
                  refreshComposedPapers();
                  showToast(`🗑️ 已删除《${paper.title}》，其题目已释放回错题组卷池`);
                },
              });
            }}
          />
        )}

        {/* Filters and Subject Navigation */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm mb-6 space-y-4">
          {/* Row 1: Subject Categories (科目分流) */}
          <div>
            <div className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>按科目分类快速筛选：</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0 flex-nowrap sm:flex-wrap -mx-1 px-1">
              {[
                { key: "all", label: "全部科目", icon: "📚", count: subjectStats.all },
                { key: "雅思听力", label: "雅思听力", icon: "🎧", count: subjectStats["雅思听力"] || 0 },
                { key: "雅思阅读", label: "雅思阅读", icon: "🌍", count: subjectStats["雅思阅读"] || 0 },
                { key: "858材料学", label: "苏大858材料学", icon: "🧪", count: subjectStats["858材料学"] || 0 },
                { key: "考研英语", label: "考研英语", icon: "🇬🇧", count: subjectStats["考研英语"] || 0 },
                { key: "考研政治", label: "考研政治", icon: "🚩", count: subjectStats["考研政治"] || 0 },
                { key: "考研数学", label: "考研数学", icon: "📐", count: subjectStats["考研数学"] || 0 },
                { key: "综合与其他", label: "综合与其他", icon: "📁", count: subjectStats["综合与其他"] || 0 },
              ].map((sub) => {
                const isSelected = selectedSubject === sub.key;
                return (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => {
                      setSelectedSubject(sub.key);
                      setSelectedExam("all");
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border shrink-0 ${
                      isSelected
                        ? "bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-500/20"
                        : "bg-slate-50 border-slate-200/90 text-slate-700 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                  >
                    <span>{sub.icon}</span>
                    <span>{sub.label}</span>
                    <span
                      className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] ${
                        isSelected ? "bg-white/20 text-white" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {sub.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-slate-100" />

          {/* Row 2: Status Tabs & Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Status Tabs */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => setActiveTab("unmastered")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "unmastered"
                    ? "bg-white text-red-600 shadow-sm font-extrabold"
                    : "hover:text-slate-900"
                }`}
              >
                待攻克 ({stats.unmastered})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("mastered")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "mastered"
                    ? "bg-white text-emerald-600 shadow-sm font-extrabold"
                    : "hover:text-slate-900"
                }`}
              >
                已攻克 ({stats.mastered})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === "all"
                    ? "bg-white text-blue-600 shadow-sm font-extrabold"
                    : "hover:text-slate-900"
                }`}
              >
                全部收录 ({stats.total})
              </button>
            </div>

            {/* Keyword Search */}
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索题干、选项、AI解析或笔记..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Row 3: Exam Dropdown & Type Dropdown */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>来源试卷：</span>
              <select
                value={selectedExam}
                onChange={(e) => setSelectedExam(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-[240px] truncate"
              >
                <option value="all">全部来源试卷 ({examTitles.length} 套)</option>
                {examTitles.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>题型：</span>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">全部题型</option>
                <option value="single">单选题</option>
                <option value="multi">多选题</option>
                <option value="fill">填空题</option>
                <option value="cloze">完形填空</option>
                <option value="part_b">新题型</option>
              </select>
            </div>

            {(selectedExam !== "all" || selectedType !== "all" || searchQuery || selectedSubject !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject("all");
                  setSelectedExam("all");
                  setSelectedType("all");
                  setSearchQuery("");
                }}
                className="text-xs text-blue-600 hover:text-blue-800 underline ml-auto cursor-pointer"
              >
                重置全部筛选
              </button>
            )}
          </div>
        </div>

        {/* Selection Toolbar for Paper Builder */}
        {isClientReady && filteredMistakes.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-2xs text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition cursor-pointer"
              >
                {filteredMistakes.every((m) => selectedIdSet.has(m.id)) ? (
                  <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>
                  {filteredMistakes.every((m) => selectedIdSet.has(m.id))
                    ? "取消全选当前列表"
                    : `全选当前列表 (${filteredMistakes.length}题)`}
                </span>
              </button>

              {selectedMistakes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 font-semibold transition cursor-pointer"
                >
                  清空已选 ({selectedMistakes.length})
                </button>
              )}
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                勾选错题卡片左上角复选框可定向自选组卷，或点击上方「错题组卷」按条件智能抽题
              </span>
            </div>

            {selectedMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => handleOpenBuilder("selected")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs transition cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>用已选 {selectedMistakes.length} 题组卷</span>
              </button>
            )}
          </div>
        )}

        {/* Mistakes List */}
        {!isClientReady ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            <span>正在加载并校验本地错题档案…</span>
          </div>
        ) : filteredMistakes.length > 0 ? (
          <div className="space-y-5">
            {filteredMistakes.map((item, index) => {
              const q = item.question;
              const isEditingNote = editingNoteId === item.id;
              const hasPassage = Boolean(q.passageContent);
              const isPassageExpanded = expandedPassageId === item.id;
              const isAiExpanded = expandedAiIds[item.id] || Boolean(item.aiExplanation);
              const isAiLoading = aiLoadingId === item.id;
              const currentSub = item.subject || inferSubject(item.examTitle, item.examId);
              const isChecked = selectedIdSet.has(item.id);

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border transition-all p-5 shadow-xs hover:shadow-md ${
                    isChecked
                      ? "border-indigo-400 ring-2 ring-indigo-500/20"
                      : item.mastered
                      ? "border-emerald-200/80 bg-emerald-50/10"
                      : "border-slate-200"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-3 mb-3 pb-3 border-b border-slate-100 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(item.id)}
                        aria-label={isChecked ? `取消选择错题 ${index + 1}` : `选择错题 ${index + 1} 用于组卷`}
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border transition cursor-pointer ${
                          isChecked
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-slate-50 border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500"
                        }`}
                        title={isChecked ? "取消勾选组卷" : "勾选加入自选组卷"}
                      >
                        {isChecked ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      </button>
                      <span className="font-mono text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/50">
                        错题 #{index + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                        {currentSub}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 max-w-sm truncate" title={item.examTitle}>
                        {item.examTitle}
                      </span>
                      {q.isCloze && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          完形填空
                        </span>
                      )}
                      {q.type === "single_choice" && !q.isCloze && !(q as any).isPartB && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                          单选题
                        </span>
                      )}
                      {q.type === "multiple_choice" && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                          多选题
                        </span>
                      )}
                      {q.type === "fill_in_blank" && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
                          填空题
                        </span>
                      )}
                      {(q as any).isPartB && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                          新题型
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Consecutive Correct badge */}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        <Flame className="w-3.5 h-3.5 text-orange-500" />
                        <span>连对: {item.consecutiveCorrect || 0}/3</span>
                      </span>

                      {/* AI Tutor Button */}
                      <button
                        type="button"
                        onClick={() => handleStartAiTutor(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition border border-indigo-200 cursor-pointer"
                        title="启动 AI 启发式私教提问"
                      >
                        <Bot className="w-3.5 h-3.5 text-indigo-600" />
                        <span>AI提问</span>
                      </button>

                      {/* Mastered Toggle */}
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          item.mastered
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                        }`}
                        title={item.mastered ? "已攻克，点击标记为未掌握" : "点击标记为已攻克"}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{item.mastered ? "已攻克" : "标为已攻克"}</span>
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-300 hover:text-red-600 transition rounded hover:bg-red-50 cursor-pointer"
                        title="从错题库删除此题"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Passage / Listening Audio & Transcript Toggle if exists */}
                  {(() => {
                    const cardAudioUrl = inferIeltsListeningAudioUrl({
                      audioUrl: q.audioUrl,
                      passageId: q.passageId,
                      passageTitle: q.passageTitle,
                      questionId: q.id,
                      examId: item.examId,
                      explanation: q.explanation,
                    });
                    const isListeningCard =
                      currentSub === "雅思听力" ||
                      isIeltsListeningPassage(q.passageId, q.passageTitle, cardAudioUrl);
                    if (!hasPassage && !cardAudioUrl) return null;
                    return (
                      <div className="mb-3 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {hasPassage && (
                            <button
                              type="button"
                              onClick={() => setExpandedPassageId(isPassageExpanded ? null : item.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
                            >
                              {isListeningCard ? (
                                <Headphones className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <BookOpen className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isListeningCard
                                  ? `${q.passageTitle || "听力原文"} · 点击展开听力原文`
                                  : q.passageTitle || "查看对应长文篇章"}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isPassageExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                        {cardAudioUrl && (
                          <audio
                            controls
                            preload="none"
                            src={cardAudioUrl}
                            className="w-full max-w-md h-9 rounded-lg"
                          />
                        )}
                        {hasPassage && isPassageExpanded && (
                          <div className="mt-2 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed max-h-80 overflow-y-auto whitespace-pre-wrap font-serif">
                            {q.passageContent}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Local Cloze / Part B Context Snippet + Question Stem */}
                  {(() => {
                    const p = q.passageContent || "";
                    let localSnippet: string | null = null;
                    if (
                      p &&
                      q.number &&
                      (q.isCloze ||
                        q.content.trim().length < 40 ||
                        /Blank\s*\d+|填入第\s*\d+\s*空|^\s*\[\s*\d+\s*\]/i.test(q.content))
                    ) {
                      const n = q.number;
                      const pats = [
                        new RegExp(`\\[\\s*${n}\\s*\\]`),
                        new RegExp(`_{2,}\\s*${n}\\s*_{2,}`),
                        new RegExp(`\\(\\s*${n}\\s*\\)`),
                      ];
                      for (const pat of pats) {
                        const m = p.match(pat);
                        if (m && typeof m.index === "number") {
                          const idx = m.index;
                          let start = 0;
                          for (let i = idx - 1; i >= Math.max(0, idx - 260); i--) {
                            if (p[i] === "." || p[i] === "!" || p[i] === "?" || p[i] === "\n") {
                              start = i + 1;
                              break;
                            }
                          }
                          let winStart = Math.max(start, idx - 180);
                          if (winStart > start && !/\s/.test(p[winStart - 1])) {
                            const nextSpace = p.indexOf(" ", winStart);
                            if (nextSpace !== -1 && nextSpace < idx) {
                              winStart = nextSpace + 1;
                            }
                          }
                          let end = p.indexOf(".", idx + m[0].length);
                          if (end === -1 || end - idx > 220) {
                            end = Math.min(p.length, idx + 180);
                            if (end < p.length && !/\s/.test(p[end])) {
                              const nextSpace = p.indexOf(" ", end);
                              if (nextSpace !== -1 && nextSpace - end < 24) end = nextSpace;
                            }
                          } else {
                            end += 1;
                          }
                          const prefix = winStart > start ? "…" : "";
                          const suffix = end < p.length && !/[.!?。！？]$/.test(p.slice(winStart, end).trim()) ? "…" : "";
                          const seg = p.slice(winStart, end).replace(/\s+/g, " ").trim();
                          if (seg.length > 10 && seg.includes(String(n))) {
                            localSnippet = `${prefix}${seg}${suffix}`;
                            break;
                          }
                        }
                      }
                    }
                    return localSnippet ? (
                      <div className="mb-2.5 px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs text-slate-700 leading-relaxed">
                        <span className="font-bold text-sky-800 mr-1.5">空格前后语境：</span>
                        <span>{localSnippet}</span>
                      </div>
                    ) : null;
                  })()}
                  <div className="text-sm font-bold text-slate-900 leading-relaxed mb-3">
                    <MathText content={q.content} />
                  </div>

                  {/* Options List */}
                  {q.options && Object.keys(q.options).length > 0 && (
                    <div className="grid grid-cols-1 auto-rows-fr gap-1.5 mb-4">
                      {Object.entries(q.options).map(([key, value]) => {
                        const isUserAnswer = item.userAnswer?.includes(key);
                        const isCorrectAnswer = item.correctAnswer?.includes(key);

                        let borderClass = "border-slate-200 bg-white text-slate-700";
                        if (isCorrectAnswer) {
                          borderClass = "border-emerald-300 bg-emerald-50/80 text-emerald-900 font-semibold";
                        } else if (isUserAnswer) {
                          borderClass = "border-red-300 bg-red-50/80 text-red-900 line-through";
                        }

                        return (
                          <div
                            key={key}
                            className={`flex items-center gap-2.5 p-2.5 min-h-[44px] h-full rounded-xl border text-xs transition ${borderClass}`}
                          >
                            <span className="w-6 h-6 inline-flex items-center justify-center font-bold font-mono rounded-full bg-black/5 flex-shrink-0">
                              {key}
                            </span>
                            <div className="flex-1 min-w-0 leading-relaxed">
                              {/^Paragraph\s*\/\s*Subheading\s*[A-G]$/i.test(String(value || "").trim()) ? (
                                <span className="text-slate-400 italic">
                                  选项 {key} 原文段落文本待补充（请展开上方阅读材料对照 [A-G] 段落核对）
                                </span>
                              ) : (
                                <MathText content={value} />
                              )}
                            </div>
                            {isCorrectAnswer && (
                              <span className="text-[10px] font-bold text-emerald-600 px-1.5 py-0.5 rounded bg-emerald-100 flex-shrink-0 whitespace-nowrap">
                                正确答案
                              </span>
                            )}
                            {isUserAnswer && !isCorrectAnswer && (
                              <span className="text-[10px] font-bold text-red-600 px-1.5 py-0.5 rounded bg-red-100 flex-shrink-0 whitespace-nowrap">
                                你的选择
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Answers & Standard Explanation */}
                  <div className="p-3 bg-slate-50 border-l-4 border-blue-500 rounded-r-xl text-xs text-slate-700 mb-3 space-y-1">
                    <div className="flex items-center gap-4 flex-wrap">
                      <div>
                        <strong className="text-red-600">你的作答：</strong>
                        <span className="font-mono font-bold text-red-700">{item.userAnswer || "未作答"}</span>
                      </div>
                      <div>
                        <strong className="text-emerald-600">正确答案：</strong>
                        <span className="font-mono font-bold text-emerald-700">{item.correctAnswer || "详见解析"}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 ml-auto">
                        做错于: {new Date(item.recordedAt).toLocaleString()}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 mt-2 text-slate-600 leading-relaxed">
                      {q.explanation && q.explanation.trim().length > 0 ? (
                        <>
                          <strong className="text-slate-800">【官方深度解析】：</strong>
                          <MathText
                            content={q.explanation
                              .replace(/[：:]\s*详见解析说明/g, "")
                              .replace(
                                /^【标准答案】[：:\s]*(?=\n|$)/m,
                                `【标准答案】${item.correctAnswer || q.officialAnswer || "详见题库"}`
                              )
                              .replace(/【(参考|标准)答案】[：:\s]+([A-G]+)/g, "【$1答案】$2")
                              .replace(/【核心考点】[：:\s]+/g, "【核心考点】")
                              .replace(/【逐项深度辨析】\s+-\s*/g, "【逐项深度辨析】\n- ")}
                          />
                        </>
                      ) : (
                        <div className="text-slate-500">
                          <strong className="text-slate-700">【暂无官方文字解析】：</strong>
                          <span>
                            参考答案为 <strong className="text-emerald-700">{item.correctAnswer || q.officialAnswer || "详见题库"}</strong>。
                            {q.passageContent
                              ? "可展开上方「所属英文原文阅读材料」核对上下文，或点击下方「AI 智能名师深度答疑」获取本题专属解析。"
                              : "可点击下方「AI 智能名师深度答疑」获取本题专属解析。"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* AI 智能导师深度解析板块 (Ask AI Feature) */}
                  <div className="mb-3 rounded-xl border border-purple-200/80 bg-gradient-to-br from-purple-50/50 via-white to-indigo-50/30 p-3.5">
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <div className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-xs">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs font-extrabold text-purple-900">
                          AI 智能名师深度答疑
                        </span>
                        {item.aiExplanation && (
                          <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">
                            已解析
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAiIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-purple-600" />
                          <span>{isAiExpanded ? "收起 AI 答疑" : "展开 / 询问 AI 解析"}</span>
                          <ChevronDown
                            className={`w-3 h-3 transition-transform ${isAiExpanded ? "rotate-180" : ""}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Expanded AI Panel */}
                    {isAiExpanded && (
                      <div className="mt-3 pt-3 border-t border-purple-100 space-y-3">
                        {/* Quick Prompt Chips */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-slate-500 font-medium">一键向 AI 提问：</span>
                          <button
                            type="button"
                            onClick={() => handleAskAi(item, "请深入剖析本题涉及的核心考点与正确选项的深层逻辑")}
                            disabled={isAiLoading}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100/70 hover:bg-purple-200 text-purple-800 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                          >
                            <Lightbulb className="w-3 h-3 text-purple-600" />
                            <span>核心考点剖析</span>
                          </button>
                          {item.userAnswer && item.userAnswer !== "未作答" && (() => {
                            const uKeys = Array.from(new Set((item.userAnswer || "").toUpperCase().replace(/[^A-E]/g, "").split("")));
                            const cKeys = Array.from(new Set((item.correctAnswer || "").toUpperCase().replace(/[^A-E]/g, "").split("")));
                            const isPureSubset = uKeys.length > 0 && uKeys.length < cKeys.length && uKeys.every((k) => cKeys.includes(k));
                            const missedLetters = cKeys.filter((k) => !uKeys.includes(k));

                            if (isPureSubset) {
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAskAi(
                                      item,
                                      `我当时选了【${item.userAnswer}】，未选任何错误项，但遗漏了正确选项【${missedLetters.join("、")}】。请重点诊断我漏选的原因，以及多选审题要点。`
                                    )
                                  }
                                  disabled={isAiLoading}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100/70 hover:bg-amber-200 text-amber-800 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                                >
                                  <span>⚠️ 诊断多选漏选【{missedLetters.join("、")}】与考点</span>
                                </button>
                              );
                            }

                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAskAi(
                                    item,
                                    `我当时选了【${item.userAnswer}】，请详细指出我为什么会选错，这个干扰项的命题陷阱在哪里？`
                                  )
                                }
                                disabled={isAiLoading}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100/70 hover:bg-red-200 text-red-800 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                              >
                                <span>❌ 诊断为何选【{item.userAnswer}】错误</span>
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => handleAskAi(item, "请传授考场上快速秒杀此类题型的技巧或避坑口诀")}
                            disabled={isAiLoading}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100/70 hover:bg-amber-200 text-amber-800 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                          >
                            <span>🎯 考场秒杀与避坑技巧</span>
                          </button>
                        </div>

                        {/* Custom Input */}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={aiPrompts[item.id] || ""}
                            onChange={(e) =>
                              setAiPrompts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="输入你的专项疑问（例如：请对比选项B和D的区别、或某步公式怎么来的）..."
                            className="flex-1 px-3 py-1.5 bg-white border border-purple-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !isAiLoading) {
                                handleAskAi(item);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleAskAi(item)}
                            disabled={isAiLoading}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 flex-shrink-0"
                          >
                            {isAiLoading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>AI 正在分析...</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" />
                                <span>提问 AI</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Display Generated AI Explanation */}
                        {isAiLoading && (
                          <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-200 flex items-center justify-center gap-2 text-xs text-purple-800 font-medium">
                            <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                            <span>AI 智能导师正在深入推演题干、选项逻辑与命题陷阱，请稍候...</span>
                          </div>
                        )}

                        {!isAiLoading && item.aiExplanation && (
                          <div className="p-3.5 rounded-xl bg-white border border-purple-200/90 text-xs text-slate-800 space-y-2 shadow-xs">
                            <div className="flex items-center justify-between pb-2 border-b border-purple-100 flex-wrap gap-2">
                              <span className="font-bold text-purple-900 flex items-center gap-1 text-[11px]">
                                <Sparkles className="w-3 h-3 text-purple-600" />
                                <span>AI 名师专项解答</span>
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveAiToNote(item)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition cursor-pointer"
                                  title="将 AI 的精辟剖析自动存入本题的错因笔记中"
                                >
                                  {savedNoteSuccessId === item.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span className="text-emerald-700">已存入笔记</span>
                                    </>
                                  ) : (
                                    <>
                                      <BookmarkPlus className="w-3 h-3" />
                                      <span>一键存入我的笔记</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyAi(item.id, item.aiExplanation!)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                                >
                                  {copiedId === item.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>已复制</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>复制解析</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="leading-relaxed font-sans text-slate-700 whitespace-pre-wrap">
                              <MathText content={item.aiExplanation} />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* User Note Section */}
                  <div className="pt-2 border-t border-slate-100">
                    {isEditingNote ? (
                      <div className="space-y-2">
                        <textarea
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="写下你的错因反思、考点笔记或盲区归纳..."
                          className="w-full p-2.5 bg-amber-50/50 border border-amber-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          rows={3}
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-3 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNote(item.id)}
                            className="px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                          >
                            保存笔记
                          </button>
                        </div>
                      </div>
                    ) : item.notes ? (
                      <div
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteText(item.notes || "");
                        }}
                        className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer hover:bg-amber-100/60 transition group flex items-start justify-between gap-2"
                        title="点击编辑笔记"
                      >
                        <div className="leading-relaxed whitespace-pre-wrap">
                          <strong className="text-amber-800">【错因笔记】：</strong>
                          <MathText content={item.notes} />
                        </div>
                        <Edit3 className="w-3.5 h-3.5 text-amber-600 opacity-60 group-hover:opacity-100 flex-shrink-0 mt-0.5" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteText("");
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-amber-700 transition cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>添加错因反思笔记</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
              <BookX className="w-8 h-8 opacity-60" />
            </div>
            <h3 className="text-base font-bold text-slate-700 mb-1">
              {mistakes.length === 0 ? "暂无错题记录" : "当前筛选条件下无匹配错题"}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mb-6">
              {mistakes.length === 0
                ? "平时模考或真题交卷后，做错与未作答的题目会自动在此归类收录，方便你靶向突击提分！"
                : "你可以调整上方科目筛选或重置筛选条件查看其他错题。"}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition"
            >
              <span>前往首页挑选试卷开练</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </main>

      {/* Socratic AI Tutor Modal */}
      <AiTutorModal
        isOpen={tutorOpen}
        onClose={() => setTutorOpen(false)}
        question={tutorItem?.question || null}
        subject={tutorItem?.subject || (tutorItem ? inferSubject(tutorItem.examTitle, tutorItem.examId) : "考研科目")}
        examTitle={tutorItem?.examTitle}
        setId={tutorItem?.examId}
        onNextQuestion={handleNextTutorQuestion}
        fromMistakes={true}
      />

      {/* Custom Paper Builder Modal */}
      <MistakePaperBuilderModal
        isOpen={builderOpen}
        onClose={() => setBuilderOpen(false)}
        allMistakes={mistakes}
        filteredMistakes={filteredMistakes}
        selectedMistakes={selectedMistakes}
        initialSubject={selectedSubject}
        initialSource={builderSource}
        onExamCreated={(exam, action) => {
          refreshComposedPapers();
          setVaultExpanded(true);
          if (action === "save_and_next") {
            showToast(`✅ 已存入上方「我的错题组卷库」：《${exam.title}》，可继续组下一套`);
            return;
          }
          setBuilderOpen(false);
          if (action === "start") {
            router.push(`/exam/${exam.id}`);
          } else {
            showToast(`✅ 已组卷《${exam.title}》并存入「我的错题组卷库」`);
          }
        }}
      />

      {/* Custom Confirmation Modal (Replaces blocked window.confirm) */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                  confirmModal.isDanger
                    ? "bg-red-100 text-red-600"
                    : "bg-blue-100 text-blue-600"
                }`}
              >
                {confirmModal.isDanger ? (
                  <Trash2 className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {confirmModal.title}
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmModal.message}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmModal.onConfirm;
                  setConfirmModal(null);
                  fn();
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm cursor-pointer ${
                  confirmModal.isDanger
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {confirmModal.confirmText || "确定"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-slate-900/90 backdrop-blur-md text-white text-xs font-semibold rounded-2xl shadow-2xl border border-slate-700/60 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
