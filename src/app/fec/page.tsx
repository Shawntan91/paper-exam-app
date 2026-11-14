"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  ExternalLink,
  FlaskConical,
  Sparkles,
  Layers,
  HelpCircle,
} from "lucide-react";

export default function FeCPhaseDiagramPage() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch((err) => {
        console.error("Fullscreen request failed", err);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      }).catch((err) => {
        console.error("Exit fullscreen failed", err);
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-screen w-screen overflow-hidden bg-slate-900 text-slate-100"
    >
      {/* Top Navigation Bar */}
      <header className="h-14 bg-slate-900/95 backdrop-blur border-b border-slate-800 flex items-center justify-between gap-3 px-3 sm:px-5 flex-shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/?tab=suda858"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition border border-slate-700 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>返回858题库</span>
          </Link>

          <div className="h-4 w-px bg-slate-800 hidden sm:block shrink-0" />

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm font-bold text-white tracking-tight truncate">
                  铁碳相图与多类型相图交互研学平台
                </h1>
                <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 whitespace-nowrap shrink-0">
                  <Sparkles className="w-2.5 h-2.5" />
                  苏大858材料学专业课特训教具
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden lg:block truncate">
                支持杠杆定律动态求解 · 相变结晶冷却曲线模拟 · 匀晶/共晶/包晶/Fe-Fe₃C相图探针
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/tools/fec/index.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium transition border border-slate-700 whitespace-nowrap shrink-0"
            title="在新标签页独立全屏打开课件"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>独立新窗口</span>
          </a>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-semibold transition shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">退出全屏</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">沉浸全屏</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Interactive Canvas (Iframe) */}
      <main className="flex-1 w-full h-[calc(100vh-56px)] bg-slate-950 relative">
        <div
          id="fec-loading-overlay"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 text-slate-300 gap-3 pointer-events-none transition-opacity duration-300 z-10"
        >
          <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-medium text-slate-400">正在加载铁碳相图交互实验台...</span>
        </div>
        <iframe
          src="/tools/fec/index.html"
          className="w-full h-full border-0 block relative z-20"
          title="材料科学基础铁碳相图交互研学平台"
          allow="fullscreen"
          onLoad={() => {
            const el = document.getElementById("fec-loading-overlay");
            if (el) el.style.opacity = "0";
          }}
        />
      </main>
    </div>
  );
}
