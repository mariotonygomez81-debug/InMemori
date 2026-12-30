export function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
}

export function clampVideoPosition(position: number, duration: number): number {
  if (!Number.isFinite(position)) return 0;
  const safe = Math.max(0, position);
  return Number.isFinite(duration) && duration > 0 ? Math.min(safe, Math.max(0, duration - 0.1)) : safe;
}
