"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Flame,
  Calendar,
  Clock,
  Target,
  BookOpen,
  TrendingUp,
  Settings,
  CheckCircle2,
  Sparkles,
  ChevronRight,
  X,
  Award,
} from "lucide-react";
import {
  StudyGoal,
  DailyStudyRecord,
  HeatmapDayItem,
  getStudyGoal,
  saveStudyGoal,
  getDailyRecord,
  getDaysUntilExam,
  getStreakDays,
  getHeatmapData,
  recalibrateStudyStats,
} from "@/utils/studyTracker";

const DEFAULT_STUDY_GOAL_SSR: StudyGoal = {
  targetExamName: "2027 考研初试",
  targetDate: "2026-12-20",
  targetScore: 380,
  dailyWordGoal: 20,
  dailyTimeGoalMinutes: 45,
  dailyQuestionsGoal: 30,
};

const DEFAULT_DAILY_RECORD_SSR: DailyStudyRecord = {
  date: "",
  questionsCount: 0,
  correctCount: 0,
  timeSpentSeconds: 0,
  vocabCount: 0,
  examsCompleted: 0,
};

export const StudyDashboardBanner: React.FC = () => {
  const [goal, setGoal] = useState<StudyGoal>(DEFAULT_STUDY_GOAL_SSR);
  const [todayRecord, setTodayRecord] = useState<DailyStudyRecord>(DEFAULT_DAILY_RECORD_SSR);
  const [streak, setStreak] = useState<number>(0);
  const [heatmap, setHeatmap] = useState<HeatmapDayItem[]>([]);
  const [daysUntil, setDaysUntil] = useState<number>(50);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [hoveredDay, setHoveredDay] = useState<HeatmapDayItem | null>(null);

  // 临时表单状态
  const [editGoal, setEditGoal] = useState<StudyGoal>(goal);

  const refreshData = () => {
    const currentGoal = getStudyGoal();
    setGoal(currentGoal);
    setEditGoal(currentGoal);
    setTodayRecord(getDailyRecord());
    setStreak(getStreakDays());
    setHeatmap(getHeatmapData(35));
    setDaysUntil(getDaysUntilExam(currentGoal.targetDate));
  };

  useEffect(() => {
    refreshData();

    const handleUpdate = () => refreshData();
    window.addEventListener("paper-study-records-changed", handleUpdate);
    window.addEventListener("paper-study-tracker-updated", handleUpdate);
    window.addEventListener("paper-recent-exams-changed", handleUpdate);
    window.addEventListener("vocab-records-changed", handleUpdate);
    window.addEventListener("user-progress-changed", handleUpdate);

    return () => {
      window.removeEventListener("paper-study-records-changed", handleUpdate);
      window.removeEventListener("paper-study-tracker-updated", handleUpdate);
      window.removeEventListener("paper-recent-exams-changed", handleUpdate);
      window.removeEventListener("vocab-records-changed", handleUpdate);
      window.removeEventListener("user-progress-changed", handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (!showSettingsModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSettingsModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSettingsModal]);

  // 进度计算
  const wordPercent = Math.min(100, Math.round((todayRecord.vocabCount / (goal.dailyWordGoal || 20)) * 100));
  const timeMinutes = Math.round(todayRecord.timeSpentSeconds / 60);
  const timePercent = Math.min(100, Math.round((timeMinutes / (goal.dailyTimeGoalMinutes || 45)) * 100));
  const questionsPercent = Math.min(
    100,
    Math.round((todayRecord.questionsCount / (goal.dailyQuestionsGoal || 30)) * 100)
  );

  // 综合达成项数 (0 ~ 3)
  const completedGoalsCount =
    (wordPercent >= 100 ? 1 : 0) + (timePercent >= 100 ? 1 : 0) + (questionsPercent >= 100 ? 1 : 0);

  // 35 天热力图统计
  const totalHeatmapQuestions = heatmap.reduce((acc, d) => acc + d.questionsCount, 0);
  const activeDaysCount = heatmap.filter((d) => d.level > 0).length;
  const totalHeatmapHours = (
    heatmap.reduce((acc, d) => acc + d.timeMinutes, 0) / 60
  ).toFixed(1);

  // 保存设置
  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    saveStudyGoal(editGoal);
    setShowSettingsModal(false);
  };

  return (
    <section className="mb-8">
      <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden transition-all">
        {/* Top Gradient Banner / Header */}
        <div className="p-4 sm:p-6 bg-gradient-to-r from-indigo-50/80 via-white to-pink-50/60 border-b border-slate-100">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* 1. 考研倒计时看板 (5 Cols) */}
            <div className="lg:col-span-5 flex items-center justify-between gap-2.5 sm:gap-5 border-b lg:border-b-0 lg:border-r border-slate-200/80 pb-5 lg:pb-0 lg:pr-6">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex flex-col items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider opacity-90">
                      {daysUntil >= 0 ? "倒计时" : "已考完"}
                    </span>
                    <span className="text-lg sm:text-2xl font-black font-mono leading-none mt-0.5">
                      {daysUntil >= 0 ? `D-${daysUntil}` : `+${Math.abs(daysUntil)}`}
                    </span>
                    <span className="text-[9px] opacity-80 mt-0.5">天</span>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-md border border-indigo-200/60 whitespace-nowrap">
                      {goal.targetExamName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSettingsModal(true)}
                      className="text-slate-400 hover:text-indigo-600 transition p-1 cursor-pointer shrink-0"
                      title="自定义考研目标与每日任务量"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 mt-1 flex items-center gap-1 whitespace-nowrap">
                    <span>目标分:</span>
                    <span className="text-indigo-600 font-mono text-base sm:text-lg">{goal.targetScore}</span>
                    <span className="text-xs font-normal text-slate-500">分+</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    考期: <span className="font-mono">{goal.targetDate}</span> · 距初试还剩{" "}
                    <strong className="text-indigo-700 font-bold">{Math.max(0, daysUntil)}</strong> 天
                  </p>
                </div>
              </div>

              {/* 移动端快速设置入口 */}
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="lg:hidden text-xs text-indigo-700 font-bold px-2.5 sm:px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                设定目标
              </button>
            </div>

            {/* 2. 今日三维打卡进度 (7 Cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 border border-amber-300/80 text-xs font-bold">
                    <Flame className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                    <span>连续打卡 {streak} 天</span>
                  </div>
                  {completedGoalsCount >= 2 && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      今日状态火热
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <Link
                    href="/timer"
                    className="text-xs font-bold text-sky-600 hover:text-sky-800 transition flex items-center gap-1 group cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>专注计时器</span>
                  </Link>
                  <span className="text-slate-300">|</span>
                  <Link
                    href="/report"
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition flex items-center gap-1 group cursor-pointer"
                  >
                    <span>查看学习周报</span>
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                </div>
              </div>

              {/* 3 个任务进度条 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* 任务 1: 今日背词 */}
                <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-slate-600 font-medium flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-pink-500" />
                      <span>今日背词</span>
                    </span>
                    <span className="font-mono font-bold text-slate-800">
                      {todayRecord.vocabCount}/{goal.dailyWordGoal}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${
                        wordPercent >= 100 ? "bg-emerald-500" : "bg-gradient-to-r from-pink-500 to-rose-500"
                      }`}
                      style={{ width: `${wordPercent}%` }}
                    />
                  </div>
                </div>

                {/* 任务 2: 刷题时长 */}
                <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-slate-600 font-medium flex items-center gap-1">
                      <Clock className="w-3 h-3 text-blue-500" />
                      <span>专注刷题</span>
                    </span>
                    <span className="font-mono font-bold text-slate-800">
                      {timeMinutes}/{goal.dailyTimeGoalMinutes}分钟
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${
                        timePercent >= 100 ? "bg-emerald-500" : "bg-gradient-to-r from-blue-500 to-indigo-500"
                      }`}
                      style={{ width: `${timePercent}%` }}
                    />
                  </div>
                </div>

                {/* 任务 3: 做题数量 */}
                <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-slate-600 font-medium flex items-center gap-1">
                      <Target className="w-3 h-3 text-amber-500" />
                      <span>做题数量</span>
                    </span>
                    <span className="font-mono font-bold text-slate-800">
                      {todayRecord.questionsCount}/{goal.dailyQuestionsGoal}题
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${
                        questionsPercent >= 100 ? "bg-emerald-500" : "bg-gradient-to-r from-amber-500 to-orange-500"
                      }`}
                      style={{ width: `${questionsPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: 35-Day Learning Heatmap (GitHub 잔디/打卡草坪) */}
        <div className="p-4 sm:p-6 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                最近 5 周学习热力图 (35天打卡记录)
              </h4>
              <span className="text-[11px] text-slate-400">
                做题、背词自动点亮格子
              </span>
            </div>

            {/* 颜色标尺与图例 */}
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 self-end sm:self-auto">
              <span>少</span>
              <span className="w-3 h-3 rounded-xs bg-slate-200 border border-slate-300/80" />
              <span className="w-3 h-3 rounded-xs bg-emerald-200 border border-emerald-300/80" />
              <span className="w-3 h-3 rounded-xs bg-emerald-300 border border-emerald-400/80" />
              <span className="w-3 h-3 rounded-xs bg-emerald-400 border border-emerald-500/80" />
              <span className="w-3 h-3 rounded-xs bg-emerald-700 border border-emerald-800/80" />
              <span>多</span>
            </div>
          </div>

          {/* Heatmap Grid (35 Blocks) */}
          <div className="relative">
            <div className="grid grid-cols-7 sm:grid-cols-7 md:grid-cols-7 lg:grid-cols-7 gap-1 sm:gap-2">
              {heatmap.map((item, idx) => {
                const isToday = idx === heatmap.length - 1;
                // 色块等级映射：保障各活跃等级文字与背景高对比可读性
                let bgClass = "bg-slate-200/90 text-slate-700 border-slate-300/60 hover:border-slate-400";
                let subLabelClass = "text-slate-600";
                if (item.level === 1) {
                  bgClass = "bg-emerald-200 text-emerald-950 border-emerald-300/70 hover:border-emerald-500 heatmap-cell-active";
                  subLabelClass = "text-emerald-900";
                }
                if (item.level === 2) {
                  bgClass = "bg-emerald-300 text-emerald-950 border-emerald-400/70 hover:border-emerald-600 heatmap-cell-active";
                  subLabelClass = "text-emerald-950";
                }
                if (item.level === 3) {
                  bgClass = "bg-emerald-400 text-slate-950 border-emerald-500/80 hover:border-emerald-700 heatmap-cell-active";
                  subLabelClass = "text-slate-900 font-semibold";
                }
                if (item.level === 4) {
                  bgClass = "bg-emerald-700 text-white border-emerald-800 shadow-xs hover:border-emerald-900 heatmap-cell-high";
                  subLabelClass = "text-emerald-100";
                }

                return (
                  <div
                    key={item.date}
                    onMouseEnter={() => setHoveredDay(item)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className={`relative rounded-lg sm:rounded-xl border p-1 sm:p-2 text-center transition-all cursor-pointer select-none flex flex-col justify-between h-12 sm:h-16 group ${bgClass} ${
                      isToday ? "ring-2 ring-indigo-500/90 shadow-md scale-102" : ""
                    }`}
                  >
                    {/* Top Date Label */}
                    <div className="flex items-center justify-between text-[10px] font-mono leading-none">
                      <span className="font-bold">{item.dayNumber}</span>
                      {isToday && (
                        <span className="text-[8px] px-1 py-0.2 rounded font-black bg-indigo-600 text-white shadow-2xs">
                          今
                        </span>
                      )}
                    </div>

                    {/* Middle Score / Info */}
                    <div className="text-[10px] font-bold font-mono">
                      {item.questionsCount > 0 ? (
                        <span>{item.questionsCount}题</span>
                      ) : item.vocabCount > 0 ? (
                        <span>{item.vocabCount}词</span>
                      ) : (
                        <span className={subLabelClass}>-</span>
                      )}
                    </div>

                    {/* Weekday indicator */}
                    <div className={`text-[9px] font-medium ${subLabelClass}`}>
                      {["日", "一", "二", "三", "四", "五", "六"][item.dayOfWeek]}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Interactive Tooltip Card */}
            {hoveredDay && (
              <div className="mt-2.5 p-2.5 bg-slate-900 text-white text-xs rounded-xl shadow-lg border border-slate-700 flex items-center justify-between animate-in fade-in duration-150">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-emerald-400 font-mono">{hoveredDay.date}</span>
                  <span>{hoveredDay.tooltip}</span>
                </div>
                <span className="text-[11px] text-slate-400">活跃等级: L{hoveredDay.level}</span>
              </div>
            )}
          </div>

          {/* Bottom Stats Footer */}
          <div className="mt-4 pt-3.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-4 flex-wrap">
              <span>
                35天内打卡活跃:{" "}
                <strong className="text-emerald-700 font-bold">{activeDaysCount}</strong> / 35 天
              </span>
              <span>·</span>
              <span>
                近35天累计做题:{" "}
                <strong className="text-slate-900 font-bold font-mono">{totalHeatmapQuestions}</strong> 题
              </span>
              <span>·</span>
              <span>
                刷题时长:{" "}
                <strong className="text-slate-900 font-bold font-mono">{totalHeatmapHours}</strong> 小时
              </span>
            </div>

            <Link
              href="/report"
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 transition"
            >
              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
              <span>查看周趋势图表与各科能力雷达 →</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 设定考研目标 Modal */}
      {showSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-goal-modal-title"
          onClick={() => setShowSettingsModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-600" />
                <h3 id="study-goal-modal-title" className="font-bold text-slate-900 text-base">考研备考目标设置</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  目标考试名称
                </label>
                <input
                  type="text"
                  value={editGoal.targetExamName}
                  onChange={(e) =>
                    setEditGoal({ ...editGoal, targetExamName: e.target.value })
                  }
                  required
                  placeholder="如：2027 考研初试 / 英语一专项强化"
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    初试目标日期
                  </label>
                  <input
                    type="date"
                    value={editGoal.targetDate}
                    onChange={(e) =>
                      setEditGoal({ ...editGoal, targetDate: e.target.value })
                    }
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    目标总分 (分)
                  </label>
                  <input
                    type="number"
                    min="100"
                    max="500"
                    value={editGoal.targetScore}
                    onChange={(e) =>
                      setEditGoal({ ...editGoal, targetScore: parseInt(e.target.value) || 380 })
                    }
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-800 block mb-2">
                  每日打卡定量目标
                </span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">
                      每日背词 (个)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="100"
                      value={editGoal.dailyWordGoal}
                      onChange={(e) =>
                        setEditGoal({ ...editGoal, dailyWordGoal: parseInt(e.target.value) || 20 })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-center font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">
                      每日时长 (分钟)
                    </label>
                    <input
                      type="number"
                      min="10"
                      max="300"
                      value={editGoal.dailyTimeGoalMinutes}
                      onChange={(e) =>
                        setEditGoal({
                          ...editGoal,
                          dailyTimeGoalMinutes: parseInt(e.target.value) || 45,
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-center font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1">
                      每日做题 (题)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="150"
                      value={editGoal.dailyQuestionsGoal}
                      onChange={(e) =>
                        setEditGoal({
                          ...editGoal,
                          dailyQuestionsGoal: parseInt(e.target.value) || 30,
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-center font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    recalibrateStudyStats();
                    refreshData();
                  }}
                  className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition cursor-pointer"
                >
                  校准今日统计
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition cursor-pointer"
                  >
                    保存目标
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default StudyDashboardBanner;
