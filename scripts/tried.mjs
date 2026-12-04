/**
 * 調べて見送った商品の記録（.scout-tmp/tried.json）。次のラウンドや次回の /scout で同じ商品を調べ直さないため。
 * 作業者の PC にだけ置き、GAS・シートには送らない。
 */

import { existsSync, readFileSync } from "node:fs";

/** 見送りの記録を覚えておく日数（日本上陸や連絡先の状況は変わり得るので、古いものは忘れる）。 */
const TRIED_KEEP_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const cleanStr = (value) => String(value ?? "").trim();

/** @param {string} brand */
export function normalizeBrand(brand) {
  return cleanStr(brand)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** @param {string} url */
export function hostOf(url) {
  const match = cleanStr(url).match(/^https?:\/\/([^/?#:]+)/i);
  return match ? match[1].toLowerCase().replace(/^www\./, "") : "";
}

/**
 * 見送り記録を読み、期限切れを落とす。壊れていたら空として扱う（作業を止めない）。
 * @param {string} [path] @param {Date} [now]
 * @returns {{ brand: string; hp: string; reason: string; at: string }[]}
 */
export function loadTried(path, now = new Date()) {
  if (!existsSync(path)) return [];
  try {
    const list = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(list)) return [];
    return list.filter(
      (t) => t && typeof t.brand === "string" && now.getTime() - Date.parse(t.at) < TRIED_KEEP_DAYS * DAY_MS,
    );
  } catch {
    return [];
  }
}

/**
 * 見送りを1件足した新しい一覧（同じブランドの古い記録は置き換える）。
 * @param {{ brand: string; hp: string; reason: string; at: string }[]} list
 * @param {{ brand: string; hp: string; reason: string }} entry @param {Date} [now]
 */
export function addTried(list, entry, now = new Date()) {
  const key = normalizeBrand(entry.brand);
  return [...list.filter((t) => normalizeBrand(t.brand) !== key), { ...entry, at: now.toISOString() }];
}

/**
 * 見送り記録にブランド名か公式HPのドメインが一致すれば、その記録を返す。
 * @param {{ brand: string; hp: string; reason: string; at: string }[]} list @param {string} brand @param {string} hp
 */
export function findTried(list, brand, hp) {
  const key = normalizeBrand(brand);
  const host = hostOf(hp);
  return list.find((t) => (key && normalizeBrand(t.brand) === key) || (host && hostOf(t.hp) === host)) ?? null;
}
