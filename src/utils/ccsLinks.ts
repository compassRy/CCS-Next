export function isSyllabusUrl(url?: string | null): boolean {
  const u = url || '';
  return /SL01002\.aspx/i.test(u) || /SL\d+\.aspx.*[?&](?:jugyou_id|kougi_id|slbs_id|id)=/i.test(u);
}

export function isDirectCcsSubmissionUrl(url?: string | null, label?: string): boolean {
  const u = url || '';
  const l = label || '';
  return (
    /JP2200\d\.aspx|JP2400\d\.aspx|JP2500\d\.aspx|TP2000\d\.aspx|TP2100\d\.aspx|TP10122\.aspx|TP10131\.aspx|JP40001\.aspx|Enquete|Anquete|Clicker/i.test(
      u
    ) ||
    /提出|回答|受験|アンケート|Minute\s*Paper|ミニッツペーパー|理解度調査|レポート|小テスト|クリッカー|Clicker|返信する|再質問|新規相談|入力/i.test(
      l
    )
  );
}
