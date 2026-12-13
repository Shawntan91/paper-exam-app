/**
 * 独立专注计时器工具与本地持久化管理器
 * 支持：倒计时（考场/单科预设与自定义）、正计时秒表（分段计次）、番茄专注钟（自动轮转）
 * 采用基于时间戳（startedAt + accumulatedMs）的精确计时，刷新页面或切换标签页不丢时间。
 */

export type TimerMode = "countdown" | "stopwatch" | "pomodoro";
export type PomodoroPhase = "focus" | "shortBreak" | "longBreak";

export interface TimerLapItem {
  id: string;
  index: number;
  splitMs: number;
  totalMs: number;
  note?: string;
  createdAt: number;
}

export interface TimerSessionLog {
  id: string;
  mode: TimerMode;
  pomodoroPhase?: PomodoroPhase;
  label: string;
  durationSeconds: number;
  targetSeconds?: number;
  lapsCount?: number;
  completedAt: number;
}

export interface StandaloneTimerState {
  mode: TimerMode;
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
  countdownDurationMs: number;
  pomodoroPhase: PomodoroPhase;
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  pomodoroCompletedCycles: number;
  pomodoroAutoAdvance: boolean;
  label: string;
  soundEnabled: boolean;
  notifyEnabled: boolean;
  laps: TimerLapItem[];
  finishedFlag: boolean;
}

export const TIMER_STATE_KEY = "paper_standalone_timer_state_v1";
export const TIMER_HISTORY_KEY = "paper_standalone_timer_history_v1";
export const TIMER_CHANGED_EVENT = "paper-standalone-timer-changed";

const MAX_HISTORY_ITEMS = 100;

export const DEFAULT_TIMER_STATE: StandaloneTimerState = {
  mode: "countdown",
  running: false,
  startedAt: null,
  accumulatedMs: 0,
  countdownDurationMs: 45 * 60 * 1000,
  pomodoroPhase: "focus",
  pomodoroFocusMinutes: 25,
  pomodoroShortBreakMinutes: 5,
  pomodoroLongBreakMinutes: 15,
  pomodoroCompletedCycles: 0,
  pomodoroAutoAdvance: false,
  label: "",
  soundEnabled: true,
  notifyEnabled: false,
  laps: [],
  finishedFlag: false,
};

export const COUNTDOWN_PRESETS: Array<{ label: string; sub: string; minutes: number }> = [
  { label: "10 分钟", sub: "词汇/小题速刷", minutes: 10 },
  { label: "15 分钟", sub: "单篇阅读精练", minutes: 15 },
  { label: "25 分钟", sub: "标准番茄专注", minutes: 25 },
  { label: "45 分钟", sub: "政治/单科限时", minutes: 45 },
  { label: "60 分钟", sub: "英语四篇阅读", minutes: 60 },
  { label: "90 分钟", sub: "专业课半场", minutes: 90 },
  { label: "120 分钟", sub: "数学模拟限时", minutes: 120 },
  { label: "180 分钟", sub: "考研全真 3 小时", minutes: 180 },
];

export const POMODORO_PRESETS: Array<{
  name: string;
  focus: number;
  shortBreak: number;
  longBreak: number;
}> = [
  { name: "经典 25/5", focus: 25, shortBreak: 5, longBreak: 15 },
  { name: "深度 45/10", focus: 45, shortBreak: 10, longBreak: 20 },
  { name: "长时 50/10", focus: 50, shortBreak: 10, longBreak: 25 },
  { name: "考场 90/15", focus: 90, shortBreak: 15, longBreak: 30 },
];

export const QUICK_TASK_TAGS: string[] = [
  "肖四政治选择",
  "英语阅读真题",
  "考研数学刷题",
  "专业课 858",
  "1000 核心词汇",
  "错题复盘",
];

function emitTimerChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TIMER_CHANGED_EVENT));
  }
}

export function loadTimerState(): StandaloneTimerState {
  if (typeof window === "undefined") return DEFAULT_TIMER_STATE;
  try {
    const raw = window.localStorage.getItem(TIMER_STATE_KEY);
    if (!raw) return DEFAULT_TIMER_STATE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_TIMER_STATE;
    return {
      ...DEFAULT_TIMER_STATE,
      ...parsed,
      laps: Array.isArray(parsed.laps) ? parsed.laps : [],
    };
  } catch {
    return DEFAULT_TIMER_STATE;
  }
}

export function saveTimerState(state: StandaloneTimerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIMER_STATE_KEY, JSON.stringify(state));
    emitTimerChanged();
  } catch (e) {
    console.error("Failed to save standalone timer state", e);
  }
}

