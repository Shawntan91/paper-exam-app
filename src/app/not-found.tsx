"use client";

import React from "react";
import Link from "next/link";
import { Compass, Home, BookX, BookOpen, Layers, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20 flex flex-col items-center justify-center p-6 text-center select-none font-sans">
      <div className="max-w-md w-full bg-white/90 backdrop-blur-md rounded-3xl border border-slate-200/80 p-8 sm:p-10 shadow-xl shadow-slate-200/50 space-y-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Badge Icon */}
        <div className="w-20 h-20 rounded-3xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto shadow-inner">
          <Compass className="w-10 h-10 animate-spin-slow text-blue-600" />
        </div>

        {/* Status & Title */}
        <div>
          <div className="text-4xl font-black text-slate-800 tracking-tight font-mono">
            404
          </div>
          <h1 className="text-lg font-bold text-slate-800 mt-1">
            页面未找到 · Page Not Found
          </h1>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            抱歉，您访问的页面或试卷可能已被移动、删除或链接输入有误。
          </p>
        </div>

        {/* Quick Navigation Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left text-xs pt-2">
          <Link
            href="/"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-sm"
          >
            <Home className="w-4 h-4 flex-shrink-0" />
            <div className="truncate">
              <div>返回首页</div>
              <div className="text-[10px] text-blue-100 font-normal">继续刷题模考</div>
            </div>
          </Link>

          <Link
            href="/mistakes"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold transition"
          >
            <BookX className="w-4 h-4 text-red-500 flex-shrink-0" />
            <div className="truncate">
              <div>错题复习本</div>
              <div className="text-[10px] text-slate-400 font-normal">温故攻克盲区</div>
            </div>
          </Link>

          <Link
            href="/vocab"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold transition"
          >
            <BookOpen className="w-4 h-4 text-indigo-500 flex-shrink-0" />
            <div className="truncate">
              <div>真题词汇背诵</div>
              <div className="text-[10px] text-slate-400 font-normal">考研1000核心词</div>
            </div>
          </Link>

          <Link
            href="/fec"
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold transition"
          >
            <Layers className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <div className="truncate">
              <div>铁碳相图平台</div>
              <div className="text-[10px] text-slate-400 font-normal">苏大858专属工具</div>
            </div>
          </Link>
        </div>

        {/* Back button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回上一页</span>
          </button>
        </div>
      </div>
    </div>
  );
}
