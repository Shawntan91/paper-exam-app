"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import Header from "@/components/common/Header";
import {
  Play,
  Pause,
  RotateCcw,
  Flag,
  Clock,
  Timer as TimerIcon,
  Hourglass,
  Coffee,
  Flame,
  Volume2,
  VolumeX,
  Bell,
  BellOff,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Trash2,
  Plus,
  SkipForward,
  Sparkles,
  Keyboard,
  Tag,
  History,
  ArrowLeft,
} from "lucide-react";
import {
  TimerMode,
  PomodoroPhase,
  TimerSessionLog,
  StandaloneTimerState,
  DEFAULT_TIMER_STATE,
  COUNTDOWN_PRESETS,
  POMODORO_PRESETS,
  QUICK_TASK_TAGS,
  loadTimerState,
  saveTimerState,
  loadTimerHistory,
  appendTimerHistory,
  deleteTimerHistoryItem,
  clearTimerHistory,
  computeElapsedMs,
  getTargetMs,
  computeRemainingMs,
  formatClockParts,
  formatDurationHuman,
  getModeDisplayName,
  playTimerChime,
  triggerDesktopNotification,
} from "@/utils/standaloneTimer";

export default function StandaloneTimerPage() {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<StandaloneTimerState>(DEFAULT_TIMER_STATE);
  const [history, setHistory] = useState<TimerSessionLog[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [zenMode, setZenMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // 自定义倒计时输入框状态
  const [customHours, setCustomHours] = useState<number>(0);
  const [customMinutes, setCustomMinutes] = useState<number>(45);
  const [customSeconds, setCustomSeconds] = useState<number>(0);

  // 番茄钟自定义面板展开状态
  const [showPomoSettings, setShowPomoSettings] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const completingRef = useRef<boolean>(false);

  const showToastMessage = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // 初始化读取 localStorage
  useEffect(() => {
    const loaded = loadTimerState();
    setState(loaded);
    setHistory(loadTimerHistory());
    setNowMs(Date.now());

    const totalSec = Math.round(loaded.countdownDurationMs / 1000);
    setCustomHours(Math.floor(totalSec / 3600));
    setCustomMinutes(Math.floor((totalSec % 3600) / 60));
    setCustomSeconds(totalSec % 60);

    setMounted(true);
  }, []);

  // 更新并持久化状态
  const updateState = useCallback(
    (updater: (prev: StandaloneTimerState) => StandaloneTimerState) => {
      setState((prev) => {
        const next = updater(prev);
        saveTimerState(next);
        return next;
      });
    },
    []
  );

  // 处理倒计时 / 番茄钟结束
  const handlePhaseFinish = useCallback(
    (finishedState: StandaloneTimerState, currentNow: number) => {
      if (completingRef.current) return;
      completingRef.current = true;

      const targetMs = getTargetMs(finishedState);
      const durationSec = Math.max(1, Math.round(targetMs / 1000));
      const modeName = getModeDisplayName(finishedState.mode, finishedState.pomodoroPhase);
      const taskLabel = finishedState.label.trim() || modeName;

      // 记录历史（番茄短/长休也可选记录，或记录所有阶段方便复盘）
      const nextHistory = appendTimerHistory({
        mode: finishedState.mode,
        pomodoroPhase:
          finishedState.mode === "pomodoro" ? finishedState.pomodoroPhase : undefined,
        label: taskLabel,
        durationSeconds: durationSec,
        targetSeconds: durationSec,
        completedAt: currentNow,
      });
      setHistory(nextHistory);

      if (finishedState.soundEnabled) {
        playTimerChime(
          finishedState.mode === "pomodoro" && finishedState.pomodoroPhase !== "focus"
            ? "break"
            : "finish"
        );
      }

      if (finishedState.notifyEnabled) {
        triggerDesktopNotification(
          `${modeName} 已完成`,
          `「${taskLabel}」本次计时 ${formatDurationHuman(durationSec)}`
        );
      }

      updateState((prev) => {
        if (prev.mode === "pomodoro") {
          const wasFocus = prev.pomodoroPhase === "focus";
          const nextCycles = wasFocus
            ? prev.pomodoroCompletedCycles + 1
            : prev.pomodoroCompletedCycles;
          const nextPhase: PomodoroPhase = wasFocus
            ? nextCycles % 4 === 0
              ? "longBreak"
              : "shortBreak"
            : "focus";

          if (prev.pomodoroAutoAdvance) {
            return {
              ...prev,
              pomodoroCompletedCycles: nextCycles,
              pomodoroPhase: nextPhase,
              running: true,
              startedAt: currentNow,
              accumulatedMs: 0,
              finishedFlag: false,
            };
          }

          return {
            ...prev,
            pomodoroCompletedCycles: nextCycles,
            pomodoroPhase: nextPhase,
            running: false,
            startedAt: null,
            accumulatedMs: 0,
            finishedFlag: true,
          };
        }

        return {
          ...prev,
          running: false,
          startedAt: null,
          accumulatedMs: getTargetMs(prev),
          finishedFlag: true,
        };
      });

      setTimeout(() => {
        completingRef.current = false;
      }, 200);
    },
    [updateState]
  );

  // 实时计时刷新（基于真实时间戳，无漂移）
  useEffect(() => {
    if (!mounted || !state.running) return;

    const tick = () => {
      const now = Date.now();
      setNowMs(now);

      if (state.mode === "countdown" || state.mode === "pomodoro") {
        const rem = computeRemainingMs(state, now);
        if (rem <= 0) {
          handlePhaseFinish(state, now);
        }
      }
    };

    tick();
    const intervalMs = state.mode === "stopwatch" ? 45 : 200;
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [mounted, state, handlePhaseFinish]);

  // 计算当前展示数值
  const elapsedMs = useMemo(() => computeElapsedMs(state, nowMs), [state, nowMs]);
  const targetMs = useMemo(() => getTargetMs(state), [state]);
  const remainingMs = useMemo(() => computeRemainingMs(state, nowMs), [state, nowMs]);

  const displayMs = state.mode === "stopwatch" ? elapsedMs : remainingMs;
  const clock = useMemo(
    () => formatClockParts(displayMs, state.mode !== "stopwatch"),
    [displayMs, state.mode]
  );

  // 进度百分比（0~100）
  const progressPercent = useMemo(() => {
    if (state.mode === "stopwatch") {
      // 秒表按 60 秒一圈平滑旋转，给用户视觉节奏感
      return ((elapsedMs % 60000) / 60000) * 100;
    }
    if (targetMs <= 0) return 0;
    return Math.min(100, Math.max(0, (remainingMs / targetMs) * 100));
  }, [state.mode, elapsedMs, remainingMs, targetMs]);

  // 动态同步网页标题
  useEffect(() => {
    if (!mounted) return;
    const originalTitle = "在线选择题考试系统 | 专注计时器";
    if (state.finishedFlag) {
      document.title = `⏰ 时间到！- 专注计时器`;
    } else if (state.running) {
      const prefix = state.mode === "stopwatch" ? "⏱️" : "▶";
      document.title = `${prefix} ${clock.formatted} - ${getModeDisplayName(
        state.mode,
        state.pomodoroPhase
      )}`;
    } else {
      document.title = originalTitle;
    }
    return () => {
      document.title = "在线选择题考试系统 | 试卷智能识别与在线判分";
    };
  }, [mounted, state.running, state.finishedFlag, state.mode, state.pomodoroPhase, clock.formatted]);

  // 切换模式
  const handleSelectMode = useCallback(
    (nextMode: TimerMode) => {
      if (nextMode === state.mode) return;
      const now = Date.now();
      setNowMs(now);
      updateState((prev) => ({
        ...prev,
        mode: nextMode,
        running: false,
        startedAt: null,
        accumulatedMs: 0,
        finishedFlag: false,
      }));
    },
    [state.mode, updateState]
  );

  // 开始 / 暂停
  const handleToggleRun = useCallback(() => {
    const now = Date.now();
    setNowMs(now);

    updateState((prev) => {
      if (prev.running) {
        const elapsed = computeElapsedMs(prev, now);
        return {
          ...prev,
          running: false,
          startedAt: null,
          accumulatedMs: elapsed,
        };
      }

      // 若倒计时已经走完，再次点击开始则重新从满时长开始
      const target = getTargetMs(prev);
      const shouldRestart =
        prev.mode !== "stopwatch" && (prev.finishedFlag || prev.accumulatedMs >= target);

      return {
        ...prev,
        running: true,
        startedAt: now,
        accumulatedMs: shouldRestart ? 0 : prev.accumulatedMs,
        finishedFlag: false,
      };
    });
  }, [updateState]);

  // 复位
  const handleReset = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    updateState((prev) => ({
      ...prev,
      running: false,
      startedAt: null,
      accumulatedMs: 0,
      laps: prev.mode === "stopwatch" ? [] : prev.laps,
      finishedFlag: false,
    }));
  }, [updateState]);

  // 秒表计次 (Lap)
  const handleLap = useCallback(() => {
    if (state.mode !== "stopwatch") return;
    const now = Date.now();
    const totalMs = computeElapsedMs(state, now);
    if (totalMs <= 0) return;

    if (state.soundEnabled) {
      playTimerChime("lap");
    }

    updateState((prev) => {
      const prevTotal = prev.laps.length > 0 ? prev.laps[0].totalMs : 0;
      const splitMs = Math.max(0, totalMs - prevTotal);
      const nextLap = {
        id: `lap-${now}-${Math.random().toString(36).slice(2, 6)}`,
        index: prev.laps.length + 1,
        splitMs,
        totalMs,
        createdAt: now,
      };
      return {
        ...prev,
        laps: [nextLap, ...prev.laps],
      };
    });
  }, [state, updateState]);

  // 更新某条计次备注
  const handleLapNoteChange = (lapId: string, note: string) => {
    updateState((prev) => ({
      ...prev,
      laps: prev.laps.map((l) => (l.id === lapId ? { ...l, note } : l)),
    }));
  };

  // 手动完成并记录当前时长
  const handleCompleteAndLog = useCallback(() => {
    const now = Date.now();
    const elapsed = computeElapsedMs(state, now);
    const seconds = Math.round(elapsed / 1000);
    if (seconds < 3) {
      showToastMessage("计时不足 3 秒，暂不记入历史记录");
      return;
    }

    const modeName = getModeDisplayName(state.mode, state.pomodoroPhase);
    const label = state.label.trim() || modeName;
    const nextHistory = appendTimerHistory({
      mode: state.mode,
      pomodoroPhase: state.mode === "pomodoro" ? state.pomodoroPhase : undefined,
      label,
      durationSeconds: seconds,
      targetSeconds: targetMs > 0 ? Math.round(targetMs / 1000) : undefined,
      lapsCount: state.mode === "stopwatch" ? state.laps.length : undefined,
      completedAt: now,
    });
    setHistory(nextHistory);

    updateState((prev) => ({
      ...prev,
      running: false,
      startedAt: null,
      accumulatedMs: 0,
      laps: prev.mode === "stopwatch" ? [] : prev.laps,
      finishedFlag: false,
    }));
    showToastMessage(`已记录「${label}」：${formatDurationHuman(seconds)}`);
  }, [state, targetMs, updateState, showToastMessage]);

  // 倒计时快速应用预设分钟数
  const handleApplyCountdownMinutes = (minutes: number) => {
    const ms = Math.max(60, Math.round(minutes * 60)) * 1000;
    const totalSec = Math.round(ms / 1000);
    setCustomHours(Math.floor(totalSec / 3600));
    setCustomMinutes(Math.floor((totalSec % 3600) / 60));
    setCustomSeconds(totalSec % 60);
    setNowMs(Date.now());

    updateState((prev) => ({
      ...prev,
      mode: "countdown",
      countdownDurationMs: ms,
      running: false,
      startedAt: null,
      accumulatedMs: 0,
      finishedFlag: false,
    }));
  };

  // 应用自定义时分秒
  const handleApplyCustomDuration = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const h = Math.max(0, Math.min(23, Number(customHours) || 0));
    const m = Math.max(0, Math.min(599, Number(customMinutes) || 0));
    const s = Math.max(0, Math.min(59, Number(customSeconds) || 0));
    const totalSec = h * 3600 + m * 60 + s;
    if (totalSec <= 0) {
      showToastMessage("请设置大于 0 秒的倒计时时长");
      return;
    }
    setNowMs(Date.now());
    updateState((prev) => ({
      ...prev,
      countdownDurationMs: totalSec * 1000,
      running: false,
      startedAt: null,
      accumulatedMs: 0,
      finishedFlag: false,
    }));
    showToastMessage(`倒计时已设为 ${formatDurationHuman(totalSec)}`);
  };

  // 加时 +5 分钟
  const handleExtendFiveMinutes = () => {
    const now = Date.now();
    setNowMs(now);
    updateState((prev) => {
      if (prev.mode === "countdown") {
        // 如果已结束，直接开启一个新的 5 分钟倒计时；否则在总时长上加 5 分钟
        if (prev.finishedFlag) {
          return {
            ...prev,
            countdownDurationMs: 5 * 60 * 1000,
            running: true,
            startedAt: now,
            accumulatedMs: 0,
            finishedFlag: false,
          };
        }
        return {
          ...prev,
          countdownDurationMs: prev.countdownDurationMs + 5 * 60 * 1000,
          finishedFlag: false,
        };
      }
      return prev;
    });
    showToastMessage("已增加 5 分钟");
  };

  // 番茄阶段切换
  const handleSelectPomodoroPhase = (phase: PomodoroPhase) => {
    setNowMs(Date.now());
    updateState((prev) => ({
      ...prev,
      mode: "pomodoro",
      pomodoroPhase: phase,
      running: false,
      startedAt: null,
      accumulatedMs: 0,
      finishedFlag: false,
    }));
  };

  // 番茄钟跳过当前阶段
  const handleSkipPomodoroPhase = () => {
    setNowMs(Date.now());
    updateState((prev) => {
      const nextPhase: PomodoroPhase =
        prev.pomodoroPhase === "focus" ? "shortBreak" : "focus";
      return {
        ...prev,
        pomodoroPhase: nextPhase,
        running: false,
        startedAt: null,
        accumulatedMs: 0,
        finishedFlag: false,
      };
    });
  };

  // 切换声音 / 浏览器通知
  const handleToggleNotify = async () => {
    if (state.notifyEnabled) {
      updateState((prev) => ({ ...prev, notifyEnabled: false }));
      return;
    }
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToastMessage("当前浏览器不支持桌面通知");
      return;
    }
    if (Notification.permission === "granted") {
      updateState((prev) => ({ ...prev, notifyEnabled: true }));
      showToastMessage("已开启桌面提醒");
      return;
    }
    if (Notification.permission === "denied") {
      showToastMessage("浏览器已拒绝通知权限，请在地址栏权限设置中开启");
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        updateState((prev) => ({ ...prev, notifyEnabled: true }));
        showToastMessage("已开启桌面提醒");
      } else {
        showToastMessage("未获得通知权限");
      }
    } catch {
      showToastMessage("请求通知权限失败");
    }
  };

  // 沉浸全屏切换（同时兼容 Fullscreen API 与 CSS 沉浸覆盖层）
  const toggleZenMode = useCallback(() => {
    setZenMode((prev) => {
      const next = !prev;
      if (next) {
        containerRef.current?.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setZenMode(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // 快捷键支持：Space 开始/暂停，L 计次，R 复位，F 全屏
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        handleToggleRun();
      } else if (e.code === "KeyL" && state.mode === "stopwatch" && state.running) {
        e.preventDefault();
        handleLap();
      } else if (e.code === "KeyR" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleReset();
      } else if (e.code === "KeyF" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleZenMode();
      } else if (e.code === "Escape" && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleRun, handleLap, handleReset, toggleZenMode, state.mode, state.running, zenMode]);

  // 今日统计数据
  const todayStats = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let totalSeconds = 0;
    let count = 0;
    for (const item of history) {
      if (item.completedAt >= startOfDay) {
        totalSeconds += item.durationSeconds || 0;
        count += 1;
      }
    }
    return { totalSeconds, count };
  }, [history]);

  // 最快 / 最慢计次标识
  const lapExtremes = useMemo(() => {
    if (state.laps.length < 2) return { fastestId: null, slowestId: null };
    let fastest = state.laps[0];
    let slowest = state.laps[0];
    for (const lap of state.laps) {
      if (lap.splitMs < fastest.splitMs) fastest = lap;
      if (lap.splitMs > slowest.splitMs) slowest = lap;
    }
    return {
      fastestId: fastest.id,
      slowestId: slowest.id,
    };
  }, [state.laps]);

  // 主题主色配置
  const accent = useMemo(() => {
    if (state.finishedFlag) {
      return {
        ring: "#e11d48",
        badgeBg: "bg-rose-50 text-rose-700 border-rose-200",
        primaryBtn: "bg-rose-600 hover:bg-rose-700 shadow-rose-500/25",
        text: "text-rose-600",
      };
    }
    if (state.mode === "stopwatch") {
      return {
        ring: "#0284c7",
        badgeBg: "bg-sky-50 text-sky-700 border-sky-200",
        primaryBtn: "bg-sky-600 hover:bg-sky-700 shadow-sky-500/25",
        text: "text-sky-600",
      };
    }
    if (state.mode === "pomodoro") {
      if (state.pomodoroPhase !== "focus") {
        return {
          ring: "#059669",
          badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          primaryBtn: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/25",
          text: "text-emerald-600",
        };
      }
      return {
        ring: "#ea580c",
        badgeBg: "bg-orange-50 text-orange-700 border-orange-200",
        primaryBtn: "bg-orange-600 hover:bg-orange-700 shadow-orange-500/25",
        text: "text-orange-600",
      };
    }
    if (remainingMs > 0 && remainingMs <= 60 * 1000 && state.running) {
      return {
        ring: "#dc2626",
        badgeBg: "bg-red-50 text-red-700 border-red-200",
        primaryBtn: "bg-red-600 hover:bg-red-700 shadow-red-500/25",
        text: "text-red-600",
      };
    }
    return {
      ring: "#4f46e5",
      badgeBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
      primaryBtn: "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/25",
      text: "text-indigo-600",
    };
  }, [state.finishedFlag, state.mode, state.pomodoroPhase, state.running, remainingMs]);

  // SVG 圆环尺寸参数
  const circleRadius = 112;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const dashOffset = circleCircumference * (1 - progressPercent / 100);

  return (
    <div
      ref={containerRef}
      className={
        zenMode
          ? "fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-8 overflow-y-auto"
          : "min-h-screen bg-slate-50 flex flex-col font-sans"
      }
    >
      {!zenMode && (
        <Header
          title="专注计时器"
          subtitle="考场倒计时 · 秒表计次 · 番茄专注钟"
        />
      )}

      {/* Zen Mode Top Bar */}
      {zenMode && (
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-slate-300 font-semibold">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span>{getModeDisplayName(state.mode, state.pomodoroPhase)}</span>
            {state.label.trim() && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-xs text-slate-200">
                {state.label.trim()}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={toggleZenMode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
            <span>退出沉浸全屏 (Esc)</span>
          </button>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-xl border border-slate-700/80 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <main
        className={
          zenMode
            ? "flex-1 flex flex-col items-center justify-center max-w-4xl w-full mx-auto py-6"
            : "flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6"
        }
      >
        {/* Breadcrumb & Quick Actions (normal mode) */}
        {!zenMode && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Link
                href="/"
                className="inline-flex items-center gap-1 hover:text-indigo-600 transition font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回题库大厅</span>
              </Link>
              <span>/</span>
              <span className="text-slate-800 font-bold">独立专注计时器</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  state.soundEnabled
                    ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                    : "bg-slate-100 border-slate-200 text-slate-500"
                }`}
                title="开启或关闭结束提示音"
              >
                {state.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>{state.soundEnabled ? "提示音开" : "静音"}</span>
              </button>

              {state.soundEnabled && (
                <button
                  type="button"
                  onClick={() => playTimerChime("finish")}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium transition cursor-pointer"
                  title="试听提示音"
                >
                  试听
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleNotify}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  state.notifyEnabled
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
                title="时间到时发送浏览器桌面通知"
              >
                {state.notifyEnabled ? (
                  <Bell className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span className="hidden sm:inline">
                  {state.notifyEnabled ? "桌面通知开" : "桌面通知"}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleZenMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition shadow-2xs cursor-pointer"
                title="进入无干扰沉浸全屏时钟 (快捷键 F)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>沉浸大屏</span>
              </button>
            </div>
          </div>
        )}

        {/* Main Grid: Clock Card (Left 7 cols) + Controls/Logs (Right 5 cols) */}
        <div
          className={
            zenMode
              ? "w-full max-w-2xl mx-auto"
              : "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          }
        >
          {/* Clock Card */}
          <section
            className={
              zenMode
                ? "flex flex-col items-center justify-center text-center space-y-8"
                : "lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-8 flex flex-col items-center space-y-6"
            }
          >
            {/* Mode Tabs */}
            <div
              className={`w-full max-w-md grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border ${
                zenMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-slate-100/90 border-slate-200/80"
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectMode("countdown")}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  state.mode === "countdown"
                    ? zenMode
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-white text-indigo-700 shadow-sm border border-indigo-100"
                    : zenMode
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Hourglass className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>倒计时</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode("stopwatch")}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  state.mode === "stopwatch"
                    ? zenMode
                      ? "bg-sky-600 text-white shadow-sm"
                      : "bg-white text-sky-700 shadow-sm border border-sky-100"
                    : zenMode
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <TimerIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>正计时</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode("pomodoro")}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  state.mode === "pomodoro"
                    ? zenMode
                      ? "bg-orange-600 text-white shadow-sm"
                      : "bg-white text-orange-700 shadow-sm border border-orange-100"
                    : zenMode
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>番茄专注</span>
              </button>
            </div>

            {/* Pomodoro Phase Switcher */}
            {state.mode === "pomodoro" && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(
                  [
                    {
                      key: "focus" as PomodoroPhase,
                      label: `专注 ${state.pomodoroFocusMinutes}m`,
                      icon: Flame,
                    },
                    {
                      key: "shortBreak" as PomodoroPhase,
                      label: `短休 ${state.pomodoroShortBreakMinutes}m`,
                      icon: Coffee,
                    },
                    {
                      key: "longBreak" as PomodoroPhase,
                      label: `长休 ${state.pomodoroLongBreakMinutes}m`,
                      icon: Sparkles,
                    },
                  ]
                ).map(({ key, label, icon: Icon }) => {
                  const active = state.pomodoroPhase === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectPomodoroPhase(key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? zenMode
                            ? "bg-orange-600 text-white border-orange-500"
                            : accent.badgeBg
                          : zenMode
                          ? "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    zenMode
                      ? "bg-slate-900 text-slate-300 border border-slate-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                  title="已完成番茄专注轮次"
                >
                  🍅 已完成 {state.pomodoroCompletedCycles} 轮
                </span>
              </div>
            )}

            {/* Finished Alert Banner */}
            {state.finishedFlag && (
              <div className="w-full max-w-md rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 animate-pulse">
                <div className="flex items-center gap-2 text-rose-800 text-xs sm:text-sm font-bold">
                  <Bell className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    {state.mode === "pomodoro"
                      ? "本阶段已结束，准备进入下一阶段！"
                      : "倒计时时间到！"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {state.mode === "countdown" && (
                    <button
                      type="button"
                      onClick={handleExtendFiveMinutes}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      +5 分钟
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
                  >
                    复位
                  </button>
                </div>
              </div>
            )}

            {/* Circular Dial + Tabular Monospace Clock */}
            <div className="relative flex items-center justify-center my-2">
              <svg
                className={zenMode ? "w-72 h-72 sm:w-80 sm:h-80 -rotate-90" : "w-60 h-60 sm:w-68 sm:h-68 -rotate-90"}
                viewBox="0 0 256 256"
              >
                <circle
                  cx="128"
                  cy="128"
                  r={circleRadius}
                  fill="none"
                  stroke={zenMode ? "rgba(148, 163, 184, 0.2)" : "rgba(148, 163, 184, 0.24)"}
                  strokeWidth="10"
                />
                <circle
                  cx="128"
                  cy="128"
                  r={circleRadius}
                  fill="none"
                  stroke={accent.ring}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circleCircumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset,stroke] duration-200 ease-linear"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                <span
                  className={`text-[11px] font-bold uppercase tracking-widest mb-1.5 ${
                    zenMode ? "text-slate-400" : "text-slate-400"
                  }`}
                >
                  {state.running
                    ? state.mode === "stopwatch"
                      ? "RUNNING · 正计时中"
                      : "FOCUS · 倒计时中"
                    : state.finishedFlag
                    ? "TIME UP · 已结束"
                    : elapsedMs > 0
                    ? "PAUSED · 已暂停"
                    : "READY · 就绪"}
                </span>

                <div
                  className={`font-mono font-black tracking-tight tabular-nums leading-none ${
                    zenMode
                      ? "text-5xl sm:text-6xl text-white"
                      : clock.hasHours
                      ? "text-4xl sm:text-5xl text-slate-900"
                      : "text-5xl sm:text-6xl text-slate-900"
                  }`}
                >
                  {mounted ? clock.formatted : "45:00"}
                  {state.mode === "stopwatch" && mounted && (
                    <span
                      className={`text-xl sm:text-2xl font-bold ml-1 ${
                        zenMode ? "text-sky-400" : "text-sky-600"
                      }`}
                    >
                      .{clock.centiseconds}
                    </span>
                  )}
                </div>

                {state.mode !== "stopwatch" && (
                  <div
                    className={`mt-2 text-xs font-medium ${
                      zenMode ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    目标 {formatDurationHuman(Math.round(targetMs / 1000))}
                    {elapsedMs > 0 && !state.finishedFlag && (
                      <span> · 已用 {formatClockParts(elapsedMs, false).compact}</span>
                    )}
                  </div>
                )}

                {state.mode === "stopwatch" && state.laps.length > 0 && (
                  <div
                    className={`mt-2 text-xs font-medium ${
                      zenMode ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    已计次 {state.laps.length} 段
                  </div>
                )}
              </div>
            </div>

            {/* Primary Control Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-3 w-full">
              <button
                type="button"
                onClick={handleToggleRun}
                className={`min-w-[140px] px-6 py-3.5 rounded-2xl text-white font-bold text-sm sm:text-base shadow-lg transition active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ${accent.primaryBtn}`}
              >
                {state.running ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" />
                    <span>暂停</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    <span>{elapsedMs > 0 && !state.finishedFlag ? "继续" : "开始计时"}</span>
                  </>
                )}
              </button>

              {state.mode === "stopwatch" && (
                <button
                  type="button"
                  onClick={handleLap}
                  disabled={elapsedMs <= 0}
                  className={`px-4 py-3.5 rounded-2xl font-bold text-sm border transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    zenMode
                      ? "bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700"
                      : "bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200"
                  }`}
                >
                  <Flag className="w-4 h-4" />
                  <span>计次</span>
                </button>
              )}

              {state.mode === "pomodoro" && (
                <button
                  type="button"
                  onClick={handleSkipPomodoroPhase}
                  className={`px-4 py-3.5 rounded-2xl font-bold text-sm border transition flex items-center gap-1.5 cursor-pointer ${
                    zenMode
                      ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                  }`}
                  title="跳过当前阶段"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>下一阶段</span>
                </button>
              )}

              {elapsedMs >= 3000 && !state.finishedFlag && (
                <button
                  type="button"
                  onClick={handleCompleteAndLog}
                  className={`px-4 py-3.5 rounded-2xl font-bold text-sm border transition flex items-center gap-1.5 cursor-pointer ${
                    zenMode
                      ? "bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 border-emerald-700"
                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                  }`}
                  title="结束本次计时并保存到下方记录"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>完成记录</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReset}
                disabled={elapsedMs <= 0 && !state.finishedFlag && state.laps.length === 0}
                className={`px-4 py-3.5 rounded-2xl font-bold text-sm border transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  zenMode
                    ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800"
                    : "bg-white hover:bg-slate-100 text-slate-600 border-slate-200"
                }`}
                title="复位计时器 (快捷键 R)"
              >
                <RotateCcw className="w-4 h-4" />
                <span>复位</span>
              </button>
            </div>

            {/* Task Tag Input (normal mode) */}
            {!zenMode && (
              <div className="w-full pt-4 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={state.label}
                    onChange={(e) =>
                      updateState((prev) => ({
                        ...prev,
                        label: e.target.value.slice(0, 40),
                      }))
                    }
                    placeholder="当前任务备注（可选），如：肖四第1套选择题 / 858真题模拟"
                    className="flex-1 text-xs sm:text-sm px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 mr-1">快捷标签:</span>
                  {QUICK_TASK_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        updateState((prev) => ({
                          ...prev,
                          label: prev.label === tag ? "" : tag,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                        state.label === tag
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Keyboard Shortcuts Hint */}
            {!zenMode && (
              <div className="hidden sm:flex items-center justify-center gap-4 text-[11px] text-slate-400 pt-1">
                <span className="inline-flex items-center gap-1">
                  <Keyboard className="w-3.5 h-3.5" />
                  快捷键:
                </span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono">
                    Space
                  </kbd>{" "}
                  开始/暂停
                </span>
                {state.mode === "stopwatch" && (
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono">
                      L
                    </kbd>{" "}
                    计次
                  </span>
                )}
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono">
                    R
                  </kbd>{" "}
                  复位
                </span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono">
                    F
                  </kbd>{" "}
                  沉浸大屏
                </span>
              </div>
            )}
          </section>

          {/* Right Column (normal mode): Mode Config + Laps + History */}
          {!zenMode && (
            <aside className="lg:col-span-5 space-y-5">
              {/* Countdown Presets & Custom Input */}
              {state.mode === "countdown" && (
                <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Hourglass className="w-4 h-4 text-indigo-600" />
                      <span>考场与刷题预设时长</span>
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleExtendFiveMinutes}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold border border-indigo-200 transition cursor-pointer"
                        title="在当前倒计时基础上增加 5 分钟"
                      >
                        <Plus className="w-3 h-3" />
                        <span>5分钟</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {COUNTDOWN_PRESETS.map((preset) => {
                      const isActive =
                        Math.round(state.countdownDurationMs / 60000) === preset.minutes &&
                        state.countdownDurationMs % 60000 === 0;
                      return (
                        <button
                          key={preset.minutes}
                          type="button"
                          onClick={() => handleApplyCountdownMinutes(preset.minutes)}
                          className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                            isActive
                              ? "bg-indigo-50 border-indigo-300 text-indigo-900 shadow-2xs"
                              : "bg-slate-50/70 hover:bg-slate-100 border-slate-200/80 text-slate-700"
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-bold">{preset.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{preset.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom H:M:S */}
                  <form
                    onSubmit={handleApplyCustomDuration}
                    className="pt-3 border-t border-slate-100 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-slate-700">自定义倒计时</div>
                    <div className="flex items-center gap-2">
                      <label className="flex-1">
                        <span className="block text-[10px] text-slate-400 mb-1">小时</span>
                        <input
                          type="number"
                          min={0}
                          max={23}
                          value={customHours}
                          onChange={(e) => setCustomHours(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                      <span className="text-slate-400 font-bold pt-4">:</span>
                      <label className="flex-1">
                        <span className="block text-[10px] text-slate-400 mb-1">分钟</span>
                        <input
                          type="number"
                          min={0}
                          max={599}
                          value={customMinutes}
                          onChange={(e) => setCustomMinutes(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                      <span className="text-slate-400 font-bold pt-4">:</span>
                      <label className="flex-1">
                        <span className="block text-[10px] text-slate-400 mb-1">秒</span>
                        <input
                          type="number"
                          min={0}
                          max={59}
                          value={customSeconds}
                          onChange={(e) => setCustomSeconds(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                      <button
                        type="submit"
                        className="self-end px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                      >
                        应用
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Stopwatch Laps Panel */}
              {state.mode === "stopwatch" && (
                <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Flag className="w-4 h-4 text-sky-600" />
                      <span>分段计次记录 ({state.laps.length})</span>
                    </h2>
                    {state.laps.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateState((prev) => ({ ...prev, laps: [] }))
                        }
                        className="text-xs text-slate-400 hover:text-rose-600 transition cursor-pointer"
                      >
                        清空计次
                      </button>
                    )}
                  </div>

                  {state.laps.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                      开始正计时后，点击「计次」或按 <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono">L</kbd> 记录每道题/每篇阅读用时
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 pr-1">
                      {state.laps.map((lap) => {
                        const splitParts = formatClockParts(lap.splitMs, false);
                        const totalParts = formatClockParts(lap.totalMs, false);
                        const isFastest = lapExtremes.fastestId === lap.id;
                        const isSlowest = lapExtremes.slowestId === lap.id;
                        return (
                          <div
                            key={lap.id}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="w-7 text-slate-400 font-mono font-bold shrink-0">
                                #{lap.index}
                              </span>
                              <input
                                type="text"
                                value={lap.note || ""}
                                onChange={(e) =>
                                  handleLapNoteChange(lap.id, e.target.value.slice(0, 24))
                                }
                                placeholder="分段备注"
                                className="w-24 sm:w-28 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                              />
                              {isFastest && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                                  最快
                                </span>
                              )}
                              {isSlowest && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-bold shrink-0">
                                  最慢
                                </span>
                              )}
                            </div>

                            <div className="text-right font-mono shrink-0">
                              <div className="font-bold text-slate-900">
                                +{splitParts.formatted}.{splitParts.centiseconds}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                累计 {totalParts.formatted}.{totalParts.centiseconds}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Pomodoro Settings Panel */}
              {state.mode === "pomodoro" && (
                <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Flame className="w-4 h-4 text-orange-600" />
                      <span>番茄节奏方案</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowPomoSettings((v) => !v)}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
                    >
                      {showPomoSettings ? "收起自定义" : "自定义时长"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {POMODORO_PRESETS.map((preset) => {
                      const active =
                        state.pomodoroFocusMinutes === preset.focus &&
                        state.pomodoroShortBreakMinutes === preset.shortBreak &&
                        state.pomodoroLongBreakMinutes === preset.longBreak;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setNowMs(Date.now());
                            updateState((prev) => ({
                              ...prev,
                              pomodoroFocusMinutes: preset.focus,
                              pomodoroShortBreakMinutes: preset.shortBreak,
                              pomodoroLongBreakMinutes: preset.longBreak,
                              running: false,
                              startedAt: null,
                              accumulatedMs: 0,
                              finishedFlag: false,
                            }));
                          }}
                          className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                            active
                              ? "bg-orange-50 border-orange-300 text-orange-900"
                              : "bg-slate-50/70 hover:bg-slate-100 border-slate-200/80 text-slate-700"
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-bold">{preset.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            专注{preset.focus}m · 短休{preset.shortBreak}m · 长休{preset.longBreak}m
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {showPomoSettings && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2">
                      <label>
                        <span className="block text-[10px] text-slate-400 mb-1">专注(分)</span>
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={state.pomodoroFocusMinutes}
                          onChange={(e) =>
                            updateState((prev) => ({
                              ...prev,
                              pomodoroFocusMinutes: Math.max(
                                1,
                                Math.min(180, Number(e.target.value) || 25)
                              ),
                              running: false,
                              startedAt: null,
                              accumulatedMs: 0,
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                      <label>
                        <span className="block text-[10px] text-slate-400 mb-1">短休(分)</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={state.pomodoroShortBreakMinutes}
                          onChange={(e) =>
                            updateState((prev) => ({
                              ...prev,
                              pomodoroShortBreakMinutes: Math.max(
                                1,
                                Math.min(60, Number(e.target.value) || 5)
                              ),
                              running: false,
                              startedAt: null,
                              accumulatedMs: 0,
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                      <label>
                        <span className="block text-[10px] text-slate-400 mb-1">长休(分)</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={state.pomodoroLongBreakMinutes}
                          onChange={(e) =>
                            updateState((prev) => ({
                              ...prev,
                              pomodoroLongBreakMinutes: Math.max(
                                1,
                                Math.min(90, Number(e.target.value) || 15)
                              ),
                              running: false,
                              startedAt: null,
                              accumulatedMs: 0,
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-center text-slate-800"
                        />
                      </label>
                    </div>
                  )}

                  <label className="flex items-center justify-between pt-2 border-t border-slate-100 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-800">自动进入下一阶段</div>
                      <div className="text-[11px] text-slate-400">
                        专注结束自动开始休息，每 4 轮进入一次长休
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={state.pomodoroAutoAdvance}
                      onChange={(e) =>
                        updateState((prev) => ({
                          ...prev,
                          pomodoroAutoAdvance: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                    />
                  </label>
                </div>
              )}

              {/* Today's Stats & Session History */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-600" />
                    <span>专注计时记录</span>
                  </h2>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHistory(clearTimerHistory())}
                      className="text-xs text-slate-400 hover:text-rose-600 transition cursor-pointer"
                    >
                      清空记录
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[11px] text-slate-500">今日累计计时</div>
                    <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5 font-mono">
                      {mounted ? formatDurationHuman(todayStats.totalSeconds) : "0 秒"}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[11px] text-slate-500">今日完成轮次</div>
                    <div className="text-base sm:text-lg font-black text-emerald-600 mt-0.5 font-mono">
                      {mounted ? todayStats.count : 0} 次
                    </div>
                  </div>
                </div>

                {history.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                    倒计时结束或点击「完成记录」后，会自动沉淀在这里，独立保存在浏览器与云同步中（不影响试卷做题数据）
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 pr-1">
                    {history.slice(0, 30).map((item) => {
                      const d = new Date(item.completedAt);
                      const timeStr = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(
                        d.getDate()
                      ).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(
                        d.getMinutes()
                      ).padStart(2, "0")}`;
                      return (
                        <div
                          key={item.id}
                          className="py-2.5 flex items-center justify-between gap-2 group"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  item.mode === "stopwatch"
                                    ? "bg-sky-50 text-sky-700"
                                    : item.mode === "pomodoro"
                                    ? "bg-orange-50 text-orange-700"
                                    : "bg-indigo-50 text-indigo-700"
                                }`}
                              >
                                {getModeDisplayName(item.mode, item.pomodoroPhase)}
                              </span>
                              <span className="text-xs font-bold text-slate-800 truncate">
                                {item.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                              <span>{timeStr}</span>
                              {typeof item.lapsCount === "number" && item.lapsCount > 0 && (
                                <span>· {item.lapsCount} 次分段</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {formatDurationHuman(item.durationSeconds)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setHistory(deleteTimerHistoryItem(item.id))}
                              className="p-1 text-slate-300 hover:text-rose-600 transition opacity-80 group-hover:opacity-100 cursor-pointer"
                              title="删除这条记录"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}
