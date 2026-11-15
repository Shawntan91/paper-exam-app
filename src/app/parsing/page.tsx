"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ParsingProgress from "@/components/upload/ParsingProgress";
import { getUploadedFiles } from "@/utils/fileCache";
import { saveDraftExam } from "@/utils/storage";
import { loadStoredAiConfig } from "@/types/aiConfig";
import { AlertCircle, FileText, FileCheck, ArrowRight, BookOpen, Sparkles } from "lucide-react";
import Link from "next/link";

export default function ParsingPage() {
  const router = useRouter();
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [paperInfo, setPaperInfo] = useState<{ name: string; size: string }>({
    name: "试卷文件",
    size: "0 MB",
  });
  const [answerInfo, setAnswerInfo] = useState<{ name: string; size: string } | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [isAiMode, setIsAiMode] = useState(false);
  const [aiModel, setAiModel] = useState("");

  useEffect(() => {
    const { paper, answer } = getUploadedFiles();
    if (!paper) {
      router.replace("/upload");
      return;
    }

    const formatSize = (bytes: number) => {
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
      return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    };

    setPaperInfo({ name: paper.name, size: formatSize(paper.size) });
    if (answer) {
      setAnswerInfo({ name: answer.name, size: formatSize(answer.size) });
    }

    let isMounted = true;

    async function executeParsing() {
      try {
        setStage(0);
        await new Promise((r) => setTimeout(r, 400));

        if (!isMounted) return;
        setStage(1);
        await new Promise((r) => setTimeout(r, 400));

        if (!isMounted) return;
        const aiConfig = loadStoredAiConfig();
        const hasAiKey = Boolean(
          aiConfig &&
          aiConfig.enabled &&
          (aiConfig.apiKey?.trim() || aiConfig.baseUrl?.includes("localhost") || aiConfig.baseUrl?.includes("127.0.0.1"))
        );
        if (hasAiKey) {
          setIsAiMode(true);
          setAiModel(aiConfig.model || "AI 大模型");
        }

        const formData = new FormData();
        formData.append("file", paper!);
        if (answer) {
          formData.append("answerFile", answer);
        }
        if (hasAiKey) {
          formData.append("aiConfig", JSON.stringify(aiConfig));
        }

        const response = await fetch("/api/parse", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || "解析失败");
        }

        const data = await response.json();
        setTotalPages(data.totalPages || 1);

        if (!isMounted) return;
        setStage(3);
        await new Promise((r) => setTimeout(r, 450));

        if (!isMounted) return;
        setStage(4);
        await new Promise((r) => setTimeout(r, 400));

        if (!data.questions || data.questions.length === 0) {
          throw new Error(
            "未能从该文件中提取到有效的单项/多项选择题。请检查试卷是否包含完整的题号（如 1. 或 21.）和 A/B/C/D 选项，或试卷是否为纯图片扫描件（建议上传文字版 Word/PDF 或配置 OCR 密钥）。"
          );
        }

        const baseTitle = paper!.name.replace(/\.[^/.]+$/, "");
        const examTitle = answer ? `${baseTitle}（含独立答案绑定）` : `${baseTitle}`;
        const { classifyExamSubject, createNamespacedExamId } = await import("@/utils/examSubject");
        const detectedSubject = classifyExamSubject(undefined, `${examTitle} ${paper!.name}`);

        saveDraftExam({
          id: createNamespacedExamId(detectedSubject, "custom"),
          subject: detectedSubject,
          source: "uploaded",
          title: examTitle,
          originalFileName: answer ? `${paper!.name} + ${answer.name}` : paper!.name,
          questions: data.questions,
          answerMode: data.hasOfficialAnswers ? "official" : "ai",
          parserMode: data.parserMode,
          modelUsed: data.modelUsed,
          parserWarning: data.parserWarning,
        });

        router.push("/review");
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || "试卷解析出错");
        }
      }
    }

    executeParsing();

    return () => {
      isMounted = false;
    };
  }, [router]);

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      <Header title="试卷与答案解析中" subtitle="智能提取选择题、公式与答案自动绑定" />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 flex flex-col items-center justify-center">
        {error ? (
          <div className="max-w-lg w-full bg-white p-8 rounded-3xl border border-red-200 shadow-sm text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center text-red-600">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">解析未能提取到选择题</h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed text-left bg-red-50/50 p-3.5 rounded-xl border border-red-100">
              {error}
            </p>

            <div className="space-y-2.5">
              <Link
                href="/upload"
                className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-sm"
              >
                <span>重新上传其他试卷文件</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch("/api/sample?type=english");
                    const data = await res.json();
                    saveDraftExam({
                      title: data.title,
                      questions: data.questions,
                      originalFileName: "大学英语六级阅读理解精选卷.pdf",
                      answerMode: "official",
                    });
                    router.push("/review");
                  } catch (e) {
                    console.error(e);
                  }
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold rounded-xl border border-sky-200 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>一键载入标准英语阅读卷范例体验</span>
              </button>

              <Link
                href="/"
                className="block text-xs text-slate-400 hover:text-slate-600 py-1 transition"
              >
                返回首页
              </Link>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-xl space-y-4">
            {answerInfo && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>试卷：<strong>{paperInfo.name}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-emerald-700">
                  <FileCheck className="w-4 h-4 text-emerald-600" />
                  <span>答案：<strong>{answerInfo.name}</strong></span>
                </div>
              </div>
            )}

            <ParsingProgress
              fileName={paperInfo.name}
              fileSizeText={paperInfo.size}
              stage={stage}
              currentPage={currentPage}
              totalPages={totalPages}
              isAiMode={isAiMode}
              aiModel={aiModel}
            />
          </div>
        )}
      </main>
    </div>
  );
}
