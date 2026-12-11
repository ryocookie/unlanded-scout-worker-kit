/**
 * 候補を拾い終えた一覧ページ（まとめ記事・受賞一覧など）。同じページからまた拾うと重複ばかりになるので、
 * check --from で記録し、次からは pages コマンドで避ける。
 */

/** 同じページを同じものとみなすためのキー（プロトコル・www・計測用のクエリ・末尾のスラッシュを無視。?v= や ?page= は別のページ）。 @param {string} url */
export function pageKey(url) {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/#.*$/, "")
    .replace(/([?&])(?:utm_[^&]*|fbclid=[^&]*|gclid=[^&]*)(?=&|$)/g, "$1")
    .replace(/[?&]+$/, "")
    .replace(/\/+$/, "");
}

/** @param {string[]} urls @param {string[]} usedPages */
export function formatPages(urls, usedPages) {
  const used = new Set(usedPages.map(pageKey));
  return urls.map((url) => `${used.has(pageKey(url)) ? "USED" : "NEW"} ${url}`).join("\n");
}

/**
 * check の引数から --angle（直前の plan の番号）と --from（候補を拾ったページ）を取り出す。
 * @param {string[]} args @returns {{ angle: number; from: string; rest: string[] }}
 */
export function takeSourceOptions(args) {
  let angle = 0;
  let from = "";
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--angle") angle = Math.floor(Number(args[++i])) || 0;
    else if (args[i] === "--from") from = (args[++i] ?? "").trim();
    else rest.push(args[i]);
  }
  return { angle, from: /^https?:\/\//i.test(from) ? from : "", rest };
}

/**
 * 探し先の記録（リサーチログの種類 source）。どの探し先・ページから何件拾い、何件が新しかったか。どちらも無ければ null。
 * @param {{ angle: number; from: string }} options @param {string[]} angleSources 直前の plan の探し先（番号順）
 * @param {{ duplicate?: boolean; triedBefore?: string }[]} results
 */
export function sourceEntry({ angle, from }, angleSources, results) {
  const name = angleSources[angle - 1] ?? "";
  if (!name && !from) return null;
  const fresh = results.filter((r) => !r.duplicate && !r.triedBefore).length;
  return { type: "source", brand: name, hp: from, reason: `${fresh}/${results.length}` };
}

/** 今回の記録（run.json の entries）のうち、候補を拾い終えたページ。 @param {{ type?: string; hp?: string }[]} entries */
export function usedPagesOf(entries) {
  return entries.filter((e) => e.type === "source" && e.hp).map((e) => e.hp ?? "");
}
