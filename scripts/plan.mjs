/**
 * /scout の「探し方」を順番に出す（node scripts/scout.mjs plan）。
 *
 * 同じ検索を繰り返すと同じ有名ブランドばかり出て、重複や日本上陸済みで落ちる。そこで「ジャンル × 探し先（言語）」の
 * 切り口を回し、前回の続きから出す。作業者ごとに出発点をずらし、作業者同士が同じ所を探さないようにする。
 * ジャンルは本リストで件数の少ないものから回す（GAS の context が返す categoryCounts を GENRE_KEYWORDS で6ジャンルに寄せる）。
 *
 * 各切り口には、コンサル提供「海外メーカーリサーチ一式」のジャンル別指針（GENRE_GUIDES）から
 * 対象・入口・落ちやすい点と、C1 の前例（1,000万円超の実例 URL＋金額）を添える。
 */

import { subGenresFor } from "./genre-guides.mjs";

export { SUB_GENRES, formatPrecedentAmount, subGenresFor } from "./genre-guides.mjs";

/** ジャンルの検索語（英語）。キーは GAS の INTAKE_GENRES / config/genres.yaml と同じ。 */
export const GENRE_TERMS = {
  gadget: "gadget",
  ai_device: "AI wearable device",
  coffee: "coffee gear",
  camp: "camping gear",
  home_kitchen: "kitchen appliance",
  other: "design product",
};

/**
 * 探し先。数は「数+1 が 2・3・5 と互いに素」になる 18 にしてある（planAngles がジャンル×探し先の全組み合わせを回るため）。{g} はジャンルの検索語、{y} は今年。1回の検索で複数ブランドが見つかる一覧・まとめ・受賞ページを優先している。
 * 先頭2つはコンサルの探し方（専門メディアのレビュー、卸・代理店募集の逆引き）に対応する。
 * Kickstarter / Indiegogo などは検索スニペットだけで見る（search_only）。
 */
export const SOURCES = [
  { name: "海外専門メディアのレビュー", query: "{g} review {y} techradar OR theverge OR engadget" },
  { name: "卸・代理店募集の逆引き", query: '"{g}" "become a distributor" {y}' },
  { name: "Kickstarter（達成済み）", query: "kickstarter funded {g} {y}" },
  { name: "Gadget Flow などのまとめ", query: "best new {g} {y} roundup" },
  { name: "Indiegogo InDemand", query: "indiegogo indemand {g} {y}" },
  { name: "デザイン賞（Red Dot / iF）", query: "red dot award {y} {g} winner" },
  { name: "Wadiz（韓国）", query: "와디즈 펀딩 성공 {g} {y}" },
  { name: "BackerKit・Crowd Supply", query: "backerkit OR crowdsupply {g} {y}" },
  { name: "展示会（CES・IFA など）", query: "CES {y} innovation award {g}" },
  { name: "zeczec（台湾）", query: "嘖嘖 募資 成功 {g} {y}" },
  { name: "デザインメディア（Yanko / Core77 / designboom）", query: "yanko design {g} {y}" },
  { name: "Startnext・ドイツ", query: "neues {g} startup {y} crowdfunding Deutschland" },
  { name: "Ulule・フランス", query: "ulule {g} {y} financé" },
  { name: "D2C ブランド特集", query: "independent {g} brand direct to consumer {y}" },
  { name: "Product Hunt（ハードウェア）", query: "product hunt hardware {g} {y}" },
  { name: "Verkami・スペイン / 北欧デザイン", query: "nordic design {g} brand {y}" },
  { name: "Kickstarter「Projects We Love」", query: 'kickstarter "projects we love" {g} {y}' },
  { name: "ISPO・Ambiente などのアワード", query: "ISPO award {y} {g} OR ambiente {y} {g} innovation" },
];

/**
 * 本リストのカテゴリーは「ガジェット」「アウトドア」「生活家電」など自由な書き方なので、キーワードで6ジャンルに寄せる。
 * 上から順に最初に当たったジャンル（「キッチンガジェット」は家電・キッチン、「アウトドア×AI」は AI 機器）。どれにも
 * 当たらなければ other。
 */
export const GENRE_KEYWORDS = [
  ["ai_device", ["AI", "ＡＩ"]],
  ["coffee", ["コーヒー", "珈琲", "エスプレッソ"]],
  ["camp", ["アウトドア", "キャンプ", "登山", "釣り"]],
  [
    "home_kitchen",
    ["キッチン", "調理", "家電", "生活", "寝具", "睡眠", "インテリア", "家具", "照明", "ウォーターサーバー"],
  ],
  ["gadget", ["ガジェット", "スマホ", "カメラ", "PC", "オーディオ", "テクノロジー", "スマート", "電子"]],
];

/** @param {string | null | undefined} category @param {{ key: string; label: string }[]} genres @returns {string} ジャンルのキー */
export function genreOfCategory(category, genres) {
  const text = (category ?? "").trim();
  const exact = genres.find((g) => g.label === text);
  if (exact) return exact.key;
  for (const [key, words] of GENRE_KEYWORDS) {
    if (words.some((w) => text.includes(w))) return key;
  }
  return "other";
}

/**
 * カテゴリー別件数（GAS の categoryCounts）をジャンルのキー別に足し上げる。
 * @param {Record<string, number | string> | null | undefined} categoryCounts @param {{ key: string; label: string }[]} genres
 */
