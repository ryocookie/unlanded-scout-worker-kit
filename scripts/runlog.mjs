/**
 * /scout 1回分の記録（.scout-tmp/run.json）。
 *
 * どの切り口で探し、どの候補が重複・見送り（理由）・投入になったかを scout.mjs の各コマンドが自動で書き足し、
 * 最後に report で GAS（シートの「リサーチログ」タブ）へ送る。管理者がこれを読んで「なぜ伸びなかったか」を分析し、
 * キットを直す。Claude が記録のために余計な手間（トークン）を使わないよう、記録はコマンドの副作用で行う。
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

/** 1回の report で送る上限（GAS 側も同じ上限で切る）。 */
export const MAX_REPORT_ENTRIES = 500;
const MAX_TEXT = 300;

/** @param {Date} [now] */
export function newRun(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return { runId: `${stamp}-${Math.random().toString(36).slice(2, 6)}`, startedAt: now.toISOString(), entries: [] };
}

/** 記録を読む。無い・壊れていれば null（作業は止めない）。 @param {string} path */
export function loadRun(path) {
  if (!existsSync(path)) return null;
  try {
    const run = JSON.parse(readFileSync(path, "utf8"));
    return run && typeof run.runId === "string" && Array.isArray(run.entries) ? run : null;
  } catch {
    return null;
  }
}

/**
 * 並行する check（サブエージェント）に書きかけを読ませると記録が全部消えるので、別名で書いてから置き換える。
 * @param {string} path @param {{ runId: string; startedAt: string; entries: unknown[] }} run
 */
export function saveRun(path, run) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(run)}\n`);
  renameSync(tmp, path);
}

const clip = (value) =>
  String(value ?? "")
    .trim()
    .slice(0, MAX_TEXT);

/**
 * 記録を足した新しい run を返す。
 * @param {{ runId: string; startedAt: string; entries: object[] }} run
 * @param {{ type: string; brand?: string; hp?: string; reason?: string }[]} entries
 * @param {Date} [now]
 */
export function withEntries(run, entries, now = new Date()) {
  const at = now.toISOString();
  const added = entries.map((e) => ({
    at,
    type: clip(e.type),
    brand: clip(e.brand),
    hp: clip(e.hp),
    reason: clip(e.reason),
  }));
  return { ...run, entries: [...run.entries, ...added] };
}

/**
 * GAS へ送る形。多すぎるときは新しいものを残す。
 * @param {{ runId: string; startedAt: string; entries: object[] }} run @param {string | null} [note]
 */
export function reportPayload(run, note = "") {
  return {
    action: "report",
    runId: run.runId,
    startedAt: run.startedAt,
    note: (note ?? "").trim().slice(0, 2000),
    entries: run.entries.slice(-MAX_REPORT_ENTRIES),
  };
}
