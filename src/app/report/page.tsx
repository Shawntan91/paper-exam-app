"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Clock,
  Target,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Share2,
  Copy,
  ArrowUpRight,
  Award,
  BarChart3,
  Flame,
} from "lucide-react";
import Header from "@/components/common/Header";
import {
  WeeklyReportData,
  getWeeklyReport,
  getStreakDays,
  getDaysUntilExam,
  getStudyGoal,
} from "@/utils/studyTracker";

export default function StudyReportPage() {
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [report, setReport] = useState<WeeklyReportData | null>(null);
  const [streak, setStreak] = useState<number>(0);
  const [daysUntil, setDaysUntil] = useState<number>(50);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [expandedSubjectKey, setExpandedSubjectKey] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<boolean>(false);

  useEffect(() => {
    const refreshReport = () => {
      const data = getWeeklyReport(weekOffset);
      setReport(data);
      setStreak(getStreakDays());
      setDaysUntil(getDaysUntilExam());

      // 默认高亮今天（如果在所选周内）或最近有做题/背词数据的一天，避免默认选中未来无数据的周日
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const todayIdx = data.dailyMetrics.findIndex((d) => d.dateStr === todayStr);

      if (weekOffset === 0 && todayIdx !== -1) {
        setSelectedDayIndex(todayIdx);
      } else {
        let lastActiveIdx = -1;
        for (let i = data.dailyMetrics.length - 1; i >= 0; i--) {
          if (data.dailyMetrics[i].questions > 0 || data.dailyMetrics[i].timeMinutes > 0) {
            lastActiveIdx = i;
            break;
          }
        }
        setSelectedDayIndex(lastActiveIdx !== -1 ? lastActiveIdx : (todayIdx !== -1 ? todayIdx : data.dailyMetrics.length - 1));
      }
    };

    refreshReport();
    window.addEventListener("paper-server-hydrated", refreshReport);
    window.addEventListener("paper-recent-exams-changed", refreshReport);
    window.addEventListener("paper-study-records-changed", refreshReport);
    return () => {
      window.removeEventListener("paper-server-hydrated", refreshReport);
      window.removeEventListener("paper-recent-exams-changed", refreshReport);
      window.removeEventListener("paper-study-records-changed", refreshReport);
    };
  }, [weekOffset]);

  if (!report) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-slate-500 text-sm animate-pulse">正在生成周报统计数据...</div>
        </div>
      </div>
    );
  }

  const selectedDay = selectedDayIndex !== null ? report.dailyMetrics[selectedDayIndex] : null;

  // 复制周报文本
  const handleCopySummary = () => {
    const summaryText = `【考研备考周报 · 第${report.weekNumber}周】\n` +
      `📅 周期: ${report.fullDateRange}\n` +
      `⏱️ 专注刷题: ${report.totalTimeMinutes} 分钟\n` +
      `🎯 做题总量: ${report.totalQuestions} 题 (正确 ${report.totalCorrect} 题)\n` +
      `📊 综合正确率: ${report.overallAccuracy}%\n` +
      `📖 词汇背诵: ${report.totalVocab} 词\n` +
      `🔥 连续打卡: ${streak} 天 | 距初试还剩: ${Math.max(0, daysUntil)} 天\n` +
      `—— 来自 paper-exam-app 考研智能真题库`;

    navigator.clipboard.writeText(summaryText);
    setCopyToast(true);
    setTimeout(() => setCopyToast(false), 2500);
  };

  // SVG 趋势图表参数计算
  const maxQuestions = Math.max(30, ...report.dailyMetrics.map((d) => d.questions));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-indigo-600 transition">
              首页题库
            </Link>
            <span>/</span>
            <span className="text-slate-800 font-bold">学习周报与正确率趋势</span>
          </div>

          {/* 周切换控制器 */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev - 1)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
              title="查看上一周报表"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">上一周</span>
            </button>

            <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-black font-mono">
              第 {report.weekNumber} 周 ({report.startDate} ~ {report.endDate})
            </div>

            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev + 1)}
              disabled={report.isCurrentWeek}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="查看下一周报表"
            >
              <span className="hidden sm:inline">下一周</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            {!report.isCurrentWeek && (
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>本周</span>
              </button>
            )}
          </div>
        </div>

        {/* Page Hero Header */}
        <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-white/10 to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-bold tracking-wider">
                  周报学情分析
                </span>
                <span className="flex items-center gap-1 text-xs text-amber-300 font-bold">
                  <Flame className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  连续打卡 {streak} 天
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2">
                <span>{report.year} 年第 {report.weekNumber} 周备考学情分析</span>
              </h1>
              <p className="text-xs sm:text-sm text-indigo-200 mt-2 max-w-xl leading-relaxed">
                时间周期：{report.fullDateRange}。系统自动记录做题量、作答正确率波动及做题时长，助力精准冲刺。
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copyToast ? "已复制到剪贴板！" : "分享周报总结"}</span>
              </button>

              <Link
                href="/mistakes"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-900 hover:bg-indigo-50 text-xs font-black transition shadow-md cursor-pointer"
              >
                <span>复盘错题本</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* 1. 4 大核心指标看板 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: 学习时长 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
              <span className="font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-500" />
                <span>专注时长</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">周累计</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {Math.floor(report.totalTimeMinutes / 60)}
              <span className="text-xs font-normal text-slate-500 ml-1">小时</span>{" "}
              {report.totalTimeMinutes % 60}
              <span className="text-xs font-normal text-slate-500 ml-1">分</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
              <span>环比上周: </span>
              <span
                className={`font-bold font-mono ${
                  report.prevWeekComparison.timeDiffMinutes >= 0 ? "text-emerald-600" : "text-slate-500"
                }`}
              >
                {report.prevWeekComparison.timeDiffMinutes >= 0 ? "+" : ""}
                {report.prevWeekComparison.timeDiffMinutes} 分钟
              </span>
            </div>
          </div>

          {/* Card 2: 刷题总量 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
              <span className="font-bold flex items-center gap-1.5">
                <Target className="w-4 h-4 text-indigo-500" />
                <span>刷题总量</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">总题数</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {report.totalQuestions}
              <span className="text-xs font-normal text-slate-500 ml-1">道</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2">
              正确 <strong className="text-emerald-600 font-bold font-mono">{report.totalCorrect}</strong> 题 · 
              错误 <strong className="text-rose-500 font-bold font-mono">{report.totalQuestions - report.totalCorrect}</strong> 题
              {report.examsCompleted > 0 && (
                <span> · 含 <strong className="text-indigo-600 font-bold font-mono">{report.examsCompleted}</strong> 套模考整卷</span>
              )}
            </div>
          </div>

          {/* Card 3: 综合正确率 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
              <span className="font-bold flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <span>综合正确率</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">及格线 60%</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 font-mono">
              {report.overallAccuracy}
              <span className="text-xs font-normal text-slate-500 ml-1">%</span>
            </div>
            <div className="text-[11px] mt-2 flex flex-col gap-1">
              <div>
                {report.overallAccuracy >= 60 ? (
                  <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    已达及格标准线
                  </span>
                ) : (
                  <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60 inline-flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                    建议强化基础错题
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-400">
                口径：正确率 = 正确题数 / 总做题数
              </span>
            </div>
          </div>

          {/* Card 4: 词汇背诵 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
              <span className="font-bold flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-pink-500" />
                <span>核心词汇</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">1308考研核心词</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {report.totalVocab}
              <span className="text-xs font-normal text-slate-500 ml-1">词</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2">
              本周背诵 <strong className="text-pink-600 font-bold font-mono">{report.totalVocab}</strong> 词 · 目标 1308 核心词库
            </div>
          </div>
        </div>

        {/* 2. 核心图表: 周一至周日刷题量与正确率趋势图 (SVG 原生双轴图) */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-7 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600" />
                <h3 className="font-black text-slate-900 text-base sm:text-lg">
                  每日做题量与正确率趋势双轴图
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                柱状图展示每日刷题数，折线展示作答正确率波动，点击单日查看详细数据
              </p>
            </div>

            {/* 图例 */}
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-blue-400" />
                <span className="text-slate-600">做题量 (题)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="text-slate-600">正确率 (%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-b border-dashed border-emerald-400" />
                <span className="text-emerald-700 font-medium text-[11px]">及格线 60%</span>
              </div>
            </div>
          </div>

          {/* SVG 图表渲染容器 */}
          <div className="w-full overflow-x-auto pt-4 pb-2">
            <svg
              viewBox="0 0 700 240"
              className="w-full min-w-[550px] h-56 select-none font-sans"
            >
              {/* 背景参考横线与左侧Y轴标签 */}
              <line x1="72" y1="30" x2="680" y2="30" stroke="#f1f5f9" strokeWidth="1" />
              <text x="66" y="34" textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="monospace">
                100%
              </text>
              <line x1="72" y1="80" x2="680" y2="80" stroke="#f1f5f9" strokeWidth="1" />
              <line x1="72" y1="130" x2="680" y2="130" stroke="#f1f5f9" strokeWidth="1" />
              <line x1="72" y1="180" x2="680" y2="180" stroke="#e2e8f0" strokeWidth="1" />
              <text x="66" y="183" textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="monospace">
                0%
              </text>

              {/* 60% 及格基准线（左侧独立轴区标注，避免与周一柱状图/数值重叠） */}
              <line
                x1="72"
                y1="90"
                x2="680"
                y2="90"
                stroke="rgba(16, 185, 129, 0.45)"
                strokeDasharray="4 4"
                strokeWidth="1.5"
              />
              <text x="66" y="93" textAnchor="end" fill="#059669" fontSize="9.5" fontWeight="bold">
                及格 60%
              </text>

              {/* 1. 柱状图：每日做题量 */}
              {report.dailyMetrics.map((day, idx) => {
                const xCenter = 114 + 86 * idx;
                const barWidth = 32;
                const barHeight = day.questions > 0 ? Math.max(6, (day.questions / maxQuestions) * 110) : 0;
                const barY = 180 - barHeight;
                const isSelected = selectedDayIndex === idx;

                return (
                  <g
                    key={day.dateStr}
                    onClick={() => setSelectedDayIndex(idx)}
                    className="cursor-pointer group"
                  >
                    {/* 背景透明触发区（不绘制贯穿全高的竖带，避免 0 题日看起来像柱子） */}
                    <rect
                      x={xCenter - 40}
                      y="15"
                      width="80"
                      height="190"
                      fill="transparent"
                      rx="12"
                      className="transition-colors group-hover:fill-slate-100/50"
                    />
                    {/* 选中日底部标签胶囊高亮（与数据柱视觉彻底分离） */}
                    {isSelected && (
                      <rect
                        x={xCenter - 22}
                        y="185"
                        width="44"
                        height="20"
                        rx="6"
                        fill="rgba(99, 102, 241, 0.12)"
                        stroke="#6366f1"
                        strokeWidth="1.2"
                      />
                    )}

                    {/* 实体柱：仅在当日本周有做题时绘制高度 > 0 的蓝色柱子 */}
                    {day.questions > 0 ? (
                      <rect
                        x={xCenter - barWidth / 2}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx="8"
                        fill={isSelected ? "#3b82f6" : "#93c5fd"}
                        className="transition-all duration-300 group-hover:fill-blue-500"
                      />
                    ) : (
                      <line
                        x1={xCenter - barWidth / 2}
                        y1="180"
                        x2={xCenter + barWidth / 2}
                        y2="180"
                        stroke="#cbd5e1"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    )}

                    {/* 柱顶数字 */}
                    {day.questions > 0 && (
                      <text
                        x={xCenter}
                        y={barY - 6}
                        textAnchor="middle"
                        fill="#2563eb"
                        fontSize="11"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        {day.questions}
                      </text>
                    )}

                    {/* X 轴日期标签 */}
                    <text
                      x={xCenter}
                      y="202"
                      textAnchor="middle"
                      fill={isSelected ? "#1e1b4b" : "#475569"}
                      fontSize="12"
                      fontWeight={isSelected ? "900" : "bold"}
                    >
                      {day.dayLabel}
                    </text>
                    <text
                      x={xCenter}
                      y="218"
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {day.dateStr.slice(5)}
                    </text>
                  </g>
                );
              })}

              {/* 2. 折线图：正确率曲线 */}
              {(() => {
                const points: { x: number; y: number; acc: number }[] = [];
                report.dailyMetrics.forEach((d, idx) => {
                  if (d.accuracy !== null) {
                    const x = 114 + 86 * idx;
                    const y = 180 - (d.accuracy / 100) * 150;
                    points.push({ x, y, acc: d.accuracy });
                  }
                });

                if (points.length === 0) return null;

                const pathData = points
                  .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
                  .join(" ");

                return (
                  <g>
                    {/* 折线 */}
                    <path
                      d={pathData}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="3.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />

                    {/* 数据点圆圈与数值 */}
                    {points.map((p, i) => (
                      <g key={i}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="5"
                          fill="#ffffff"
                          stroke="#10b981"
                          strokeWidth="3"
                        />
                        <text
                          x={p.x}
                          y={p.y - 10}
                          textAnchor="middle"
                          fill="#059669"
                          fontSize="11"
                          fontWeight="900"
                          fontFamily="monospace"
                        >
                          {p.acc}%
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* 单日高亮交互详情卡片 */}
          {selectedDay && (
            <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0">
                  {selectedDay.dayShort}
                </span>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {selectedDay.dateStr} ({selectedDay.dayLabel}) 学情明细
                  </h4>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    当日专注学习: <strong className="text-slate-800">{selectedDay.timeMinutes}</strong> 分钟
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 self-end sm:self-auto font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px]">做题量</span>
                  <span className="font-bold text-blue-700 text-sm">{selectedDay.questions} 题</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">答对题数</span>
                  <span className="font-bold text-emerald-700 text-sm">{selectedDay.correct} 题</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">当日正确率</span>
                  <span className="font-bold text-indigo-700 text-sm">
                    {selectedDay.accuracy !== null ? `${selectedDay.accuracy}%` : "-"}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3. 科目细分能力分布 */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-7 shadow-xs space-y-4">
          {(() => {
            const subjectQuestionsSum = report.subjectBreakdown.reduce(
              (acc, s) => acc + s.questions,
              0
            );
            const hasSumMismatch =
              report.subjectBreakdown.length > 0 &&
              subjectQuestionsSum !== report.totalQuestions;

            return (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-slate-900 text-base sm:text-lg flex items-center gap-2">
                    <span>各科目做题量与掌握度细分</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    追踪英语、数学、政治与专业课各个科目的做题量与正答率（正确率 = 正确题数 / 总做题数，点击卡片可展开明细）
                  </p>
                </div>
                {hasSumMismatch ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-300 px-3 py-1 rounded-full">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    汇总校验异常：各科合计 {subjectQuestionsSum} 题 ≠ 周总计 {report.totalQuestions} 题
                  </span>
                ) : report.subjectBreakdown.length > 0 ? (
                  <span className="text-[11px] font-mono text-slate-400">
                    各科合计 {subjectQuestionsSum} / 周总计 {report.totalQuestions} 题
                  </span>
                ) : null}
              </div>
            );
          })()}

          {report.subjectBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {report.subjectBreakdown.map((subj) => {
                const isExpanded = expandedSubjectKey === subj.key;
                const hasDetails = Boolean(subj.details && subj.details.length > 0);
                return (
                  <div
                    key={subj.key}
                    onClick={() =>
                      hasDetails &&
                      setExpandedSubjectKey((prev) =>
                        prev === subj.key ? null : subj.key
                      )
                    }
                    className={`p-4 rounded-2xl border bg-slate-50/50 flex flex-col justify-between space-y-3 transition ${
                      hasDetails
                        ? "cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/20"
                        : ""
                    } ${
                      isExpanded
                        ? "border-indigo-300 ring-2 ring-indigo-100"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{subj.icon}</span>
                        <h4 className="font-bold text-slate-900 text-sm">{subj.name}</h4>
                        {hasDetails && (
                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-0.5">
                            ({subj.details!.length}项)
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          subj.accuracyRate >= 80
                            ? "bg-emerald-100 text-emerald-800"
                            : subj.accuracyRate >= 60
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        正确率 {subj.accuracyRate}%
                      </span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>做题进度（正确 / 总题数）</span>
                        <span className="font-mono">
                          {subj.correct} / {subj.questions} 题
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                          style={{ width: `${subj.accuracyRate}%` }}
                        />
                      </div>
                    </div>

                    {isExpanded && hasDetails && (
                      <div
                        className="pt-2.5 mt-1 border-t border-slate-200/80 space-y-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-[11px] font-bold text-slate-500">
                          来源明细：
                        </div>
                        {subj.details!.map((d, idx) => (
                          <div
                            key={`${subj.key}-detail-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs bg-white px-2.5 py-1.5 rounded-lg border border-slate-100"
                          >
                            <div className="min-w-0 truncate text-slate-700">
                              <span className="text-[10px] font-mono text-slate-400 mr-1.5">
                                {d.dateStr.slice(5)}
                              </span>
                              <span className="truncate">{d.label}</span>
                            </div>
                            <span className="font-mono text-[11px] font-semibold text-slate-600 shrink-0">
                              {d.correct}/{d.questions} 题
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              本周暂无各科目答题明细，完成任意一套考卷后即可自动生成科目能力雷达！
            </div>
          )}
        </div>

        {/* 4. 备考建议与快捷行动卡片 */}
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50/60 border border-emerald-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                AI 备考建议：保持答题节奏，聚焦高频错题
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                建议每周完成至少 2~3 套完整真题客观题，并在做完后 24 小时内对错题进行二刷巩固。
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              继续刷题
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