export function loadTimerHistory(): TimerSessionLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TIMER_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTimerHistory(history: TimerSessionLog[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      TIMER_HISTORY_KEY,
      JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch (e) {
    console.error("Failed to save timer history", e);
  }
}

export function appendTimerHistory(entry: Omit<TimerSessionLog, "id">): TimerSessionLog[] {
  const newItem: TimerSessionLog = {
    ...entry,
    id: `timer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
  const updated = [newItem, ...loadTimerHistory()].slice(0, MAX_HISTORY_ITEMS);
  saveTimerHistory(updated);
  return updated;
}

export function deleteTimerHistoryItem(id: string): TimerSessionLog[] {
  const updated = loadTimerHistory().filter((item) => item.id !== id);
  saveTimerHistory(updated);
  return updated;
}

export function clearTimerHistory(): TimerSessionLog[] {
  saveTimerHistory([]);
  return [];
}

/**
 * 计算当前累计已走过的毫秒数
 */
export function computeElapsedMs(state: StandaloneTimerState, now: number = Date.now()): number {
  const base = Math.max(0, Number(state.accumulatedMs) || 0);
  if (state.running && state.startedAt) {
    return base + Math.max(0, now - state.startedAt);
  }
  return base;
}

/**
 * 获取当前模式下的目标时长（毫秒）；秒表模式返回 0
 */
export function getTargetMs(state: StandaloneTimerState): number {
  if (state.mode === "countdown") {
    return Math.max(1000, Number(state.countdownDurationMs) || 45 * 60 * 1000);
  }
  if (state.mode === "pomodoro") {
    if (state.pomodoroPhase === "focus") {
      return Math.max(1, state.pomodoroFocusMinutes || 25) * 60 * 1000;
    }
    if (state.pomodoroPhase === "shortBreak") {
      return Math.max(1, state.pomodoroShortBreakMinutes || 5) * 60 * 1000;
    }
    return Math.max(1, state.pomodoroLongBreakMinutes || 15) * 60 * 1000;
  }
  return 0;
}

/**
 * 计算倒计时 / 番茄钟剩余毫秒数
 */
export function computeRemainingMs(state: StandaloneTimerState, now: number = Date.now()): number {
  const target = getTargetMs(state);
  if (target <= 0) return 0;
  return Math.max(0, target - computeElapsedMs(state, now));
}

export interface ClockParts {
  hours: string;
  minutes: string;
  seconds: string;
  centiseconds: string;
  hasHours: boolean;
  formatted: string;
  compact: string;
}

/**
 * 将毫秒拆分为时钟展示字符串；倒计时向上取整秒（更符合考场直观认知），正计时向下取整秒。
 */
export function formatClockParts(ms: number, roundUpSeconds: boolean = false): ClockParts {
  const clamped = Math.max(0, ms);
  const totalSeconds = roundUpSeconds
    ? Math.ceil(clamped / 1000)
    : Math.floor(clamped / 1000);

  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const cs = Math.floor((clamped % 1000) / 10);

  const pad = (n: number) => n.toString().padStart(2, "0");
  const hours = pad(hrs);
  const minutes = pad(mins);
  const seconds = pad(secs);
  const centiseconds = pad(cs);
  const hasHours = hrs > 0;
  const formatted = hasHours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
  return {
    hours,
    minutes,
    seconds,
    centiseconds,
    hasHours,
    formatted,
    compact: hasHours ? `${hrs}h${minutes}m` : `${minutes}:${seconds}`,
  };
}

export function formatDurationHuman(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return m > 0 ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
  }
  if (m > 0) {
    return rem > 0 ? `${m} 分 ${rem} 秒` : `${m} 分钟`;
  }
  return `${rem} 秒`;
}

export function getModeDisplayName(mode: TimerMode, pomodoroPhase?: PomodoroPhase): string {
  if (mode === "stopwatch") return "正计时秒表";
  if (mode === "pomodoro") {
    if (pomodoroPhase === "shortBreak") return "番茄短休";
    if (pomodoroPhase === "longBreak") return "番茄长休";
    return "番茄专注";
  }
  return "倒计时";
}

/**
 * 纯 Web Audio API 合成悦耳提示音（无外部音频依赖，离线可用）
 */
export function playTimerChime(kind: "finish" | "break" | "lap" = "finish"): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === "lap"
        ? [{ freq: 880, start: 0, dur: 0.08, gain: 0.08 }]
        : kind === "break"
        ? [
            { freq: 523.25, start: 0, dur: 0.22, gain: 0.14 },
            { freq: 659.25, start: 0.18, dur: 0.3, gain: 0.14 },
          ]
        : [
            { freq: 587.33, start: 0, dur: 0.2, gain: 0.16 },
            { freq: 783.99, start: 0.16, dur: 0.22, gain: 0.16 },
            { freq: 1046.5, start: 0.34, dur: 0.48, gain: 0.18 },
          ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.03);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // 浏览器音频策略受限或不支持时静默忽略
  }
}

export function triggerDesktopNotification(title: string, body: string): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  try {
    if (Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch {
    // ignore
  }
}
