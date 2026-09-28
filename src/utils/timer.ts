export function getRemainingSeconds(startTime: number, durationSeconds: number): number {
  if (!startTime || !durationSeconds) return durationSeconds || 0;
  const elapsedMs = Date.now() - startTime;
  const remainingMs = durationSeconds * 1000 - elapsedMs;
  return Math.max(0, Math.floor(remainingMs / 1000));
}

export function formatTime(seconds: number): string {
  if (seconds <= 0) return "00:00";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const pad = (n: number) => n.toString().padStart(2, "0");

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
  }
  return `${pad(minutes)}:${pad(secs)}`;
}

export const formatCountdown = formatTime;

export type TimerUrgency = "normal" | "warning-10m" | "warning-5m" | "warning-1m" | "expired";

export function getTimerUrgency(remainingSeconds: number): TimerUrgency {
  if (remainingSeconds <= 0) return "expired";
  if (remainingSeconds <= 60) return "warning-1m";
  if (remainingSeconds <= 300) return "warning-5m";
  if (remainingSeconds <= 600) return "warning-10m";
  return "normal";
}
