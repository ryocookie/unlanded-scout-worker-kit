/**
 * /scout の「探し方」を順番に出す（node scripts/scout.mjs plan）。
 *
 * 同じ検索を繰り返すと同じ有名ブランドばかり出て、重複や日本上陸済みで落ちる。そこで「ジャンル × 探し先（言語）」の
 * 切り口を回し、前回の続きから出す。作業者ごとに出発点をずらし、作業者同士が同じ所を探さないようにする。
 * ジャンルは本リストで件数の少ないものから回す（GAS の context が返す categoryCounts）。
 */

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
 * 探し先。数は「数+1 が 2・3・5 と互いに素」になる 16 にしてある（planAngles がジャンル×探し先の全組み合わせを回るため）。{g} はジャンルの検索語、{y} は今年。1回の検索で複数ブランドが見つかる一覧・まとめ・受賞ページを優先している。
 * Kickstarter / Indiegogo などは検索スニペットだけで見る（search_only）。
 */
export const SOURCES = [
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

/** 作業者名から出発点を決める（同じ名前なら毎回同じ）。 */
export function workerOffset(worker, size) {
  let h = 0;
  for (const ch of String(worker || "")) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return size > 0 ? h % size : 0;
}

/**
 * ジャンルを本リストの件数が少ない順に並べる（同数なら元の順）。
 * @param {{ key: string; label: string }[]} genres @param {Record<string, number>} counts ラベル → 件数
 */
export function orderGenres(genres, counts = {}) {
  return genres
    .map((g, i) => ({ ...g, i, n: counts[g.label] ?? 0 }))
    .toSorted((a, b) => a.n - b.n || a.i - b.i)
    .map(({ key, label }) => ({ key, label }));
}

/**
 * cursor から count 個の切り口を出す。
 * @param {{ genres: { key: string; label: string }[]; worker: string; cursor: number; count: number; year: number;
 *   genreKey?: string; counts?: Record<string, number> }} input
 * @returns {{ angles: { genre: string; source: string; query: string }[]; nextCursor: number }}
 */
export function planAngles({ genres, worker, cursor, count, year, genreKey = "", counts = {} }) {
  const pool = genreKey ? genres.filter((g) => g.key === genreKey) : orderGenres(genres, counts);
  if (pool.length === 0) throw new Error(`不明なジャンルです: ${genreKey}`);
  const size = SOURCES.length;
  const offset = workerOffset(worker, size);
  const angles = [];
  for (let k = 0; k < count; k += 1) {
    // 1手ごとに探し先もジャンルも変えつつ、pool.length × size 手で全組み合わせを1回ずつ回る
    const p = (cursor + k) % (pool.length * size);
    const source = SOURCES[(offset + p) % size];
    const genre = pool[(p + Math.floor(p / size)) % pool.length];
    const term = GENRE_TERMS[genre.key] ?? genre.label;
    angles.push({
      genre: genre.label,
      source: source.name,
      query: source.query.replaceAll("{g}", term).replaceAll("{y}", String(year)),
    });
  }
  return { angles, nextCursor: cursor + count };
}
