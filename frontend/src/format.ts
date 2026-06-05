export function fmtMoney(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const opts: Intl.NumberFormatOptions =
    abs >= 1000
      ? { maximumFractionDigits: 0 }
      : { maximumFractionDigits: 2 };
  return `$${n.toLocaleString('en-US', opts)}`;
}

export function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return `$${n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })}`;
}

/** Format a fraction (0.142) as a percent string (+14.2%). */
export function fmtPct(frac: number, digits = 1, sign = false): string {
  if (!Number.isFinite(frac)) return '—';
  const v = frac * 100;
  const s = v.toFixed(digits);
  return `${sign && v > 0 ? '+' : ''}${s}%`;
}

export function fmtNum(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

export function cagrOfCurve(curve: Array<{ date: string; value: number }>): number | undefined {
  if (curve.length < 2) return undefined;
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (first.value <= 0) return undefined;
  const years =
    (new Date(last.date).getTime() - new Date(first.date).getTime()) / (365.25 * 86_400_000);
  if (years <= 0) return undefined;
  return Math.pow(last.value / first.value, 1 / years) - 1;
}

// Stable-ish color per run for overlays.
const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7', '#ec4899'];
export function runColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
