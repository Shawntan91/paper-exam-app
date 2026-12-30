"use client";

import React, { useEffect } from "react";
import { X, Highlighter, Flag, Clock, Type, Palette, Compass, Keyboard } from "lucide-react";

interface IeltsHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IeltsHelpModal: React.FC<IeltsHelpModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col border border-slate-200 overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-red-500" />
            <h3 className="text-base font-bold tracking-wide">全真双栏机考模式 — 操作指南与功能说明</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭操作指南弹窗"
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-700 leading-relaxed">
          {/* Section 1: Split Screen & Divider */}
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 font-bold">
              1
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">左右分屏与拖拽调宽（Split Screen & Resizer）</h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                左侧为阅读文章（Reading Passage），右侧为对应题目与选项。两屏支持独立顺畅滚动。拖拽两屏中间的分割线可自由调节文章或题目的宽度，双击分割线可瞬时恢复 50%:50% 默认比例。
              </p>
            </div>
          </div>

          {/* Section 2: Highlighting and Notes */}
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
              <Highlighter className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">划线高亮与便签笔记（Highlight & Notes）</h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                在左侧文章中使用鼠标选中文本，会立即弹出黄色高亮（🟡）、蓝色高亮（🔵）、便签笔记（📝）和清除（❌）工具栏。带有便签的文本会显示笔记图标，点击可随时查阅、修改或删除。所有高亮与笔记在交卷与错题本复盘中均会完整保留。
              </p>
            </div>
          </div>

          {/* Section 3: Navigation and Review */}
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center flex-shrink-0">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">底部导航栏与 Review 复查标记</h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                底部栏包含各个 <strong>Passage 篇章切换卡</strong> 及方块题号矩阵：
                <br />
                - <strong>粗边框高亮</strong>：当前正在作答的题目
                <br />
                - <strong>深色实心底色</strong>：已作答完毕的题目
                <br />
                - <strong>镂空边框</strong>：尚未作答的题目
                <br />
                - <strong>右上角复查标记</strong>：勾选题目右侧或底部的 <code>标记复查</code> 复选框，方块题号右上角将展示黄色感叹号标记，方便快速回访定位。
              </p>
            </div>
          </div>

          {/* Section 4: Timer & Controls */}
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">隐藏倒计时与临近交卷警示</h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                点击顶部的 <strong>隐藏 / 显示</strong> 按钮可隐藏倒计时以缓解紧张情绪。当考试剩余时间不足 10 分钟和 5 分钟时，系统将自动解除隐藏并以醒目红底闪烁提醒。
              </p>
            </div>
          </div>

          {/* Section 5: Accessibility */}
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">字号放大与色彩对比度切换</h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                顶部工具栏支持调节字体尺寸（标准、大字、特大）以及色彩主题（白底黑字、暗黑反转、黄底黑字高对比、羊皮纸米黄护眼色）。
              </p>
            </div>
          </div>

          {/* Section 6: Shortcuts */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-800 mb-2">
              <Keyboard className="w-4 h-4 text-slate-600" />
              <span>键盘快捷键（快捷操作）</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
              <div><kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-mono">Alt + P</kbd> 上一题</div>
              <div><kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-mono">Alt + N</kbd> 下一题</div>
              <div><kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-mono">Alt + R</kbd> 切换标记复查</div>
              <div><kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-mono">Esc</kbd> 关闭弹窗 / 取消高亮浮窗</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition shadow-sm"
          >
            我知道了，返回答题
          </button>
        </div>
      </div>
    </div>
  );
};

export default IeltsHelpModal;
