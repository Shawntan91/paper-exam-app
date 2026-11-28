"use client";

import React, { useState, useEffect } from "react";
import { Clock, Check, Sparkles, Zap, Flame, ShieldAlert, X } from "lucide-react";

interface ExamDurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  questionCount: number;
  defaultMinutes?: number;
  onConfirm: (durationMinutes: number) => void;
}

export const ExamDurationModal: React.FC<ExamDurationModalProps> = ({
  isOpen,
  onClose,
  title,
  questionCount,
  defaultMinutes,
  onConfirm,
}) => {
  // Calculate recommended minutes: ~2.5 mins per question, minimum 15 mins
  const recommendedMinutes = defaultMinutes || Math.max(15, Math.ceil(questionCount * 2.5));
  const [selectedMinutes, setSelectedMinutes] = useState<number>(recommendedMinutes);
  const [isCustom, setIsCustom] = useState(false);
  const [customValue, setCustomValue] = useState<string>(recommendedMinutes.toString());

  useEffect(() => {
    if (isOpen) {
      setSelectedMinutes(recommendedMinutes);
      setCustomValue(recommendedMinutes.toString());
      setIsCustom(false);
    }
  }, [isOpen, recommendedMinutes]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const standardPresets = [
    {
      minutes: 15,
      label: "15 分钟",
      tag: "极速",
      tagColor: "bg-amber-100 text-amber-700 border-amber-300",
      desc: "高强度极速刷题，锻炼快速反应",
      icon: <Zap className="w-4 h-4 text-amber-600" />,
    },
    {
      minutes: 30,
      label: "30 分钟",
      tag: "标准",
      tagColor: "bg-blue-100 text-blue-700 border-blue-300",
      desc: "节奏从容，适合做题兼顾研析",
      icon: <Clock className="w-4 h-4 text-blue-600" />,
    },
    {
      minutes: 45,
      label: "45 分钟",
      tag: "充裕",
      tagColor: "bg-purple-100 text-purple-700 border-purple-300",
      desc: "精读长难句与题干，吃透逻辑",
      icon: <Flame className="w-4 h-4 text-purple-600" />,
    },
    {
      minutes: 180,
      label: "不限时",
      tag: "自由",
      tagColor: "bg-slate-100 text-slate-700 border-slate-300",
      desc: "自由做题无倒计时焦虑 (180分钟)",
      icon: <Clock className="w-4 h-4 text-slate-500" />,
    },
  ];

  // 严格去重：若 recommendedMinutes 与预设重合，直接升级该预设为推荐项，杜绝重复出现导致双高亮
  const matchingStandard = standardPresets.find((p) => p.minutes === recommendedMinutes);
  const presets = matchingStandard
    ? standardPresets.map((p) =>
        p.minutes === recommendedMinutes
          ? {
              ...p,
              tag: "推荐",
              tagColor: "bg-emerald-100 text-emerald-700 border-emerald-300",
              desc: `每题约 2.5 分钟，适合仿真冲刺 (${recommendedMinutes}分钟)`,
              icon: <Sparkles className="w-4 h-4 text-emerald-600" />,
            }
          : p
      )
    : [
        {
          minutes: recommendedMinutes,
          label: `${recommendedMinutes} 分钟`,
          tag: "推荐",
          tagColor: "bg-emerald-100 text-emerald-700 border-emerald-300",
          desc: `每题约 2.5 分钟，适合仿真冲刺`,
          icon: <Sparkles className="w-4 h-4 text-emerald-600" />,
        },
        ...standardPresets,
      ];

  const handleSelectPreset = (m: number) => {
    setSelectedMinutes(m);
    setIsCustom(false);
  };

  const handleCustomChange = (val: string) => {
    setCustomValue(val);
    const parsed = parseInt(val, 10);
    if (!isNaN(parsed) && parsed > 0) {
      setSelectedMinutes(Math.min(300, Math.max(1, parsed)));
      setIsCustom(true);
    }
  };

  const handleConfirm = () => {
    const finalMinutes = isCustom
      ? Math.min(300, Math.max(1, parseInt(customValue, 10) || recommendedMinutes))
      : selectedMinutes;
    onConfirm(finalMinutes);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 relative"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">设置考试答题时长</h3>
            <p className="text-xs text-slate-500 line-clamp-1">{title}</p>
          </div>
        </div>

        {/* Paper Info Pill */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2 mb-4 flex items-center justify-between text-xs text-slate-600">
          <span>题目数量：<strong className="text-slate-900">{questionCount}</strong> 道题目</span>
          <span className="text-blue-600 font-medium">全真机考双栏分屏界面</span>
        </div>

        {/* Presets List */}
        <div className="space-y-2 mb-4">
          {presets.map((p) => {
            const isSelected = !isCustom && selectedMinutes === p.minutes;
            return (
              <button
                key={p.minutes}
                type="button"
                onClick={() => handleSelectPreset(p.minutes)}
                className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition cursor-pointer ${
                  isSelected
                    ? "bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/20 text-blue-900 font-semibold"
                    : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0">
                    {p.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{p.label}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${p.tagColor}`}>
                        {p.tag}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-normal">{p.desc}</div>
                  </div>
                </div>

                {isSelected && (
                  <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs flex-shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Custom Duration Input */}
        <div className="pt-2 pb-5 border-t border-slate-100">
          <label className="text-xs font-semibold text-slate-600 mb-1.5 block">
            或者自定义时长（分钟）：
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="300"
              value={customValue}
              onChange={(e) => handleCustomChange(e.target.value)}
              onFocus={() => setIsCustom(true)}
              placeholder="输入分钟数 (如 20)"
              className={`flex-1 px-3.5 py-2 text-sm rounded-xl border font-mono transition focus:outline-none ${
                isCustom
                  ? "border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/40"
                  : "border-slate-300 focus:border-blue-500"
              }`}
            />
            <span className="text-xs text-slate-500 font-medium">分钟</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            <span>开始模考 ({isCustom ? customValue : selectedMinutes === 180 ? "不限时" : `${selectedMinutes}分钟`})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExamDurationModal;
