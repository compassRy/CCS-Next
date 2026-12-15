export function isMinutePaperUrl(url?: string | null): boolean {
  return /JP22002\.aspx/i.test(url || '');
}

export function isDirectCcsSubmissionUrl(url?: string | null, label?: string): boolean {
  const u = url || '';
  if (isMinutePaperUrl(u)) return false;
  const l = label || '';
  return (
    /JP22001\.aspx|TP2000\d\.aspx|JP40001\.aspx|Enquete|Anquete/i.test(u) ||
    /アンケート|Minute\s*Paper|ミニッツペーパー|理解度調査/i.test(l)
  );
}
