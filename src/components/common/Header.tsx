"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BookOpen, HelpCircle, KeyRound, Award, Sparkles } from "lucide-react";
import { getVipStatus, VipStatus } from "@/utils/license";
import ActivationModal from "./ActivationModal";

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

  useEffect(() => {
    setVipStatus(getVipStatus());

    const onVipChange = () => {
      setVipStatus(getVipStatus());
    };

    window.addEventListener("vip-status-changed", onVipChange);
    return () => window.removeEventListener("vip-status-changed", onVipChange);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 shadow-sm">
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

          <div className="flex items-center space-x-3">
            {/* VIP Status & Activation Button */}
            {vipStatus.isVip ? (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500/15 via-yellow-500/20 to-amber-500/15 border border-amber-300 text-amber-800 text-xs font-bold transition hover:shadow-xs cursor-pointer"
                title="已开通 VIP 学员特权"
              >
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>👑 VIP 学员</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold transition cursor-pointer"
                title="输入卡密兑换码解锁全部试卷"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>输入卡密</span>
              </button>
            )}

            {rightElement}

            <Link
              href="/"
              className="text-xs text-slate-500 hover:text-slate-800 transition px-2 py-1 rounded flex items-center gap-1"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>首页与记录</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Activation Modal */}
      <ActivationModal isOpen={showModal} onClose={() => setShowModal(false)} />
    </>
  );
};

export default Header;
