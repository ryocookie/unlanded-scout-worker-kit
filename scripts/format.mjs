/**
 * scout.mjs の出力の形。Claude が読む量（トークン）を減らすため、1件1行・必要な情報だけにする。
 */

/** @param {{ brand: string; duplicate: boolean; reason?: string; triedBefore?: string }[]} results */
export function formatCheck(results) {
  const lines = results.map((r) => {
    if (r.duplicate) return `DUP   ${r.brand} — ${r.reason ?? "重複"}`;
    if (r.triedBefore) return `TRIED ${r.brand} — ${r.triedBefore}`;
    return `OK    ${r.brand}`;
  });
  const ok = results.filter((r) => !r.duplicate && !r.triedBefore).length;
  return [...lines, `→ ${results.length}件中 調べてよい候補 ${ok}件（OK のものだけ調べる）`].join("\n");
}

/**
 * @param {{ ok: boolean; accepted: { brand: string; index?: number; mainRow?: number }[];
 *   rejected: { brand: string; index?: number; errors?: string[] }[]; error?: string; message?: string;
 *   unsent?: { brand: string; index?: number }[]; submittedToday?: number; remainingToday?: number }} res
 */
export function formatSubmit(res) {
  const lines = [
    ...res.accepted.map((a) => `+ ${a.brand}${a.mainRow ? ` → 本リスト ${a.mainRow}行目` : ""}`),
    ...res.rejected.map((r) => `- ${r.brand}: ${(r.errors ?? []).join(" / ")}`),
  ];
  if (!res.ok) {
    lines.push(`! 送信エラー: ${res.error}`);
    lines.push(
      `! 未送信: ${(res.unsent ?? []).map((u) => u.brand).join(", ")}（この分だけ新しいファイルにして再投入）`,
    );
  }
  const today =
    res.submittedToday === undefined ? "" : ` / 本日 ${res.submittedToday}件（残り ${res.remainingToday}件）`;
  return [`登録 ${res.accepted.length}件 / 却下 ${res.rejected.length}件${today}`, ...lines].join("\n");
}