export function countByGenre(categoryCounts, genres) {
  const out = Object.fromEntries(genres.map((g) => [g.key, 0]));
  for (const [category, n] of Object.entries(categoryCounts || {})) {
    const key = genreOfCategory(category, genres);
    out[key] = (out[key] ?? 0) + (Number(n) || 0);
  }
  return out;
}

/** 作業者名から出発点を決める（同じ名前なら毎回同じ）。 */
export function workerOffset(worker, size) {
  let h = 0;
  for (const ch of String(worker || "")) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return size > 0 ? h % size : 0;
}

/**
 * ジャンルを本リストの件数が少ない順に並べる（同数なら元の順）。
 * @param {{ key: string; label: string }[]} genres @param {Record<string, number>} categoryCounts カテゴリー → 件数
 */
export function orderGenres(genres, categoryCounts = {}) {
  const counts = countByGenre(categoryCounts, genres);
  return genres
    .map((g, i) => ({ ...g, i, n: counts[g.key] ?? 0 }))
    .toSorted((a, b) => a.n - b.n || a.i - b.i)
    .map(({ key, label }) => ({ key, label }));
}

/** これ以上照会した探し先だけ、重複の多さを判断する。 */
const MIN_CHECKED = 20;
/** 新しい候補（OK）の割合がこれより少ない探し先は、出し尽くしたとみなす。 */
const MIN_FRESH_RATE = 0.6;
/** 探し先の一覧を2周するうち1周だけ、出し尽くした探し先を休ませる（休ませたままだと、状況が変わっても気づけない）。 */
const REST_EVERY = 2;

/** 一度に休ませる探し先の割合の上限。ほとんどを休ませると、残った1〜2か所に切り口が集中する。 */
const MAX_REST_SHARE = 0.5;

/**
 * 出し尽くした探し先の名前。多すぎるときは、新しい候補の割合が低いものから半分まで。
 * @param {Record<string, { checked?: number; fresh?: number }> | null | undefined} stats 投入先の sourceStats
 */
export function exhaustedSources(stats) {
  const worst = SOURCES.map(({ name }) => {
    const checked = Number(stats?.[name]?.checked) || 0;
    const fresh = Number(stats?.[name]?.fresh) || 0;
    return { name, checked, rate: checked > 0 ? fresh / checked : 1 };
  })
    .filter((s) => s.checked >= MIN_CHECKED && s.rate < MIN_FRESH_RATE)
    .toSorted((a, b) => a.rate - b.rate)
    .slice(0, Math.floor(SOURCES.length * MAX_REST_SHARE));
  return new Set(worst.map((s) => s.name));
}

/**
 * start 番目から見て最初の、今回まだ出していない探し先（全部出したら start 番目）。
 * @param {{ name: string; query: string }[]} sources @param {number} start @param {Set<string>} used
 */
function unusedSource(sources, start, used) {
  const rotated = sources.map((_, step) => sources[(start + step) % sources.length]);
  return rotated.find((s) => !used.has(s.name)) ?? rotated[0];
}

/**
 * cursor から count 個の切り口を出す。
 * @param {{ genres: { key: string; label: string }[]; worker: string; cursor: number; count: number; year: number;
 *   genreKey?: string; counts?: Record<string, number>; sourceStats?: Record<string, { checked?: number; fresh?: number }> }} input
 * @returns {{ angles: { genre: string; source: string; query: string; guide: { label: string; counts: { makuake: number; greenfunding: number; total: number }; targets: string; entrances: string; pitfalls: string; precedents: { name: string; url: string; amount: number }[] } | null }[]; nextCursor: number }}
 */
export function planAngles({ genres, worker, cursor, count, year, genreKey = "", counts = {}, sourceStats = {} }) {
  const pool = genreKey ? genres.filter((g) => g.key === genreKey) : orderGenres(genres, counts);
  if (pool.length === 0) throw new Error(`不明なジャンルです: ${genreKey}`);
  const size = SOURCES.length;
  const offset = workerOffset(worker, size);
  const exhausted = exhaustedSources(sourceStats);
  const freshSources = SOURCES.filter((s) => !exhausted.has(s.name));
  const angles = [];
  for (let k = 0; k < count; k += 1) {
    // 1手ごとに探し先もジャンルも変えつつ、pool.length × size 手で全組み合わせを1回ずつ回る
    const p = (cursor + k) % (pool.length * size);
    const isResting = Math.floor((cursor + k) / size) % REST_EVERY === 0;
    const sources = isResting ? freshSources : SOURCES;
    const used = new Set(angles.map((a) => a.source));
    const source = unusedSource(sources, (offset + p) % sources.length, used);
    const genre = pool[(p + Math.floor(p / size)) % pool.length];
    const term = GENRE_TERMS[genre.key] ?? genre.label;
    // 同じジャンルでも毎回違うサブジャンル・前例を出し、似た検索の繰り返しを避ける
    const subs = subGenresFor(genre.key);
    const guide = subs.length > 0 ? subs[(cursor + k) % subs.length] : null;
    angles.push({
      genre: genre.label,
      source: source.name,
      query: source.query.replaceAll("{g}", term).replaceAll("{y}", String(year)),
      guide: guide
        ? {
            label: guide.label,
            counts: guide.counts,
            targets: guide.targets,
            entrances: guide.entrances,
            pitfalls: guide.pitfalls,
            precedents: guide.precedents,
          }
        : null,
    });
  }
  return { angles, nextCursor: cursor + count };
}
