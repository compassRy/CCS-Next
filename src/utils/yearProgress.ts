export type YearProgressMode = 'academic' | 'calendar';

export interface YearProgressInfo {
  mode: YearProgressMode;
  label: string;
  percent: number;
  ratio: number;
  elapsedDays: number;
  totalDays: number;
  remainingDays: number;
  ticks: readonly string[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getYearProgress(
  now: Date = new Date(),
  mode: YearProgressMode = 'academic'
): YearProgressInfo {
  const y = now.getFullYear();
  const m = now.getMonth();

  let start: Date;
  let end: Date;
  let label: string;
  let ticks: readonly string[];

  if (mode === 'academic') {
    const fiscalYear = m >= 3 ? y : y - 1;
    start = new Date(fiscalYear, 3, 1);
    end = new Date(fiscalYear + 1, 3, 1);
    label = `${fiscalYear}年度`;
    ticks = ['4月', '7月', '10月', '1月', '3月'];
  } else {
    start = new Date(y, 0, 1);
    end = new Date(y + 1, 0, 1);
    label = `${y}年`;
    ticks = ['1月', '4月', '7月', '10月', '12月'];
  }

  const totalMs = end.getTime() - start.getTime();
  const elapsedMs = Math.max(0, Math.min(totalMs, now.getTime() - start.getTime()));
  const ratio = totalMs > 0 ? elapsedMs / totalMs : 0;
  const percent = Math.round(ratio * 1000) / 10;

  const totalDays = Math.round(totalMs / MS_PER_DAY);
  const todayStart = new Date(y, m, now.getDate()).getTime();
  const elapsedDays = Math.max(1, Math.min(totalDays, Math.floor((todayStart - start.getTime()) / MS_PER_DAY) + 1));
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  return {
    mode,
    label,
    percent,
    ratio,
    elapsedDays,
    totalDays,
    remainingDays,
    ticks,
  };
}
