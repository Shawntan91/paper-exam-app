"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, FileText, Printer, Copy, Check, ChevronDown, Sparkles } from "lucide-react";
import {
  MistakeItem,
  downloadMistakesAsWord,
  downloadMistakesAsMarkdown,
  printMistakes,
  exportMistakesToMarkdown,
} from "@/utils/mistakeBank";

interface ExportMistakesButtonProps {
  items: MistakeItem[];
  title?: string;
  className?: string;
  variant?: "primary" | "secondary" | "subtle";
}

export const ExportMistakesButton: React.FC<ExportMistakesButtonProps> = ({
  items,
  title = "考研错题复习本",
  className = "",
  variant = "primary",
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  if (!items || items.length === 0) {
    return null;
  }

  const handleCopy = async () => {
    try {
      const md = exportMistakesToMarkdown(items, title);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1500);
    } catch (e) {
      console.error("Failed to copy", e);
    }
  };

  const btnClasses =
    variant === "primary"
      ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow"
      : variant === "secondary"
      ? "bg-slate-100 hover:bg-slate-200 text-slate-700"
      : "bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs";

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${btnClasses}`}
        title={`一键导出当前 ${items.length} 道错题`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>导出错题 ({items.length})</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-2 border-b border-slate-100 mb-1">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">选择导出格式</div>
            <div className="text-xs font-semibold text-slate-700 truncate">{title}</div>
          </div>

          {/* Word Download */}
          <button
            type="button"
            onClick={() => {
              downloadMistakesAsWord(items, title);
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="font-bold">导出为 Word 文档 (.doc)</div>
              <div className="text-[10px] text-slate-400">带精美排版，适合离线打印做题</div>
            </div>
          </button>

          {/* Markdown Download */}
          <button
            type="button"
            onClick={() => {
              downloadMistakesAsMarkdown(items, title);
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-xl transition cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="font-bold">导出为 Markdown (.md)</div>
              <div className="text-[10px] text-slate-400">适合导入 Notion / Obsidian 笔记</div>
            </div>
          </button>

          {/* Direct Print / PDF */}
          <button
            type="button"
            onClick={() => {
              printMistakes(items, title);
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-xl transition cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <Printer className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="font-bold">打印试卷 / 导出 PDF</div>
              <div className="text-[10px] text-slate-400">调用系统打印，直接生成 A4 纸 PDF</div>
            </div>
          </button>

          {/* Copy Markdown */}
          <button
            type="button"
            onClick={handleCopy}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs text-slate-700 hover:bg-amber-50 hover:text-amber-700 rounded-xl transition cursor-pointer border-t border-slate-100 mt-1"
          >
            <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </div>
            <div>
              <div className="font-bold">{copied ? "已复制到剪贴板！" : "一键复制到剪贴板"}</div>
              <div className="text-[10px] text-slate-400">快速粘贴分享或存入备忘录</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};

export default ExportMistakesButton;
