export function isRecentNotificationDate(dateStr?: string, windowDays = 3): boolean {
  const raw = (dateStr || '').trim();
  if (!raw) return false;
  if (raw === '新着') return true;

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  let target: Date | null = null;
  const fullMatch = raw.match(/(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if (fullMatch) {
    target = new Date(Number(fullMatch[1]), Number(fullMatch[2]) - 1, Number(fullMatch[3]));
  } else {
    const shortMatch = raw.match(/^(\d{1,2})[\/月](\d{1,2})日?/);
    if (shortMatch) {
      let year = now.getFullYear();
      const month = Number(shortMatch[1]) - 1;
      const day = Number(shortMatch[2]);
      const candidate = new Date(year, month, day);
      if (candidate.getTime() - todayMid > 30 * 86_400_000) {
        year -= 1;
      }
      target = new Date(year, month, day);
    }
  }

  if (!target || Number.isNaN(target.getTime())) return false;
  const diffDays = Math.floor((todayMid - target.getTime()) / 86_400_000);
  return diffDays >= 0 && diffDays < windowDays;
}
