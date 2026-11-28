"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Question } from "@/types/question";
import { loadStoredAiConfig, saveStoredAiConfig, AI_PROVIDER_PRESETS, AiProvider } from "@/types/aiConfig";
import MathText from "@/utils/katexRenderer";
import {
  recordQuestionAttempt,
  getQuestionProgress,
  UserQuestionProgress,
} from "@/utils/userProgress";
import {
  Bot,
  Send,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Award,
  Sparkles,
  Settings,
  HelpCircle,
  ArrowRight,
  BookOpen,
  RotateCcw,
  Key,
} from "lucide-react";

interface AiTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: Question | null;
  subject?: string;
  examTitle?: string;
  setId?: string;
  onNextQuestion?: () => void;
  fromMistakes?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  time: number;
}

export default function AiTutorModal({
  isOpen,
  onClose,
  question,
  subject = "考研科目",
  examTitle = "",
  setId = "",
  onNextQuestion,
  fromMistakes = false,
}: AiTutorModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasConfig, setHasConfig] = useState(true);
  const [isSimulated, setIsSimulated] = useState(false);
  const [progress, setProgress] = useState<UserQuestionProgress | null>(null);
  const [consecutiveCount, setConsecutiveCount] = useState<number>(0);
  const [masteredAlert, setMasteredAlert] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  // Quick inline API key configuration states
  const [quickKey, setQuickKey] = useState("");
  const [quickProvider, setQuickProvider] = useState<AiProvider>("deepseek");

  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !question) return;

    // Check if AI API is configured
    const aiConfig = loadStoredAiConfig();
    const hasKey = Boolean(aiConfig.apiKey?.trim() || process.env.NEXT_PUBLIC_HAS_SERVER_KEY);

    setHasConfig(hasKey);
    setIsSimulated(!hasKey);

    // Load progress
    const p = getQuestionProgress(question.id);
    setProgress(p);
    setConsecutiveCount(p?.consecutiveCorrect || 0);
    setMasteredAlert(false);

    // Initialize chat session (works both with key and offline fallback)
    initTutorChat(question, aiConfig);
  }, [isOpen, question?.id]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const showToast = (msg: string) => {
    setToastText(msg);
    setTimeout(() => setToastText(null), 3000);
  };

  const initTutorChat = async (q: Question, aiConfig: any) => {
    setLoading(true);
    setMessages([]);
    try {
      const res = await fetch("/api/ai-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          subject: subject || q.subject || "考研专业课与公共课",
          action: "init",
          userConfig: aiConfig,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.needConfig) {
          setHasConfig(false);
        } else {
          setMessages([
            {
              id: "err-1",
              role: "assistant",
              content: `⚠️ ${data.error || "初始化 AI 导师失败，请检查模型接口或网络连接。"}`,
              time: Date.now(),
            },
          ]);
        }
        return;
      }

      if (data.isSimulated) {
        setIsSimulated(true);
      }

      setMessages([
        {
          id: `ai-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          time: Date.now(),
        },
      ]);
    } catch (e: any) {
      setMessages([
        {
          id: "err-network",
          role: "assistant",
          content: `⚠️ 网络请求失败：${e.message || "请稍后重试"}`,
          time: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveQuickKey = () => {
    if (!quickKey.trim()) return;
    const preset = AI_PROVIDER_PRESETS[quickProvider] || AI_PROVIDER_PRESETS.deepseek;
    const newConfig = {
      enabled: true,
      provider: quickProvider,
      apiKey: quickKey.trim(),
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
    };
    saveStoredAiConfig(newConfig);
    setHasConfig(true);
    setIsSimulated(false);
    showToast("🎉 API 密钥保存成功，已切换为真实大模型！");
    if (question) {
      initTutorChat(question, newConfig);
    }
  };

  const handleUseOfflineMode = () => {
    setHasConfig(true);
    setIsSimulated(true);
    showToast("💡 已进入内置智能名师启发模式");
    if (question) {
      const currentConfig = loadStoredAiConfig();
      initTutorChat(question, currentConfig);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || loading || !question) return;

    const userText = inputMessage.trim();
    setInputMessage("");

    const newMessages: ChatMessage[] = [
      ...messages,
      {
        id: `user-${Date.now()}`,
        role: "user",
        content: userText,
        time: Date.now(),
      },
    ];
    setMessages(newMessages);
    setLoading(true);

    try {
      const aiConfig = loadStoredAiConfig();
      const res = await fetch("/api/ai-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          subject: subject || question.subject,
          userAnswer: userText,
          // Exclude assistant error messages from sending to API
          messages: newMessages
            .filter((m) => !m.content.startsWith("⚠️"))
            .map((m) => ({ role: m.role, content: m.content })),
          action: "evaluate",
          userConfig: aiConfig,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: `⚠️ ${data.error || "评估失败，请稍后重试"}`,
            time: Date.now(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          time: Date.now(),
        },
      ]);

      // If AI determined answer correctness, update userProgress!
      if (data.isCorrect !== null && data.isCorrect !== undefined) {
        const updated = recordQuestionAttempt({
          questionId: question.id,
          isCorrect: Boolean(data.isCorrect),
          answer: userText,
          subject: subject || question.subject || "考研科目",
          setId: setId || question.id.split("-q")[0] || "custom",
          question,
          examTitle,
          isTutorPractice: true,
        });

        setProgress(updated);
        setConsecutiveCount(updated.consecutiveCorrect);

        if (updated.consecutiveCorrect >= 3) {
          setMasteredAlert(true);
        }
      }
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ 通信异常：${e.message || "请稍后重试"}`,
          time: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleRestartQuestion = () => {
    if (!question) return;
    const aiConfig = loadStoredAiConfig();
    initTutorChat(question, aiConfig);
  };

  const handleNext = () => {
    if (onNextQuestion) {
      onNextQuestion();
    } else if (question) {
      handleRestartQuestion();
    }
  };

  const isMistakeMode = fromMistakes || progress?.status === "WRONG";

  if (!isOpen || !question) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[92vh] max-h-[860px] flex flex-col overflow-hidden border border-slate-200 relative"
      >
        {/* Toast */}
        {toastText && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg border border-slate-700 animate-in fade-in slide-in-from-top-2 duration-150">
            {toastText}
          </div>
        )}

        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 text-white flex items-center justify-between shadow-sm shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white border border-white/20">
              <Bot className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm sm:text-base font-bold tracking-tight">
                  {isMistakeMode ? "AI 启发式私教 · 错题专项强化" : "AI 启发式私教 · 研思点拨"}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 text-white">
                  {subject || "考研"}
                </span>
                {isSimulated && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-300/30">
                    智能离线启发模式
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-100/90 hidden sm:block">
                {isMistakeMode
                  ? "苏格拉底循序启发 ｜ 错题连对 3 次彻底攻克并移出错题库"
                  : "苏格拉底循序启发 ｜ 不直接透露答案 ｜ 点拨解题关键卡点"}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2.5">
            {/* Consecutive correct badge (only in mistake mode) */}
            {isMistakeMode && (
              <div className="flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-white/15 border border-white/20 text-xs font-bold">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span className="hidden sm:inline">错题连对：</span>
                <span className={consecutiveCount >= 3 ? "text-emerald-300" : "text-amber-300"}>
                  {consecutiveCount} / 3 次
                </span>
              </div>
            )}

            <button
              onClick={onClose}
              className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Not Configured Alert (with Quick Inline Form) */}
        {!hasConfig ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center bg-slate-50 overflow-y-auto">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-3">
              <Key className="w-7 h-7" />
            </div>
            <h4 className="text-base sm:text-lg font-bold text-slate-800 mb-1.5">配置 AI 接口以启用云端大模型私教</h4>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mb-5 leading-relaxed">
              AI 私教支持 Google Antigravity、DeepSeek、OpenAI 等大模型接口。您可在此直接填入 Key，或直接进入内置启发模式体验！
            </p>

            {/* Quick Key Card */}
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-4 shadow-sm mb-5 text-left">
              <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>快速连线（即存即用）：</span>
              </div>
              <div className="flex gap-2 mb-2.5">
                <select
                  value={quickProvider}
                  onChange={(e) => setQuickProvider(e.target.value as AiProvider)}
                  className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="deepseek">DeepSeek (强烈推荐)</option>
                  <option value="antigravity">Google Antigravity (Gemini)</option>
                  <option value="openai">OpenAI (GPT-4o-mini)</option>
                  <option value="qwen">阿里通义千问 (Qwen)</option>
                </select>
                <input
                  type="password"
                  value={quickKey}
                  onChange={(e) => setQuickKey(e.target.value)}
                  placeholder="在此粘贴 API Key (如 sk-...)"
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-slate-50"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveQuickKey}
                disabled={!quickKey.trim()}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
              >
                保存并连接 AI 私教
              </button>
            </div>

            <div className="flex items-center gap-3 flex-wrap justify-center">
              <button
                type="button"
                onClick={handleUseOfflineMode}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-medium text-xs shadow transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>直接使用内置智能名师模式</span>
              </button>

              <Link
                href="/settings"
                onClick={onClose}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                <span>系统设置中心</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-slate-50/50">
            {/* Left Column: Question Card & Passage if any */}
            <div className="w-full md:w-5/12 border-b md:border-b-0 md:border-r border-slate-200 bg-white p-4 sm:p-5 overflow-y-auto flex flex-col shrink-0">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  <span>复习题源信息</span>
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {question.questionType || (question.type === "multiple_choice" ? "多选题" : question.type === "fill_in_blank" ? "填空题" : question.isCloze ? "完形填空" : "单选题")}
                </span>
              </div>

              {/* Passage if present */}
              {question.passageContent && (
                <div className="mb-4 p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 text-xs leading-relaxed text-slate-700 max-h-48 overflow-y-auto">
                  <div className="font-bold text-blue-900 mb-1">
                    📖 文章精读：{question.passageTitle || "Passage"}
                  </div>
                  <div className="whitespace-pre-wrap font-serif">{question.passageContent}</div>
                </div>
              )}

              {/* Question stem */}
              <div className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed mb-4">
                <MathText text={question.content} />
              </div>

              {/* Options if choice */}
              {question.options && Object.keys(question.options).length > 0 && (
                <div className="space-y-2 mb-4">
                  {Object.entries(question.options).map(([optKey, optVal]) => (
                    <div
                      key={optKey}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-700 flex items-start space-x-2"
                    >
                      <span className="w-5 h-5 rounded-full bg-white border border-slate-300 font-bold flex items-center justify-center shrink-0 text-slate-600">
                        {optKey}
                      </span>
                      <div className="flex-1 pt-0.5">
                        <MathText text={optVal || ""} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Mastered Status Notification */}
              {isMistakeMode && masteredAlert && (
                <div className="mt-auto p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                  <div className="flex items-center space-x-1.5 font-bold text-sm mb-1 text-emerald-700">
                    <Award className="w-4 h-4 text-emerald-600" />
                    <span>恭喜！连续 3 次答对，已完全掌握！</span>
                  </div>
                  <p className="text-emerald-600/90 leading-relaxed mb-2">
                    该题已自动从待强化错题库移出。继续保持，冲刺高分！
                  </p>
                  <button
                    onClick={handleNext}
                    className="w-full py-2 bg-emerald-600 text-white rounded-lg font-bold text-xs hover:bg-emerald-700 transition-colors flex items-center justify-center space-x-1 shadow-sm cursor-pointer"
                  >
                    <span>抽下一道错题</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Socratic Chat */}
            <div className="flex-1 flex flex-col h-full bg-slate-50/70 overflow-hidden">
              {/* Chat Message List */}
              <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-start space-x-3 ${
                      m.role === "user" ? "flex-row-reverse space-x-reverse" : ""
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 text-xs shadow-sm ${
                        m.role === "user"
                          ? "bg-blue-600 text-white font-bold"
                          : "bg-gradient-to-tr from-indigo-600 to-blue-600 text-white"
                      }`}
                    >
                      {m.role === "user" ? "我" : <Bot className="w-4 h-4 text-amber-200" />}
                    </div>

                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm shadow-sm ${
                        m.role === "user"
                          ? "bg-blue-600 text-white rounded-tr-none"
                          : "bg-white text-slate-800 rounded-tl-none border border-slate-200/80 leading-relaxed whitespace-pre-wrap"
                      }`}
                    >
                      <MathText text={m.content} />
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="flex items-center space-x-2 text-slate-400 text-xs p-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>AI 导师正在思考启发式提问与点拨...</span>
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Chat Input Bar */}
              <div className="p-3.5 sm:p-4 bg-white border-t border-slate-200 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center space-x-2"
                >
                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder={
                      question.type === "multiple_choice"
                        ? "输入你的选项（如 ABC，顺序与分隔符不限）或解题思路"
                        : "输入你的答案或思路（如选B，理由是...）"
                    }
                    disabled={loading}
                    className="flex-1 px-4 py-2.5 sm:py-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-slate-50/50"
                  />
                  <button
                    type="submit"
                    disabled={loading || !inputMessage.trim()}
                    className="px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-blue-500/20 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <span>提交</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <div className="flex items-center gap-2">
                    <span>💡 独立作答，哪怕只给出大致思路也会获得精准反馈</span>
                    <button
                      type="button"
                      onClick={handleRestartQuestion}
                      title="重置当前题目问答"
                      className="text-slate-400 hover:text-indigo-600 flex items-center gap-0.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>重问</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="text-blue-600 hover:text-blue-700 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <span>跳过/换一题</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
