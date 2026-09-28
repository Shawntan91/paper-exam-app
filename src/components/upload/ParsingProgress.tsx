"use client";

import React from "react";
import { Loader2, CheckCircle2 } from "lucide-react";

interface ParsingProgressProps {
  fileName: string;
  fileSizeText: string;
  stage: number; // 0 to 4
  currentPage?: number;
  totalPages?: number;
  isAiMode?: boolean;
  aiModel?: string;
}

export const ParsingProgress: React.FC<ParsingProgressProps> = ({
  fileName,
  fileSizeText,
  stage,
  currentPage = 1,
  totalPages = 1,
  isAiMode = false,
  aiModel,
}) => {
  const stages = [
    "正在上传试卷文件……",
    "正在读取排版与文本内容……",
    isAiMode
      ? `正在启动 AI 大模型 (${aiModel || "智能模型"}) 深度理解题干结构……`
      : "正在扫描页面与文字/图表层……",
    isAiMode
      ? "AI 正在识别选项、LaTeX 公式、完形填空与篇章归属……"
      : "正在提取选择题题干与公式……",
    "正在校验题目完整度并匹配参考答案……",
  ];

  return (
    <div className="w-full max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <div className="flex items-center justify-center gap-2 mb-1">
          <h3 className="text-xl font-bold text-slate-900">正在智能解析试卷</h3>
          {isAiMode && (
            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full border border-blue-200">
              AI 模式 · {aiModel || "已连接"}
            </span>
          )}
        </div>
        <p className="text-sm text-slate-500">
          文件名：<span className="font-medium text-slate-700">{fileName}</span>（{fileSizeText}）
        </p>
      </div>

      <div className="space-y-3.5 mb-6">
        {stages.map((text, idx) => {
          const isDone = idx < stage;
          const isCurrent = idx === stage;
          const isPending = idx > stage;

          let displayLabel = text;
          if (idx === 2 && !isAiMode && totalPages > 1) {
            displayLabel = `正在识别第 ${currentPage} / ${totalPages} 页……`;
          }

          return (
            <div
              key={idx}
              className={`flex items-center gap-3 p-3 rounded-xl transition ${
                isCurrent
                  ? "bg-blue-50 border border-blue-200 text-blue-900 font-medium"
                  : isDone
                  ? "text-emerald-700 bg-emerald-50/50"
                  : "text-slate-400"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              ) : isCurrent ? (
                <Loader2 className="w-5 h-5 text-blue-600 animate-spin flex-shrink-0" />
              ) : (
                <div className="w-5 h-5 rounded-full border border-slate-300 flex-shrink-0" />
              )}
              <span className="text-sm">{displayLabel}</span>
            </div>
          );
        })}
      </div>

      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
        <div
          className="bg-blue-600 h-full transition-all duration-300 ease-out"
          style={{ width: `${Math.min(100, Math.max(10, ((stage + 1) / stages.length) * 100))}%` }}
        />
      </div>
    </div>
  );
};

export default ParsingProgress;
