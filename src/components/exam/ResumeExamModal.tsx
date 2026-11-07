"use client";

import React from "react";
import { AlertCircle, Play } from "lucide-react";
import { formatTime } from "@/utils/timer";

interface ResumeExamModalProps {
  isOpen: boolean;
  answeredCount: number;
  totalQuestions: number;
  remainingSeconds: number;
  onResume: () => void;
  onRestart: () => void;
}

export const ResumeExamModal: React.FC<ResumeExamModalProps> = ({
  isOpen,
  answeredCount,
  totalQuestions,
  remainingSeconds,
  onResume,
  onRestart,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center gap-3 text-amber-600 mb-4">
          <div className="p-2 bg-amber-100 rounded-xl">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">发现未完成考试</h3>
        </div>

        <p className="text-sm text-slate-600 mb-5">
          系统检测到您此前有一场正在进行的考试记录，已为您保持答题进度与计时（离开后重新进入，将按本次进入重新计时）。
        </p>

        <div className="bg-slate-50 rounded-xl p-4 mb-6 border border-slate-200 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">已答进度：</span>
            <span className="font-semibold text-slate-800">
              {answeredCount} / {totalQuestions} 题
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">真实剩余时间：</span>
            <span className="font-semibold font-mono text-blue-600">
              {formatTime(remainingSeconds)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="px-4 py-2 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
          >
            放弃并重考
          </button>
          <button
            type="button"
            onClick={onResume}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm transition"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>继续考试</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResumeExamModal;
