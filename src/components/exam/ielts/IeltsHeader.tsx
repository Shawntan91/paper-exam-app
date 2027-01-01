"use client";

import React, { useState, useEffect } from "react";
import { IeltsTheme, IeltsFontSize } from "@/types/ielts";
import { getRemainingSeconds, formatCountdown } from "@/utils/timer";
import {
  HelpCircle,
  Eye,
  EyeOff,
  Maximize,
  Minimize,
  Palette,
  Type,
  LayoutGrid,
  Send,
  SlidersHorizontal,
  ChevronDown,
  Clock,
  Lock,
} from "lucide-react";

interface IeltsHeaderProps {
  title: string;
  startTime: number;
  durationSeconds: number;
  onTimeUp: () => void;
  onSubmitClick: () => void;
  onHelpClick: () => void;
  theme: IeltsTheme;
  onChangeTheme: (theme: IeltsTheme) => void;
  fontSize: IeltsFontSize;
  onChangeFontSize: (size: IeltsFontSize) => void;
  onToggleLayout: () => void; // Switch to standard view
  activePassageTitle?: string;
  onAdjustDuration?: (additionalMinutes: number) => void;
  onSetDuration?: (newMinutes: number) => void;
  strictTiming?: boolean;
  paused?: boolean;
}

export const IeltsHeader: React.FC<IeltsHeaderProps> = ({
  title,
  startTime,
  durationSeconds,
  onTimeUp,
  onSubmitClick,
  onHelpClick,
  theme,
  onChangeTheme,
  fontSize,
  onChangeFontSize,
  onToggleLayout,
  activePassageTitle,
  onAdjustDuration,
  onSetDuration,
  strictTiming = false,
  paused = false,
}) => {
  const [remaining, setRemaining] = useState<number>(() =>
    getRemainingSeconds(startTime, durationSeconds)
  );
  const [hideTimer, setHideTimer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showTimeAdjust, setShowTimeAdjust] = useState(false);
  const [showStrictInfo, setShowStrictInfo] = useState(false);
  const [customInputMins, setCustomInputMins] = useState("");
  const canAdjustDuration = Boolean(onAdjustDuration) && !strictTiming;

  useEffect(() => {
    setRemaining(getRemainingSeconds(startTime, durationSeconds));
    if (paused) return;
    const timer = setInterval(() => {
      const rem = getRemainingSeconds(startTime, durationSeconds);
      setRemaining(rem);

      // Force show timer if under 10 minutes
      if (rem <= 600 && hideTimer) {
        setHideTimer(false);
      }

      if (rem <= 0) {
        clearInterval(timer);
        onTimeUp();
      }
    }, 500);

    return () => clearInterval(timer);
  }, [startTime, durationSeconds, onTimeUp, hideTimer, paused]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const isWarning = remaining <= 600 && remaining > 300;
  const isDanger = remaining <= 300;

  return (
    <header className="w-full bg-slate-900 text-white border-b border-slate-800 select-none shadow-md z-30 flex-shrink-0">
      <div className="max-w-[1920px] mx-auto px-2 sm:px-5 h-14 flex items-center justify-between gap-1.5 sm:gap-3 text-xs">
        {/* Left: Brand & Candidate Info */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 mr-1 sm:mr-2">
          <span className="px-2 py-0.5 bg-red-600 text-white font-extrabold text-[11px] sm:text-[12px] tracking-wider rounded font-mono shadow-sm flex-shrink-0 whitespace-nowrap">
            {title.includes("雅思听力") ||
            title.includes("（听力）") ||
            title.includes("(听力)") ||
            ((title.includes("雅思") || title.includes("IELTS")) &&
              (title.includes("听力") || /listening/i.test(title)))
              ? "雅思听力"
              : title.includes("雅思") || title.includes("IELTS")
              ? "雅思阅读"
              : title.includes("GMAT")
              ? "GMAT 英语"
              : title.includes("英语") || title.includes("English") || title.includes("考研")
              ? "考研英语"
              : title.includes("858") || title.includes("材料")
              ? "材料学858"
              : title.includes("政治") || title.includes("徐涛")
              ? "考研政治"
              : title.includes("数学")
              ? "考研数学"
              : "全真机考"}
          </span>
          <span className="font-semibold text-slate-200 hidden md:inline text-xs truncate min-w-0 max-w-[140px] lg:max-w-[200px]">
            {title || "全真机考模拟试卷"}
          </span>

          <div className="hidden xl:flex items-center gap-2 text-slate-400 text-[11px] border-l border-slate-800 pl-3 whitespace-nowrap min-w-0 flex-shrink overflow-hidden">
            <span className="flex-shrink-0">考生: <strong>在线考生</strong></span>
            <span className="text-slate-600 flex-shrink-0">|</span>
            <span className="flex-shrink-0">准考证: <strong className="font-mono text-slate-300">202684102</strong></span>
            {activePassageTitle && (
              <>
                <span className="text-slate-600 flex-shrink-0">|</span>
                <span className="text-amber-400 font-medium truncate max-w-[160px]">
                  {activePassageTitle.replace(/^Passage\s+(\d+)\s*[:：]\s*/i, "第 $1 篇 · ")}
                </span>
              </>
            )}
            <span className="text-slate-600 hidden 2xl:inline flex-shrink-0">|</span>
            <span className="hidden 2xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] flex-shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>作答进度实时保存</span>
            </span>
          </div>
        </div>

        {/* Center: Timer with Hide/Show Toggle & Time Adjust */}
        <div className="relative flex items-center gap-1 sm:gap-2 bg-slate-800/80 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-slate-700/60 flex-shrink-0">
          <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">剩余时间:</span>
          {hideTimer ? (
            <span className="font-mono text-xs font-bold text-slate-400 tracking-wider px-1">
              --:--
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (canAdjustDuration) setShowTimeAdjust(!showTimeAdjust);
                else if (strictTiming) setShowStrictInfo(!showStrictInfo);
              }}
              title={
                canAdjustDuration
                  ? "点击调整考试时长"
                  : strictTiming
                  ? "严格模考计时已锁定，作答期间不可修改考试时长"
                  : undefined
              }
              className={`font-mono text-sm font-extrabold tracking-wider transition ${
                isDanger
                  ? "text-red-400 animate-pulse"
                  : isWarning
                  ? "text-amber-400"
                  : "text-white"
              } ${canAdjustDuration || strictTiming ? "hover:underline cursor-pointer" : ""}`}
            >
              {formatCountdown(remaining)}
            </button>
          )}

          <button
            type="button"
            onClick={() => setHideTimer(!hideTimer)}
            title={hideTimer ? "显示倒计时" : "隐藏倒计时"}
            className="ml-1 text-[11px] text-slate-300 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-700 transition flex items-center gap-1 cursor-pointer"
          >
            {hideTimer ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{hideTimer ? "显示" : "隐藏"}</span>
          </button>

          {strictTiming ? (
            <button
              type="button"
              onClick={() => setShowStrictInfo(!showStrictInfo)}
              title="严格模考计时已锁定"
              className="text-[11px] text-amber-300/95 hover:text-amber-200 px-1.5 py-0.5 rounded hover:bg-slate-700 transition flex items-center gap-1 cursor-pointer"
            >
              <Lock className="w-3 h-3 text-amber-400" />
              <span className="hidden lg:inline">严格计时</span>
            </button>
          ) : canAdjustDuration ? (
            <button
              type="button"
              onClick={() => setShowTimeAdjust(!showTimeAdjust)}
              title="设置或延长考试时间"
              className="text-[11px] text-slate-300 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-700 transition flex items-center gap-1 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden lg:inline">调整时间</span>
            </button>
          ) : null}

          {/* Strict Mock Timing Info Popover */}
          {showStrictInfo && strictTiming && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowStrictInfo(false)}
                aria-hidden="true"
              />
              <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-64 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3.5 z-50 text-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-2">
                <div className="text-xs font-bold text-amber-300 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    严格模考计时已锁定
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowStrictInfo(false)}
                    className="text-slate-500 hover:text-slate-300 text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  当前为雅思阅读标准计时模考（{Math.round(durationSeconds / 60)} 分钟），作答期间不可增加时长或设为不限时，以真实还原考场节奏。
                </p>
              </div>
            </>
          )}

          {/* Time Adjust Popover (Practice / Non-strict exams only) */}
          {showTimeAdjust && canAdjustDuration && onAdjustDuration && (
            <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-64 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-slate-200 animate-in fade-in zoom-in-95 duration-150">
              <div className="text-xs font-bold text-slate-300 mb-2 pb-1.5 border-b border-slate-800 flex items-center justify-between">
                <span>⏱️ 调整考试倒计时</span>
                <button
                  type="button"
                  onClick={() => setShowTimeAdjust(false)}
                  className="text-slate-500 hover:text-slate-300 text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mb-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onAdjustDuration(5);
                    setShowTimeAdjust(false);
                  }}
                  className="px-2 py-1.5 bg-slate-800 hover:bg-blue-600 rounded-lg text-xs font-semibold transition text-center cursor-pointer"
                >
                  +5 分钟
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAdjustDuration(10);
                    setShowTimeAdjust(false);
                  }}
                  className="px-2 py-1.5 bg-slate-800 hover:bg-blue-600 rounded-lg text-xs font-semibold transition text-center cursor-pointer"
                >
                  +10 分钟
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAdjustDuration(15);
                    setShowTimeAdjust(false);
                  }}
                  className="px-2 py-1.5 bg-slate-800 hover:bg-blue-600 rounded-lg text-xs font-semibold transition text-center cursor-pointer"
                >
                  +15 分钟
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetDuration && onSetDuration(180);
                    setShowTimeAdjust(false);
                  }}
                  className="px-2 py-1.5 bg-slate-800 hover:bg-purple-600 rounded-lg text-xs font-semibold transition text-center text-purple-300 cursor-pointer"
                >
                  设为不限时
                </button>
              </div>
              <div className="flex items-center gap-1 pt-1.5 border-t border-slate-800">
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={customInputMins}
                  onChange={(e) => setCustomInputMins(e.target.value)}
                  placeholder="追加分钟数"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseInt(customInputMins, 10);
                    if (!isNaN(parsed) && parsed > 0) {
                      onAdjustDuration(parsed);
                      setCustomInputMins("");
                      setShowTimeAdjust(false);
                    }
                  }}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  确定
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Accessibility Controls & Finish */}
        <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
          {/* Font Size Toggle */}
          <div className="hidden sm:flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
            <button
              type="button"
              onClick={() => onChangeFontSize("standard")}
              title="标准字体"
              className={`h-7 min-w-[30px] px-2 rounded inline-flex items-center justify-center text-xs font-bold transition cursor-pointer ${
                fontSize === "standard" ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              A
            </button>
            <button
              type="button"
              onClick={() => onChangeFontSize("large")}
              title="大字体"
              className={`h-7 min-w-[30px] px-2 rounded inline-flex items-center justify-center text-xs font-bold transition cursor-pointer ${
                fontSize === "large" ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => onChangeFontSize("xlarge")}
              title="特大字体"
              className={`h-7 min-w-[34px] px-2 rounded hidden sm:inline-flex items-center justify-center text-xs font-bold transition cursor-pointer ${
                fontSize === "xlarge" ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              A++
            </button>
          </div>

          {/* Theme Dropdown */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setShowThemeMenu(!showThemeMenu)}
              title="颜色与对比度"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition flex items-center gap-1 text-[11px]"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">对比度</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {showThemeMenu && (
              <div
                className="absolute right-0 mt-2 w-44 bg-slate-800 border border-slate-700 rounded-xl shadow-xl py-1 z-50 text-xs"
                onMouseLeave={() => setShowThemeMenu(false)}
              >
                <button
                  type="button"
                  onClick={() => { onChangeTheme("standard"); setShowThemeMenu(false); }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-700 transition ${
                    theme === "standard" ? "text-blue-400 font-bold" : "text-slate-200"
                  }`}
                >
                  <span>标准模式 (白底)</span>
                  <span className="w-3 h-3 rounded-full bg-white border border-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => { onChangeTheme("inverted"); setShowThemeMenu(false); }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-700 transition ${
                    theme === "inverted" ? "text-blue-400 font-bold" : "text-slate-200"
                  }`}
                >
                  <span>反转对比 (黑底)</span>
                  <span className="w-3 h-3 rounded-full bg-black border border-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={() => { onChangeTheme("yellow-black"); setShowThemeMenu(false); }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-700 transition ${
                    theme === "yellow-black" ? "text-blue-400 font-bold" : "text-slate-200"
                  }`}
                >
                  <span>黄底黑字 (高对比)</span>
                  <span className="w-3 h-3 rounded-full bg-yellow-300 border border-black" />
                </button>
                <button
                  type="button"
                  onClick={() => { onChangeTheme("sepia"); setShowThemeMenu(false); }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-700 transition ${
                    theme === "sepia" ? "text-blue-400 font-bold" : "text-slate-200"
                  }`}
                >
                  <span>羊皮纸 (温和护眼)</span>
                  <span className="w-3 h-3 rounded-full bg-[#fbf0d9] border border-amber-300" />
                </button>
              </div>
            )}
          </div>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "退出全屏" : "进入全屏模考"}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition hidden sm:inline-flex"
          >
            {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          </button>

          {/* Help Button */}
          <button
            type="button"
            onClick={onHelpClick}
            title="机考考场操作指南与快捷键"
            className="hidden sm:flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition items-center gap-1 text-[11px]"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden lg:inline">考场说明</span>
          </button>

          {/* Switch to Standard Mode */}
          <button
            type="button"
            onClick={onToggleLayout}
            title="切换到经典卡片答题模式"
            className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition inline-flex items-center gap-1 text-[11px] flex-shrink-0 whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden lg:inline">卡片模式</span>
          </button>

          {/* Finish Test (Submit) */}
          <button
            type="button"
            onClick={onSubmitClick}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold transition shadow-sm flex items-center gap-1 text-xs whitespace-nowrap flex-shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>交卷</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default IeltsHeader;
