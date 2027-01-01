"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  HelpCircle,
  KeyRound,
  Award,
  Palette,
  Database,
  TrendingUp,
  Menu,
  X,
  ChevronRight,
  Sparkles,
  FlaskConical,
  Clock,
} from "lucide-react";
import { getVipStatus, VipStatus } from "@/utils/license";
import { getMistakeStats } from "@/utils/mistakeBank";
import {
  TIMER_CHANGED_EVENT,
  loadTimerState,
  computeElapsedMs,
  computeRemainingMs,
  formatClockParts,
} from "@/utils/standaloneTimer";
import ActivationModal from "./ActivationModal";
import BackgroundSettingsModal from "./BackgroundSettingsModal";
import DataBackupModal from "./DataBackupModal";

interface HeaderProps {
  title?: string;
  subtitle?: string;
  rightElement?: React.ReactNode;
  openNavInNewTab?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  title = "在线选择题考试系统",
  subtitle,
  rightElement,
  openNavInNewTab = false,
}) => {
  const navTabProps = openNavInNewTab
    ? { target: "_blank" as const, rel: "noopener noreferrer" }
    : {};
  const [vipStatus, setVipStatus] = useState<VipStatus>({ isVip: false });
  const [showModal, setShowModal] = useState(false);
  const [showBgModal, setShowBgModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [unmasteredCount, setUnmasteredCount] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [runningTimerLabel, setRunningTimerLabel] = useState<string | null>(null);

  useEffect(() => {
    setVipStatus(getVipStatus());

    const updateMistakes = () => {
      setUnmasteredCount(getMistakeStats().unmastered);
    };
    updateMistakes();

    const onVipChange = () => {
      setVipStatus(getVipStatus());
    };

    let timerInterval: ReturnType<typeof setInterval> | null = null;
    const refreshRunningTimer = () => {
      const s = loadTimerState();
      if (!s.running) {
        setRunningTimerLabel(null);
        return;
      }
      const now = Date.now();
      if (s.mode === "stopwatch") {
        const elapsed = computeElapsedMs(s, now);
        setRunningTimerLabel(formatClockParts(elapsed, false).compact);
      } else {
        const rem = computeRemainingMs(s, now);
        if (rem <= 0) {
          setRunningTimerLabel("00:00");
        } else {
          setRunningTimerLabel(formatClockParts(rem, true).compact);
        }
      }
    };

    const syncTimerLoop = () => {
      refreshRunningTimer();
      const s = loadTimerState();
      if (s.running && !timerInterval) {
        timerInterval = setInterval(refreshRunningTimer, 1000);
      } else if (!s.running && timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
    };

    syncTimerLoop();

    window.addEventListener("vip-status-changed", onVipChange);
    window.addEventListener("mistake-bank-changed", updateMistakes);
    window.addEventListener(TIMER_CHANGED_EVENT, syncTimerLoop);
    window.addEventListener("storage", syncTimerLoop);
    return () => {
      window.removeEventListener("vip-status-changed", onVipChange);
      window.removeEventListener("mistake-bank-changed", updateMistakes);
      window.removeEventListener(TIMER_CHANGED_EVENT, syncTimerLoop);
      window.removeEventListener("storage", syncTimerLoop);
      if (timerInterval) clearInterval(timerInterval);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs transition-colors">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand Logo & Title */}
          <Link href="/" className="flex items-center space-x-2 sm:space-x-3 group min-w-0 flex-1 lg:flex-initial">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:bg-blue-700 transition flex-shrink-0">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base md:text-lg font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition truncate max-w-[116px] sm:max-w-none">
                {title}
              </h1>
              {subtitle ? (
                <p className="text-[11px] text-slate-500 truncate hidden md:block">{subtitle}</p>
              ) : (
                <p className="text-[11px] text-slate-500 truncate hidden md:block">
                  试卷上传 · 自动提取选择题 · 在线判分
                </p>
              )}
            </div>
          </Link>

          {/* Desktop Navigation Pill Bar (lg and above) */}
          <div className="hidden lg:flex items-center space-x-1.5 xl:space-x-2">
            {/* VIP Status & Activation Button */}
            {vipStatus.isVip ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500/15 via-yellow-500/20 to-amber-500/15 border border-amber-300 text-amber-800 text-xs font-bold transition hover:shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                title="已开通 VIP 学员特权"
              >
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>VIP 学员</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                title="输入卡密兑换码解锁全部试卷"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>输入卡密</span>
              </button>
            )}

            {/* 雅思专区 Link */}
            <Link
              href="/ielts"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              title="剑桥雅思真题中心（剑15–21 阅读分屏 + 听力精听）"
            >
              <span>🌍 雅思</span>
            </Link>

            {/* 考研词库 Link */}
            <Link
              href="/vocab"
              {...navTabProps}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              title={openNavInNewTab ? "在新标签页打开考研核心词库（不中断听力播放）" : "考研英语真题核心词库 & 熟词僻义"}
            >
              <span>📖 词汇</span>
            </Link>

            {/* Mistake Bank Link */}
            <Link
              href="/mistakes"
              {...navTabProps}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              title={openNavInNewTab ? "在新标签页查看我的错题库（不中断听力播放）" : "查看我的错题库与一键导出"}
            >
              <span>📕 错题</span>
              {unmasteredCount > 0 && (
                <span className="px-1.5 py-0.5 bg-rose-600 text-white rounded-full text-[10px] font-bold leading-none">
                  {unmasteredCount}
                </span>
              )}
            </Link>

            {/* Background / Appearance Button */}
            <button
              type="button"
              onClick={() => setShowBgModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="设置网页背景与外观主题"
            >
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span>背景</span>
            </button>

            {/* Fe-C Phase Diagram Link */}
            <Link
              href="/fec"
              {...navTabProps}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-50/90 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="铁碳相图与二元相图交互研学实验台"
            >
              <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
              <span>相图</span>
            </Link>

            {/* Study Report Link */}
            <Link
              href="/report"
              {...navTabProps}
              className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-full bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="查看备考学习周报与做题正确率趋势"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>周报</span>
            </Link>

            {/* Standalone Timer Link */}
            <Link
              href="/timer"
              {...navTabProps}
              className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                runningTimerLabel
                  ? "bg-orange-50 hover:bg-orange-100 border-orange-300 text-orange-800"
                  : "bg-sky-50/90 hover:bg-sky-100 border-sky-200 text-sky-700"
              }`}
              title={openNavInNewTab ? "在新标签页打开独立计时器（不中断听力播放）" : "独立专注计时器：倒计时 · 正计时秒表 · 番茄专注钟"}
            >
              {runningTimerLabel ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse shrink-0" />
                  <span className="font-mono font-bold">{runningTimerLabel}</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5 text-sky-600" />
                  <span>计时</span>
                </>
              )}
            </Link>

            {/* Data Backup & Restore Button */}
            <button
              type="button"
              onClick={() => setShowBackupModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/90 hover:bg-slate-200/90 border border-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="全站学习数据导出备份与一键还原"
            >
              <Database className="w-3.5 h-3.5 text-blue-600" />
              <span>备份</span>
            </button>

            {rightElement}
          </div>

          {/* Mobile Actions Bar (< lg) */}
          <div className="flex lg:hidden items-center gap-1 sm:gap-2 flex-shrink-0">
            {/* VIP Quick Badge */}
            {vipStatus.isVip ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full bg-amber-500/15 border border-amber-300 text-amber-800 text-[11px] font-bold whitespace-nowrap shrink-0"
                title="已开通 VIP 学员特权"
              >
                👑 VIP
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap shrink-0"
                title="输入卡密"
              >
                卡密
              </button>
            )}

            {/* 雅思 Link */}
            <Link
              href="/ielts"
              className="inline-flex items-center px-2 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              雅思
            </Link>

            {/* 考研词库 Link */}
            <Link
              href="/vocab"
              {...navTabProps}
              className="inline-flex items-center px-2 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              词汇
            </Link>

            {/* 错题 Link with Badge */}
            <Link
              href="/mistakes"
              {...navTabProps}
              className="relative inline-flex items-center gap-1 px-2 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              <span>错题</span>
              {unmasteredCount > 0 && (
                <span className="px-1 py-0.5 bg-rose-600 text-white rounded-full text-[9px] font-bold leading-none">
                  {unmasteredCount}
                </span>
              )}
            </Link>

            {rightElement}

            {/* Hamburger Menu Toggle Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 transition cursor-pointer shrink-0"
              aria-label="展开菜单"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu Sheet */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white/98 backdrop-blur-xl px-4 py-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <span>题库大厅</span>
              </Link>

              <Link
                href="/ielts"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold border border-rose-100"
              >
                <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <span>雅思专区</span>
              </Link>

              <Link
                href="/vocab"
                {...navTabProps}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <span>考研词库</span>
              </Link>

              <Link
                href="/mistakes"
                {...navTabProps}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="flex-1 flex items-center justify-between">
                  <span>错题本</span>
                  {unmasteredCount > 0 && (
                    <span className="px-1.5 py-0.2 bg-rose-600 text-white rounded-full text-[10px] font-bold">
                      {unmasteredCount}
                    </span>
                  )}
                </div>
              </Link>

              <Link
                href="/report"
                {...navTabProps}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <span>学习周报</span>
              </Link>

              <Link
                href="/timer"
                {...navTabProps}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="flex-1 flex items-center justify-between gap-1">
                  <span>计时器</span>
                  {runningTimerLabel && (
                    <span className="px-1.5 py-0.5 bg-orange-500 text-white rounded-full text-[10px] font-mono font-bold leading-none">
                      {runningTimerLabel}
                    </span>
                  )}
                </div>
              </Link>

              <Link
                href="/fec"
                {...navTabProps}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100"
              >
                <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                  <FlaskConical className="w-4 h-4" />
                </div>
                <span>铁碳相图</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowBgModal(true);
                }}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100 text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Palette className="w-4 h-4" />
                </div>
                <span>背景设置</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowBackupModal(true);
                }}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-100 text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                  <Database className="w-4 h-4" />
                </div>
                <span>数据备份</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowModal(true);
                }}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-gradient-to-r from-amber-50 to-amber-100/60 text-amber-900 font-semibold border border-amber-200 text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
                <span>{vipStatus.isVip ? "VIP 权益" : "卡密激活"}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Activation Modal */}
      <ActivationModal isOpen={showModal} onClose={() => setShowModal(false)} />

      {/* Background Settings Modal */}
      <BackgroundSettingsModal isOpen={showBgModal} onClose={() => setShowBgModal(false)} />

      {/* Data Backup & Restore Modal */}
      <DataBackupModal isOpen={showBackupModal} onClose={() => setShowBackupModal(false)} />
    </>
  );
};

export default Header;
