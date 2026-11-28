"use client";

import React, { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import { formatTime, getRemainingSeconds, getTimerUrgency, TimerUrgency } from "@/utils/timer";

interface TimerProps {
  startTime: number;
  durationSeconds: number;
  onTimeUp: () => void;
  paused?: boolean;
  className?: string;
}

export const Timer: React.FC<TimerProps> = ({
  startTime,
  durationSeconds,
  onTimeUp,
  paused = false,
  className = "",
}) => {
  const [remaining, setRemaining] = useState<number>(() =>
    getRemainingSeconds(startTime, durationSeconds)
  );

  useEffect(() => {
    // Initial check
    const initialRemaining = getRemainingSeconds(startTime, durationSeconds);
    setRemaining(initialRemaining);
    if (paused) {
      return;
    }
    if (initialRemaining <= 0) {
      onTimeUp();
      return;
    }

    const interval = setInterval(() => {
      // Calculate real remaining time using Date.now() - startTime
      const currentRemaining = getRemainingSeconds(startTime, durationSeconds);
      setRemaining(currentRemaining);

      if (currentRemaining <= 0) {
        clearInterval(interval);
        onTimeUp();
      }
    }, 500);

    return () => clearInterval(interval);
  }, [startTime, durationSeconds, onTimeUp, paused]);

  const urgency = getTimerUrgency(remaining);
  const formatted = formatTime(remaining);

  const getUrgencyStyles = (u: TimerUrgency) => {
    switch (u) {
      case "expired":
        return "bg-red-600 text-white animate-pulse border-red-700";
      case "warning-1m":
        return "bg-red-50 text-red-700 border-red-300 animate-pulse font-bold";
      case "warning-5m":
        return "bg-amber-50 text-amber-800 border-amber-300 font-bold";
      case "warning-10m":
        return "bg-amber-50/70 text-amber-700 border-amber-200 font-semibold";
      default:
        return "bg-slate-50 text-slate-800 border-slate-200 font-semibold";
    }
  };

  const showWarningIcon = urgency !== "normal";

  return (
    <div
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-sm transition-colors ${getUrgencyStyles(
        urgency
      )} ${className}`}
      title="真实倒计时：按累计有效作答时间持续计时（恢复弹窗期间计时已暂停）"
    >
      {showWarningIcon ? (
        <AlertTriangle className="w-4 h-4 text-inherit flex-shrink-0" />
      ) : (
        <Clock className="w-4 h-4 text-blue-600 flex-shrink-0" />
      )}
      <span className="font-mono tracking-wider text-base">{formatted}</span>
    </div>
  );
};

export default Timer;
