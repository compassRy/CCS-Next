export function isDirectCcsSubmissionUrl(url?: string | null, label?: string): boolean {
  const u = url || '';
  const l = label || '';
  return (
    /JP2200[12]\.aspx|TP2000\d\.aspx|JP40001\.aspx|Enquete|Anquete/i.test(u) ||
    /アンケート|Minute\s*Paper|ミニッツペーパー|理解度調査/i.test(l)
  );
}
