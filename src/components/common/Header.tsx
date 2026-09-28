"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, HelpCircle } from "lucide-react";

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
  return (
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
  );
};

export default Header;
