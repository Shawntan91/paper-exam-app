"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BookOpen, HelpCircle, KeyRound, Award, Palette, Database, TrendingUp } from "lucide-react";
import { getVipStatus, VipStatus } from "@/utils/license";
import { getMistakeStats } from "@/utils/mistakeBank";
import ActivationModal from "./ActivationModal";
import BackgroundSettingsModal from "./BackgroundSettingsModal";
import DataBackupModal from "./DataBackupModal";

interface HeaderProps {
  title?: string;
  subtitle?: string;
  rightElement?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  title = "在线选择题考试系统",
  subtitle,
  rightElement,
}) => {
  const [vipStatus, setVipStatus] = useState<VipStatus>({ isVip: false });
  const [showModal, setShowModal] = useState(false);
  const [showBgModal, setShowBgModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [unmasteredCount, setUnmasteredCount] = useState<number>(0);

  useEffect(() => {
    setVipStatus(getVipStatus());

    const updateMistakes = () => {
      setUnmasteredCount(getMistakeStats().unmastered);
    };
    updateMistakes();

    const onVipChange = () => {
      setVipStatus(getVipStatus());
    };

    window.addEventListener("vip-status-changed", onVipChange);
    window.addEventListener("mistake-bank-changed", updateMistakes);
    return () => {
      window.removeEventListener("vip-status-changed", onVipChange);
      window.removeEventListener("mistake-bank-changed", updateMistakes);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 shadow-sm transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center space-x-3 group">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:bg-blue-700 transition">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition">
                {title}
              </h1>
              {subtitle ? (
                <p className="text-xs text-slate-500">{subtitle}</p>
              ) : (
                <p className="text-xs text-slate-500">试卷上传 · 自动提取选择题 · 在线判分</p>
              )}
            </div>
          </Link>

          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* VIP Status & Activation Button */}
            {vipStatus.isVip ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500/15 via-yellow-500/20 to-amber-500/15 border border-amber-300 text-amber-800 text-xs font-bold transition hover:shadow-xs cursor-pointer"
                title="已开通 VIP 学员特权"
              >
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">👑 VIP 学员</span>
                <span className="sm:hidden">VIP</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold transition cursor-pointer"
                title="输入卡密兑换码解锁全部试卷"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">输入卡密</span>
                <span className="sm:hidden">卡密</span>
              </button>
            )}

            {/* 考研词库 Link */}
            <Link
              href="/vocab"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-semibold transition"
              title="考研英语一真题 1000 高频词库 & 熟词僻义"
            >
              <span>📖 词汇</span>
              <span className="hidden sm:inline-block px-1.5 py-0.5 bg-blue-600 text-white rounded-full text-[10px] font-bold leading-none">
                1000
              </span>
            </Link>

            {/* Mistake Bank Link */}
            <Link
              href="/mistakes"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition"
              title="查看我的错题库与一键导出"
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
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
              title="设置网页背景与外观主题"
            >
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span>🎨 背景</span>
            </button>

            {/* Fe-C Phase Diagram Link */}
            <Link
              href="/fec"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-teal-50/90 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
              title="铁碳相图与二元相图交互研学实验台（858材料学王牌教具）"
            >
              <span>🔬 相图</span>
            </Link>

            {/* Study Report Link */}
            <Link
              href="/report"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
              title="查看备考学习周报与做题正确率趋势"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>📈 周报</span>
            </Link>

            {/* Data Backup & Restore Button */}
            <button
              type="button"
              onClick={() => setShowBackupModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-100/90 hover:bg-slate-200/90 border border-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
              title="全站学习数据导出备份与一键还原"
            >
              <Database className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">💾 备份</span>
            </button>

            {rightElement}

            <Link
              href="/"
              className="text-xs text-slate-500 hover:text-slate-800 transition px-2 py-1 rounded flex items-center gap-1 hidden md:flex"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>首页与记录</span>
            </Link>
          </div>
        </div>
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
