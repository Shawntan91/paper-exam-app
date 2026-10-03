"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Question } from "@/types/question";
import { loadStoredAiConfig } from "@/types/aiConfig";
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
} from "lucide-react";

interface AiTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: Question | null;
  subject?: string;
  examTitle?: string;
  setId?: string;
  onNextQuestion?: () => void;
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
}: AiTutorModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasConfig, setHasConfig] = useState(true);
  const [progress, setProgress] = useState<UserQuestionProgress | null>(null);
  const [consecutiveCount, setConsecutiveCount] = useState<number>(0);
  const [masteredAlert, setMasteredAlert] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !question) return;

    // Check if AI API is configured
    const aiConfig = loadStoredAiConfig();
    if (!aiConfig.apiKey && !process.env.NEXT_PUBLIC_HAS_SERVER_KEY) {
      setHasConfig(false);
      return;
    }
    setHasConfig(true);

    // Load progress
    const p = getQuestionProgress(question.id);
    setProgress(p);
    setConsecutiveCount(p?.consecutiveCorrect || 0);
    setMasteredAlert(false);

    // Initialize chat session
    initTutorChat(question, aiConfig);
  }, [isOpen, question?.id]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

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
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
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

  if (!isOpen || !question) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[90vh] max-h-[850px] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 text-white flex items-center justify-between shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white border border-white/20">
              <Bot className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold tracking-tight">AI 启发式私教 · 错题专项强化</h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/20 text-white">
                  {subject || "考研"}
                </span>
              </div>
              <p className="text-xs text-blue-100/90 mt-0.5">
                苏格拉底循序问答 ｜ 不直接透露答案 ｜ 启发思维 ｜ 连对3次方为掌握
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {/* Consecutive correct badge */}
            <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/15 border border-white/20 text-xs font-bold">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>连续答对：</span>
              <span className={`text-sm ${consecutiveCount >= 3 ? "text-green-300" : "text-amber-300"}`}>
                {consecutiveCount} / 3 次
              </span>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Not Configured Alert */}
        {!hasConfig ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-4">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-bold text-slate-800 mb-2">尚未配置 AI API 接口</h4>
            <p className="text-sm text-slate-600 max-w-md mb-6 leading-relaxed">
              根据系统设计，AI 私教提问功能需要使用您自己配置的大模型 API（支持 Google Antigravity、DeepSeek、OpenAI、通义千问等）。
            </p>
            <div className="flex items-center space-x-4">
              <Link
                href="/settings"
                onClick={onClose}
                className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-medium text-sm hover:bg-blue-700 shadow-md shadow-blue-500/20 transition-all"
              >
                <Settings className="w-4 h-4" />
                <span>立即前往设置配置 API</span>
              </Link>
              <button
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-medium text-sm hover:bg-slate-100 transition-colors"
              >
                取消
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-slate-50/50">
            {/* Left Column: Question Card & Passage if any */}
            <div className="w-full md:w-5/12 border-b md:border-b-0 md:border-r border-slate-200 bg-white p-5 overflow-y-auto flex flex-col">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  <span>复习题源信息</span>
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {question.questionType || (question.type === "fill_in_blank" ? "填空题" : "单选题")}
                </span>
              </div>

              {/* Passage if present */}
              {question.passageContent && (
                <div className="mb-4 p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 text-xs leading-relaxed text-slate-700 max-h-48 overflow-y-auto">
                  <div className="font-bold text-blue-900 mb-1">
                    📖 文章精读：{question.passageTitle || "Passage"}
                  </div>
                  <div className="whitespace-pre-wrap">{question.passageContent}</div>
                </div>
              )}

              {/* Question stem */}
              <div className="text-sm font-semibold text-slate-800 leading-relaxed mb-4">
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
              {masteredAlert && (
                <div className="mt-auto p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                  <div className="flex items-center space-x-1.5 font-bold text-sm mb-1 text-emerald-700">
                    <Award className="w-4 h-4 text-emerald-600" />
                    <span>恭喜！连续 3 次答对，已完全掌握！</span>
                  </div>
                  <p className="text-emerald-600/90 leading-relaxed mb-2">
                    该题已自动从待强化错题库移出。继续保持，冲刺高分！
                  </p>
                  {onNextQuestion && (
                    <button
                      onClick={onNextQuestion}
                      className="w-full py-2 bg-emerald-600 text-white rounded-lg font-bold text-xs hover:bg-emerald-700 transition-colors flex items-center justify-center space-x-1 shadow-sm"
                    >
                      <span>抽下一道错题</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Socratic Chat */}
            <div className="flex-1 flex flex-col h-full bg-slate-50/70">
              {/* Chat Message List */}
              <div className="flex-1 p-4 md:p-6 overflow-y-auto space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-start space-x-3 ${
                      m.role === "user" ? "flex-row-reverse space-x-reverse" : ""
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs shadow-sm ${
                        m.role === "user"
                          ? "bg-blue-600 text-white font-bold"
                          : "bg-gradient-to-tr from-indigo-600 to-blue-600 text-white"
                      }`}
                    >
                      {m.role === "user" ? "我" : <Bot className="w-4 h-4 text-amber-200" />}
                    </div>

                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                        m.role === "user"
                          ? "bg-blue-600 text-white rounded-tr-none"
                          : "bg-white text-slate-800 rounded-tl-none border border-slate-200/80 leading-relaxed"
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
              <div className="p-4 bg-white border-t border-slate-200">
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
                    placeholder="输入你的答案或思路（如选C，理由是...）"
                    disabled={loading}
                    className="flex-1 px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-slate-50/50"
                  />
                  <button
                    type="submit"
                    disabled={loading || !inputMessage.trim()}
                    className="px-5 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-blue-500/20 flex items-center space-x-1.5"
                  >
                    <span>提交</span>
                    <Send className="w-4 h-4" />
                  </button>
                </form>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>💡 提示：独立作答，哪怕只给出大致解题思路也可以获得精准反馈</span>
                  {onNextQuestion && (
                    <button
                      type="button"
                      onClick={onNextQuestion}
                      className="text-blue-600 hover:text-blue-700 font-semibold flex items-center space-x-1"
                    >
                      <span>跳过/换一题</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
