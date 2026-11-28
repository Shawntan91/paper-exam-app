"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  UploadCloud,
  FileText,
  CheckCircle,
  AlertCircle,
  Sparkles,
  FileCheck,
  X,
  ArrowRight,
  HelpCircle,
  Layers,
  ArrowLeftRight,
  Globe,
  CheckSquare,
  Cpu,
  Settings,
  Zap,
} from "lucide-react";
import { AiConfigModal } from "./AiConfigModal";
import { loadStoredAiConfig, hasEffectiveAiCredentials, AiConfig } from "@/types/aiConfig";

interface FileUploaderProps {
  onStartParsing: (paperFile: File, answerFile: File | null) => void;
  onLoadSample: (type: "math" | "material" | "separate_answer" | "english" | "multi") => void;
  isLoading?: boolean;
}

export const FileUploader: React.FC<FileUploaderProps> = ({
  onStartParsing,
  onLoadSample,
  isLoading = false,
}) => {
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [answerFile, setAnswerFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isPaperDragOver, setIsPaperDragOver] = useState(false);
  const [isAnswerDragOver, setIsAnswerDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoDetectedMsg, setAutoDetectedMsg] = useState<string | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiConfig, setAiConfig] = useState<AiConfig>({
    enabled: false,
    provider: "deepseek",
    apiKey: "",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  });

  useEffect(() => {
    setAiConfig(loadStoredAiConfig());
  }, []);

  const paperInputRef = useRef<HTMLInputElement>(null);
  const answerInputRef = useRef<HTMLInputElement>(null);
  const multiInputRef = useRef<HTMLInputElement>(null);

  const allowedExtensions = [".pdf", ".docx", ".jpg", ".jpeg", ".png", ".txt", ".md"];

  const validateUploadFile = async (file: File): Promise<boolean> => {
    let cleanName = (file.name || "").normalize("NFC").trim();
    try {
      if (/%[0-9A-Fa-f]{2}/.test(cleanName)) {
        cleanName = decodeURIComponent(cleanName).normalize("NFC").trim();
      }
    } catch {}
    const dotIdx = cleanName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? cleanName.slice(dotIdx).toLowerCase() : "";
    const mime = (file.type || "").toLowerCase();
    const mimeSupported =
      mime.startsWith("text/") ||
      mime === "application/pdf" ||
      mime.includes("wordprocessingml") ||
      mime.startsWith("image/");
    if (!allowedExtensions.includes(ext) && !(ext === "" && mimeSupported)) {
      setError(`文件《${cleanName || "未知文件"}》格式不被支持，仅限 PDF / DOCX / JPG / PNG / TXT / MD`);
      return false;
    }
    if (file.size === 0) {
      setError(`文件《${cleanName}》内容为空（0 字节），请检查后重新上传`);
      return false;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError(`文件《${cleanName}》超过 50MB 大小上限`);
      return false;
    }
    const isPlainTextFile = ext === ".txt" || ext === ".md" || (ext === "" && mime.startsWith("text/"));
    if (isPlainTextFile) {
      try {
        const text = await file.text();
        if (!text.trim()) {
          setError(`文本文件《${cleanName}》仅包含空白内容，请补充试卷文字后再上传`);
          return false;
        }
      } catch {
        setError(`无法读取文本文件《${cleanName}》，请检查文件是否完整`);
        return false;
      }
    }
    return true;
  };

  const isAnswerFileName = (name: string): boolean => {
    const lower = name.normalize("NFC").toLowerCase();
    // 明确带“答案”但同时也带“试卷/预测/选择题”时：只有不含“试卷/真题/正文”才判为答案文件
    if (/(?:试卷|真题|正文|题目)/.test(lower) && !/(?:^|[_\-\s])答案(?:\.|[_\-\s]|$)/.test(lower)) {
      return false;
    }
    if (/(?:^|[_\-\s\(（])(?:答案|参考答案|标准答案|ans|answer|key)(?:\.|[_\-\s\)）]|$)/i.test(lower)) {
      return true;
    }
    if (/试卷|真题|模拟|预测|仿真|选择题/.test(lower)) {
      return false;
    }
    return (
      lower.includes("答") ||
      lower.includes("ans") ||
      lower.includes("key") ||
      lower.includes("解析")
    );
  };

  const handleSlotFile = async (file: File | undefined | null, slot: "paper" | "answer") => {
    setError(null);
    setAutoDetectedMsg(null);
    if (!file) return;
    if (!(await validateUploadFile(file))) return;
    if (slot === "paper") {
      setPaperFile(file);
      setAutoDetectedMsg(`已选择试卷文件：《${file.name}》（${formatSize(file.size)}）`);
    } else {
      setAnswerFile(file);
      setAutoDetectedMsg(`已选择答案文件：《${file.name}》（${formatSize(file.size)}）`);
    }
  };

  const handleMultipleFiles = async (files: File[]) => {
    setError(null);
    setAutoDetectedMsg(null);

    if (files.length === 0) return;

    if (files.length === 1) {
      const f = files[0];
      if (!(await validateUploadFile(f))) return;
      if (isAnswerFileName(f.name) && paperFile) {
        setAnswerFile(f);
        setAutoDetectedMsg(`已选择独立答案：《${f.name}》（${formatSize(f.size)}）`);
      } else {
        setPaperFile(f);
        setAutoDetectedMsg(`已选择试卷文件：《${f.name}》（${formatSize(f.size)}）`);
      }
      return;
    }

    let pFile: File | null = null;
    let aFile: File | null = null;

    for (const f of files) {
      if (!(await validateUploadFile(f))) return;
      if (isAnswerFileName(f.name)) {
        if (!aFile) aFile = f;
        else if (!pFile) pFile = f;
      } else {
        if (!pFile) pFile = f;
        else if (!aFile) aFile = f;
      }
    }

    if (pFile) setPaperFile(pFile);
    if (aFile) setAnswerFile(aFile);

    if (pFile && aFile) {
      setAutoDetectedMsg(`已自动识别：试卷《${pFile.name}》与独立答案《${aFile.name}》`);
    }
  };

  const handleStartParsingClick = async () => {
    if (!paperFile || isLoading) return;
    setError(null);
    if (!(await validateUploadFile(paperFile))) return;
    if (answerFile && !(await validateUploadFile(answerFile))) return;
    onStartParsing(paperFile, answerFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isLoading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleMultipleFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleSwap = () => {
    const temp = paperFile;
    setPaperFile(answerFile);
    setAnswerFile(temp);
    setAutoDetectedMsg("已调换试卷与答案文件角色");
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      {/* AI Model Recognition Status Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white rounded-3xl p-5 shadow-sm border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center flex-shrink-0 text-blue-400 shadow-inner">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-sm text-white">AI 智能高精度题目识别引擎</h4>
              {hasEffectiveAiCredentials(aiConfig) && aiConfig.enabled ? (
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold rounded-full flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>已启用 · {aiConfig.model}</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold rounded-full flex items-center gap-1">
                  <span>本地基础规则模式</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {hasEffectiveAiCredentials(aiConfig) && aiConfig.enabled
                ? "已开启大模型深度语义解析，自动攻克试卷跨行断句、紧凑选项、完形填空与复杂公式，准确率 99%+"
                : "当前使用本地基础规则解析。接入 DeepSeek / OpenAI / 通义千问 等大模型可大幅消除题目错位与遗漏！"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAiModal(true)}
          className="px-4 py-2.5 bg-white text-slate-900 hover:bg-blue-50 text-xs font-bold rounded-xl transition shadow-sm flex items-center gap-1.5 self-start sm:self-auto flex-shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-blue-600" />
          <span>{aiConfig.apiKey ? "配置 / 切换模型" : "一键接入 AI 密钥"}</span>
        </button>
      </div>

      {/* Universal Multi-File Drop Banner */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-3xl p-8 transition duration-200 text-center ${
          isDragOver
            ? "border-blue-500 bg-blue-50/70 scale-[1.01]"
            : "border-slate-300 bg-slate-50/50 hover:border-blue-400"
        }`}
      >
        <input
          ref={multiInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.jpg,.jpeg,.png,.txt,.md"
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            if (files.length > 0) {
              handleMultipleFiles(files);
            }
          }}
        />

        <div className="flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-3">
            <Layers className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">
            拖入试卷与答案文件（支持多文件同时拖拽）
          </h3>
          <p className="text-xs text-slate-500 max-w-md mb-4">
            支持单选/多选题识别、英语阅读理解文章自动关联，支持同时拖入试卷与独立答案
          </p>

          <button
            type="button"
            onClick={() => multiInputRef.current?.click()}
            disabled={isLoading}
            className="px-5 py-2 bg-white border border-slate-300 hover:border-blue-400 rounded-xl text-xs font-semibold text-slate-700 shadow-sm transition"
          >
            批量选择多个文件
          </button>
        </div>
      </div>

      {autoDetectedMsg && (
        <div className="flex items-center justify-between p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{autoDetectedMsg}</span>
          </div>
          {paperFile && answerFile && (
            <button
              type="button"
              onClick={handleSwap}
              className="flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-semibold px-2 py-0.5 rounded bg-emerald-100"
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>调换</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-2xl text-xs border border-red-200">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dual Dedicated Slots */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Slot 1: Paper File (Required) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                  1
                </span>
                <span className="font-bold text-slate-900 text-sm">试卷文件（必选）</span>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                单选/多选/阅读
              </span>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              包含选择题或英语阅读文章的主试卷（PDF / DOCX / 图片 / TXT）
            </p>

            {paperFile ? (
              <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {paperFile.name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {formatSize(paperFile.size)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPaperFile(null);
                    setError(null);
                    setAutoDetectedMsg(null);
                    if (paperInputRef.current) paperInputRef.current.value = "";
                    if (multiInputRef.current) multiInputRef.current.value = "";
                  }}
                  className="p-1 text-slate-400 hover:text-red-600 transition"
                  title="移除此试卷"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                onClick={() => paperInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsPaperDragOver(true);
                }}
                onDragLeave={(e) => {
                  e.stopPropagation();
                  setIsPaperDragOver(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsPaperDragOver(false);
                  if (isLoading) return;
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleSlotFile(e.dataTransfer.files[0], "paper");
                  }
                }}
                className={`border border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                  isPaperDragOver
                    ? "border-blue-500 bg-blue-50/70"
                    : "border-slate-300 hover:border-blue-400 hover:bg-slate-50"
                }`}
              >
                <UploadCloud className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                <span className="text-xs text-slate-600 font-medium">
                  点击选择或拖入试卷文件
                </span>
              </div>
            )}

            <input
              ref={paperInputRef}
              type="file"
              accept=".pdf,.docx,.jpg,.jpeg,.png,.txt,.md"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  handleSlotFile(file, "paper");
                }
              }}
            />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400">
            {paperFile ? "✓ 试卷文件已准备" : "请先指定一份试卷文件"}
          </div>
        </div>

        {/* Slot 2: Dedicated Answer File (Optional) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                  2
                </span>
                <span className="font-bold text-slate-900 text-sm">独立答案文件（可选）</span>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                官方标准答案
              </span>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              单独的参考答案文件（支持单选 A/B/C/D 与多选 ACD 等答案）
            </p>

            {answerFile ? (
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {answerFile.name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {formatSize(answerFile.size)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAnswerFile(null);
                    setError(null);
                    setAutoDetectedMsg(null);
                    if (answerInputRef.current) answerInputRef.current.value = "";
                    if (multiInputRef.current) multiInputRef.current.value = "";
                  }}
                  className="p-1 text-slate-400 hover:text-red-600 transition"
                  title="移除答案文件"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                onClick={() => answerInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsAnswerDragOver(true);
                }}
                onDragLeave={(e) => {
                  e.stopPropagation();
                  setIsAnswerDragOver(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsAnswerDragOver(false);
                  if (isLoading) return;
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleSlotFile(e.dataTransfer.files[0], "answer");
                  }
                }}
                className={`border border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                  isAnswerDragOver
                    ? "border-emerald-500 bg-emerald-50/70"
                    : "border-slate-300 hover:border-emerald-400 hover:bg-slate-50"
                }`}
              >
                <UploadCloud className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                <span className="text-xs text-slate-600 font-medium">
                  点击添加独立答案文件（可不填）
                </span>
              </div>
            )}

            <input
              ref={answerInputRef}
              type="file"
              accept=".pdf,.docx,.jpg,.jpeg,.png,.txt,.md"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  handleSlotFile(file, "answer");
                }
              }}
            />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400">
            {answerFile
              ? "✓ 已附带独立答案，将自动绑定官方答案"
              : "未附加答案时，支持试卷自带答案或 AI 分析答案"}
          </div>
        </div>
      </div>

      {/* Main Submit Action */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-slate-200">
        <div className="text-xs text-slate-500">
          {paperFile ? (
            <span>
              已就绪：<strong className="text-slate-800">{paperFile.name}</strong>
              {answerFile && (
                <span>
                  {" + "}
                  <strong className="text-emerald-700">{answerFile.name}</strong>
                </span>
              )}
            </span>
          ) : (
            <span>请上传或选择试卷文件以开始</span>
          )}
        </div>

        <button
          type="button"
          disabled={!paperFile || isLoading}
          onClick={handleStartParsingClick}
          className={`flex items-center gap-2 px-7 py-3 rounded-xl font-bold text-sm transition shadow-sm ${
            paperFile && !isLoading
              ? "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20"
              : "bg-slate-200 text-slate-400 cursor-not-allowed"
          }`}
        >
          <span>开始智能解析试卷</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Instant Demo Samples */}
      <div className="pt-2 border-t border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            快速体验内置特色试卷
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onLoadSample("english")}
            disabled={isLoading}
            className="flex flex-col p-3.5 text-left rounded-xl border border-sky-200 bg-sky-50/20 hover:border-sky-500 hover:shadow-sm transition group"
          >
            <div className="text-xs font-bold text-slate-800 group-hover:text-sky-700 transition mb-1 flex items-center gap-1">
              <span>英语阅读理解卷</span>
              <span className="px-1 py-0.2 bg-sky-100 text-sky-800 rounded text-[9px]">篇章阅读</span>
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              包含英文长文，支持左右分栏答题
            </div>
          </button>

          <button
            type="button"
            onClick={() => onLoadSample("multi")}
            disabled={isLoading}
            className="flex flex-col p-3.5 text-left rounded-xl border border-purple-200 bg-purple-50/20 hover:border-purple-500 hover:shadow-sm transition group"
          >
            <div className="text-xs font-bold text-slate-800 group-hover:text-purple-700 transition mb-1 flex items-center gap-1">
              <span>多选题专项自测</span>
              <span className="px-1 py-0.2 bg-purple-100 text-purple-800 rounded text-[9px]">多选答题</span>
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              复选框多选答题与全对自动评分
            </div>
          </button>

          <button
            type="button"
            onClick={() => onLoadSample("separate_answer")}
            disabled={isLoading}
            className="flex flex-col p-3.5 text-left rounded-xl border border-emerald-200 bg-emerald-50/20 hover:border-emerald-400 hover:shadow-sm transition group"
          >
            <div className="text-xs font-bold text-emerald-800 group-hover:text-emerald-900 transition mb-1 flex items-center gap-1">
              <span>试卷 + 独立答案</span>
              <span className="px-1 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[9px]">多文件</span>
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              试卷与答案分离，自动提取绑定
            </div>
          </button>

          <button
            type="button"
            onClick={() => onLoadSample("math")}
            disabled={isLoading}
            className="flex flex-col p-3.5 text-left rounded-xl border border-blue-200 bg-blue-50/20 hover:border-blue-400 hover:shadow-sm transition group"
          >
            <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition mb-1 flex items-center gap-1">
              <span>考研数学二试卷</span>
              <span className="px-1 py-0.2 bg-blue-100 text-blue-800 rounded text-[9px]">公式图表</span>
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              LaTeX 极限/积分/图表与官方答案
            </div>
          </button>
        </div>
      </div>

      {/* AI Configuration Modal */}
      <AiConfigModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        onConfigUpdated={(cfg) => setAiConfig(cfg)}
      />
    </div>
  );
};

export default FileUploader;
