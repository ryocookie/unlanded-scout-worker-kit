#!/usr/bin/env node
/**
 * unlanded-scout 配布用リサーチ投入 CLI（依存ゼロ・Node.js 18+ 標準機能のみ）。
 *
 * 使い方:
 *   node scripts/scout.mjs setup [--url <GAS Web アプリ URL> --token <個人トークン>]
 *   node scripts/scout.mjs status
 *   node scripts/scout.mjs plan [--genre coffee] [--count 4]
 *   node scripts/scout.mjs check "Brand|https://example.com" "Brand2|https://example2.com"
 *   node scripts/scout.mjs check --brand "Brand" --hp "https://example.com"
 *   node scripts/scout.mjs check .scout-tmp/check.json
 *   node scripts/scout.mjs skip --brand "Brand" --hp "https://example.com" --reason "日本で正規販売済み"
 *   node scripts/scout.mjs validate .scout-tmp/batch.json
 *   node scripts/scout.mjs report --note "伸びなかった理由の一言"
 *   node scripts/scout.mjs update
 *   node scripts/scout.mjs cloud-prompt --count 10 --genre coffee
 *   node scripts/scout.mjs submit .scout-tmp/batch.json
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import * as tls from "node:tls";
import { fileURLToPath } from "node:url";
import { formatCheck, formatSubmit } from "./format.mjs";
import { formatPages, sourceEntry, takeSourceOptions, usedPagesOf } from "./pages.mjs";
import { formatPrecedentAmount, planAngles } from "./plan.mjs";
export { formatCheck, formatSubmit } from "./format.mjs";
import { addTried, findTried, loadTried as loadTriedFrom, mergeServerSkips } from "./tried.mjs";

export { addTried, findTried, hostOf, mergeServerSkips, normalizeBrand } from "./tried.mjs";
import { loadRun, newRun, reportPayload, saveRun, withEntries } from "./runlog.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const KIT_ROOT = resolve(SCRIPT_DIR, "..");
const ENV_PATH = resolve(KIT_ROOT, ".env");
const TMP_DIR = resolve(KIT_ROOT, ".scout-tmp");
/** 調べて見送った商品（tried.mjs）。 */
const TRIED_PATH = resolve(TMP_DIR, "tried.json");
/** plan の続きの位置。 */
const ROTATION_PATH = resolve(TMP_DIR, "rotation.json");
/** 直前の plan の探し先（番号順）。check --angle が読む。 */
const ANGLES_PATH = resolve(TMP_DIR, "angles.json");
const DEFAULT_PLAN_COUNT = 4;
/** 今回の /scout の記録（runlog.mjs）。report で送ったら消す。 */
const RUN_PATH = resolve(TMP_DIR, "run.json");
const GIT_TIMEOUT_MS = 30_000;
/**
 * 投入先（apps-script/intake.gs の INTAKE_VERSION）に必要な版。古い版のまま残ったデプロイで受け付けると、本リストに
 * 入らず「リサーチ候補」に未確認で溜まる（2026-12-04 に実際に起きた）ため、古ければ投入しない。
 */
export const REQUIRED_INTAKE_VERSION = 2;
/** キットのリポジトリの origin に含まれる名前（公開のキット用リポジトリ・本体リポジトリの両方）。 */
const KIT_REPO_MARK = "unlanded-scout";

const HTTP_URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// 並行輸入品が出ている製品は投入しない（2026-12-16〜。メーカーが並行輸入を止められず独占を出しにくいため）。
const JP_STATUSES = new Set(["not_landed"]);
/** GAS 側の上限（intake.gs の INTAKE_MAX_BATCH / check の 50 件）。超える分はここで分けて送る。 */
const SUBMIT_CHUNK = 20;
const CHECK_CHUNK = 50;

/** @param {string | null | undefined} text @returns {Record<string, string>} */
export function parseEnvText(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const rawLine of (text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

export function loadConfig(envPath = ENV_PATH, env = process.env) {
  const fileEnv = existsSync(envPath) ? parseEnvText(readFileSync(envPath, "utf8")) : {};
  return {
    intakeUrl: (env.INTAKE_URL ?? fileEnv.INTAKE_URL ?? "").trim(),
    intakeToken: (env.INTAKE_TOKEN ?? fileEnv.INTAKE_TOKEN ?? "").trim(),
  };
}

function cleanStr(value) {
  return String(value ?? "").trim();
}

function parseUrlList(value) {
  if (Array.isArray(value)) return value.map(cleanStr).filter(Boolean);
  return cleanStr(value)
    .split(/[\s,]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

/** GAS 側と同じルールでローカル事前検証を行う。 */
export function validateCandidateItem(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["候補データは JSON オブジェクトにしてください"] };
  }
  const brand = cleanStr(raw.brand);
  const product = cleanStr(raw.product);
  const category = cleanStr(raw.category);
  const sellingPoint = cleanStr(raw.selling_point);
  const hp = cleanStr(raw.hp);
  const email = cleanStr(raw.email);
  const emailSrc = cleanStr(raw.email_src);
  const contactForm = cleanStr(raw.contact_form);
  const details = cleanStr(raw.details);
  const jpStatus = cleanStr(raw.jp_status);
  const jpEvidence = parseUrlList(raw.jp_evidence);

  if (!brand) errors.push("brand（ブランド名）は必須です");
  if (!product) errors.push("product（プロダクト）は必須です");
  if (!category) errors.push("category（カテゴリー）は必須です");
  if (!sellingPoint) errors.push("selling_point（訴求軸）は必須です");
  if (!details) errors.push("details（詳細）は必須です");
  if (!hp || !HTTP_URL_RE.test(hp)) errors.push("hp（公式HP）は http(s):// で始まる URL が必須です");
  if (jpStatus === "parallel_import_only") {
    errors.push("並行輸入品が日本で出ている製品は投入しません（skip に記録してください）");
  } else if (!JP_STATUSES.has(jpStatus)) {
    errors.push("jp_status は not_landed にしてください");
  }
  if (jpEvidence.length === 0) {
    errors.push("jp_evidence（未上陸判定の根拠URL）は1件以上必須です");
  } else {
    for (const u of jpEvidence) {
      if (!HTTP_URL_RE.test(u)) errors.push(`jp_evidence に不正な URL があります: ${u}`);
    }
  }
  if (email && !EMAIL_RE.test(email)) errors.push("email の形式が正しくありません");
  if (email && (!emailSrc || !HTTP_URL_RE.test(emailSrc))) {
    errors.push("email を入れる場合は email_src（メールアドレス掲載元URL）が必須です");
  }
  if (contactForm && !HTTP_URL_RE.test(contactForm)) {
    errors.push("contact_form は http(s):// で始まる URL にしてください");
  }
  if (!email && !contactForm) {
    errors.push("連絡手段として email または contact_form のどちらかが必須です");
  }

  for (const [field, label] of [
    ["distributor_page", "卸担当者向け"],
    ["facebook", "Facebook"],
    ["instagram", "Instagram"],
    ["linkedin", "Linkdin"],
    ["crowdfunding", "クラファン"],
    ["other", "その他参考"],
  ]) {
    const v = cleanStr(raw[field]);
    if (v && !HTTP_URL_RE.test(v)) errors.push(`${label}（${field}）は http(s):// で始まる URL にしてください`);
  }

  return errors.length === 0 ? { ok: true, errors: [] } : { ok: false, errors };
}

export function parseItemsPayload(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object" && Array.isArray(raw.items)) return raw.items;
  if (raw && typeof raw === "object") return [raw];
  throw new Error("JSON は配列（[...]）または { items: [...] } にしてください");
}

const LOCAL_CERT_ERROR_CODES = new Set([
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

/** @param {unknown} err @returns {string} */
/** クラウドの環境で投入先が許可されていないときに出るエラー。 */
const NETWORK_BLOCKED_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"]);
const NETWORK_BLOCKED_HINT =
  "クラウドの環境で動いている場合: 環境の設定の「Network access」の許可ドメインに script.google.com と script.googleusercontent.com を追加してください（GUIDE.html「PCを閉じたまま自動で回す」）。";

function errorCauseCode(err) {
  if (!err || typeof err !== "object") return "";
  if (
    "cause" in err &&
    err.cause &&
    typeof err.cause === "object" &&
    "code" in err.cause &&
    typeof err.cause.code === "string"
  ) {
    return err.cause.code;
  }
  if ("code" in err && typeof err.code === "string") return err.code;
  return "";
}

/** @param {unknown} err @returns {boolean} */
export function isLocalCertError(err) {
  return LOCAL_CERT_ERROR_CODES.has(errorCauseCode(err));
}

/** @param {unknown} err @returns {string} */
export function formatError(err) {
  if (!(err instanceof Error)) {
    if (err === null || err === undefined) return String(err);
    return typeof err === "string"
      ? err
      : typeof err === "number" || typeof err === "boolean"
        ? String(err)
        : (JSON.stringify(err) ?? "unknown error");
  }
  const cause = err.cause;
  if (cause && typeof cause === "object") {
    const code = "code" in cause && typeof cause.code === "string" ? cause.code : "";
    const msg = "message" in cause && typeof cause.message === "string" ? cause.message : "";
    const detail = code && msg ? `${code}: ${msg}` : code || msg;
    if (detail) return `${err.message} (${detail})`;
  }
  return err.message;
}

/**
 * Node.js 22.15+ / 24+ / 26+ で OS のシステム証明書ストア（macOS Keychain / Windows 証明書ストア）を
 * 使って厳格な TLS 検証のまま POST + 302 リダイレクトを実行する。
 * @param {string} targetUrl
 * @param {string} bodyText
 * @param {number} [maxRedirects]
 * @returns {Promise<{ status: number; text: string }>}
 */
function requestWithSystemCa(targetUrl, bodyText, maxRedirects = 5) {
  const ca =
    typeof tls.getCACertificates === "function"
      ? [...tls.getCACertificates("default"), ...tls.getCACertificates("system")]
      : undefined;

  /** @param {string} currentUrl @param {"POST" | "GET"} method @param {number} left @returns {Promise<{ status: number; text: string }>} */
  const send = (currentUrl, method, left) =>
    new Promise((resolvePromise, rejectPromise) => {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        rejectPromise(new Error(`非対応のプロトコルです: ${parsed.protocol}`));
        return;
      }
      const fn = parsed.protocol === "https:" ? httpsRequest : httpRequest;
      const bodyBuf = method === "POST" ? Buffer.from(bodyText, "utf8") : null;
      const headers = bodyBuf
        ? { "content-type": "application/json; charset=utf-8", "content-length": String(bodyBuf.length) }
        : {};
      const req = fn(
        parsed,
        {
          method,
          headers,
          ...(parsed.protocol === "https:" && ca ? { ca } : {}),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const loc = res.headers.location;
          if ([301, 302, 303, 307, 308].includes(status) && loc && left > 0) {
            res.resume();
            const nextUrl = new URL(loc, currentUrl).href;
            const nextMethod = status === 307 || status === 308 ? method : "GET";
            send(nextUrl, nextMethod, left - 1).then(resolvePromise, rejectPromise);
            return;
          }
          /** @type {Buffer[]} */
          const chunks = [];
          res.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          res.on("end", () => resolvePromise({ status, text: Buffer.concat(chunks).toString("utf8") }));
          res.on("error", rejectPromise);
        },
      );
      req.on("error", rejectPromise);
      req.setTimeout(60_000, () => req.destroy(new Error("GAS への接続がタイムアウトしました")));
      if (bodyBuf) req.write(bodyBuf);
      req.end();
    });

  return send(targetUrl, "POST", maxRedirects);
}

/**
 * 古い Node.js（tls.getCACertificates 非対応）向けフォールバック。
 * OS 標準の curl（Keychain / Schannel 参照、厳格な TLS 検証あり）を stdin 経由で呼ぶ（トークンを引数に出さない）。
 * @param {string} targetUrl
 * @param {string} bodyText
 * @returns {{ status: number; text: string }}
 */
function requestWithCurl(targetUrl, bodyText) {
  const out = execFileSync(
    "curl",
    [
      "-sS",
      "-L",
      "--max-time",
      "60",
      "-H",
      "content-type: application/json; charset=utf-8",
      "--data-binary",
      "@-",
      "-w",
      "\n%{http_code}",
      targetUrl,
    ],
    { input: bodyText, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  );
  const split = out.lastIndexOf("\n");
  const status = split >= 0 ? Number(out.slice(split + 1).trim()) : 0;
  const text = split >= 0 ? out.slice(0, split) : out;
  return { status, text };
}

/**
 * @param {string} url
 * @param {Record<string, unknown>} payload
 * @param {(input: string, init?: RequestInit) => Promise<Response>} [fetchFn]
 */
export async function postGas(url, payload, fetchFn = globalThis.fetch) {
  if (!url) {
    throw new Error(
      "INTAKE_URL が未設定です。先に `node scripts/scout.mjs setup` を実行してください（クラウドの定期実行では、環境の「Environment variables」に INTAKE_URL と INTAKE_TOKEN を入れてください）",
    );
  }
  if (!payload.token) {
    throw new Error("INTAKE_TOKEN が未設定です。先に `node scripts/scout.mjs setup` を実行してください");
  }
  const bodyText = JSON.stringify(payload);
  let status = 0;
  let text = "";

  try {
    const response = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: bodyText,
      redirect: "follow",
    });
    status = response.status;
    text = await response.text();
  } catch (err) {
    if (fetchFn === globalThis.fetch && isLocalCertError(err)) {
      const getCa = /** @type {{ getCACertificates?: unknown }} */ (tls).getCACertificates;
      const fallback =
        typeof getCa === "function" ? await requestWithSystemCa(url, bodyText) : requestWithCurl(url, bodyText);
      status = fallback.status;
      text = fallback.text;
    } else {
      throw new Error(formatError(err), { cause: err });
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const looksHtml = /^\s*</.test(text);
    const hint = looksHtml
      ? "Google のログイン画面またはエラーHTMLが返りました。GAS Web アプリの公開設定が「全員」になっているか、URL が /exec で終わっているか確認してください。"
      : `応答の先頭: ${text.slice(0, 160)}`;
    throw new Error(`GAS からの応答を JSON として読めませんでした（HTTP ${status}）。${hint}`);
  }
  if (status < 200 || status >= 300 || !parsed.ok) {
    throw new Error(parsed.error || `GAS エラー（HTTP ${status}）`);
  }
  return parsed;
}

/** @template T @param {readonly T[]} items @param {number} size @returns {T[][]} */
export function chunkItems(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * 50 件ずつ重複照会し、結果を1つにまとめる。
 * @param {(payload: Record<string, unknown>) => Promise<any>} post
 * @param {{ brand: string; hp: string }[]} items
 */
export async function checkInChunks(post, items) {
  const results = [];
  for (const part of chunkItems(items, CHECK_CHUNK)) {
    const res = await post({ action: "check", items: part });
    results.push(...(res.results ?? []));
  }
  return { ok: true, results };
}

/**
 * 20 件ずつ投入し、結果を1つにまとめる（index は元の配列の位置）。
 * 途中で通信エラーになったら、それまでの結果と未送信の候補（unsent）を返す。
 * @param {(payload: Record<string, unknown>) => Promise<any>} post
 * @param {unknown[]} items
 */
export async function submitInChunks(post, items) {
  const accepted = [];
  const rejected = [];
  let last = null;
  const parts = chunkItems(items, SUBMIT_CHUNK);
  for (let p = 0; p < parts.length; p += 1) {
    const offset = p * SUBMIT_CHUNK;
    let res;
    try {
      res = await post({ action: "submit", items: parts[p] });
    } catch (err) {
      const unsent = items.slice(offset).map((item, i) => ({
        index: offset + i,
        brand: cleanStr(item && typeof item === "object" && "brand" in item ? item.brand : ""),
      }));
      return {
        ok: false,
        error: formatError(err),
        message:
          "途中で送信に失敗しました。accepted は登録済みです。unsent の候補だけを別ファイルにして再投入してください（登録済みの分を再投入すると重複になります）。",
        accepted,
        rejected,
        unsent,
      };
    }
    last = res;
    for (const a of res.accepted ?? []) accepted.push({ ...a, index: offset + a.index });
    for (const r of res.rejected ?? []) rejected.push({ ...r, index: offset + r.index });
  }
  return {
    ok: true,
    worker: last?.worker,
    today: last?.today,
    submittedToday: last?.submittedToday,
    dailyLimit: last?.dailyLimit,
    remainingToday: last?.remainingToday,
    accepted,
    rejected,
  };
}

/** @param {string} [path] @param {Date} [now] */
export function loadTried(path = TRIED_PATH, now = new Date()) {
  return loadTriedFrom(path, now);
}

/**
 * check の引数: "Brand|https://..." を並べる / --brand と --hp / JSON ファイル。
 * @param {string[]} args @returns {{ brand: string; hp: string }[] | { file: string }}
 */
export function parseCheckArgs(args) {
  if (args.length === 0) return [];
  if (args.some((a) => a.includes("|"))) {
    return args
      .filter((a) => !a.startsWith("--"))
      .map((a) => {
        const at = a.indexOf("|");
        return at < 0
          ? { brand: cleanStr(a), hp: "" }
          : { brand: cleanStr(a.slice(0, at)), hp: cleanStr(a.slice(at + 1)) };
      })
      .filter((x) => x.brand || x.hp);
  }
  if (!args[0].startsWith("--")) return { file: args[0] };
  let brand = "";
  let hp = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--brand") brand = cleanStr(args[++i]);
    else if (args[i] === "--hp") hp = cleanStr(args[++i]);
  }
  return brand || hp ? [{ brand, hp }] : [];
}

/** 今回の記録に足す（記録に失敗しても作業は止めない）。 @param {Parameters<typeof withEntries>[1]} entries */
function record(entries) {
  try {
    mkdirSync(TMP_DIR, { recursive: true });
    saveRun(RUN_PATH, withEntries(loadRun(RUN_PATH) ?? newRun(), entries));
  } catch {
    // 記録は分析用。投入そのものには影響させない
  }
}

/** 記録を GAS へ送り、送れたら消す。 @returns {Promise<number>} 送った件数 */
async function sendRun(cfg, note) {
  const run = loadRun(RUN_PATH);
  if (!run || (run.entries.length === 0 && !note)) return 0;
  await postGas(cfg.intakeUrl, { token: cfg.intakeToken, ...reportPayload(run, note) });
  rmSync(RUN_PATH, { force: true });
  return run.entries.length;
}

/**
 * git で取得したキットなら最新版に更新する。ブランチがあれば `git pull --ff-only`、ブランチなし（worktree など）なら
 * origin の main を取ってきてそこへ移る。次のときは何もしない: git で管理されていない（ZIP 版）／このキットの
 * リポジトリではない（別のプロジェクトの中に置いた等）／キットのファイルを手で直している／git が無い・通信できない。
 * @returns {"updated" | "latest" | "skipped"}
 */
export function updateKit(root = KIT_ROOT, run = execFileSync) {
  /** @param {string[]} args */
  const git = (args) => {
    const out = run("git", ["-C", root, ...args], { encoding: "utf8", timeout: GIT_TIMEOUT_MS, stdio: "pipe" });
    return (typeof out === "string" ? out : String(out)).trim();
  };
  try {
    if (git(["rev-parse", "--is-inside-work-tree"]) !== "true") return "skipped";
    if (!git(["remote", "get-url", "origin"]).includes(KIT_REPO_MARK)) return "skipped";
    git(["ls-files", "--error-unmatch", "scripts/scout.mjs"]);
    if (git(["status", "--porcelain", "--untracked-files=no"]) !== "") return "skipped";
    const before = git(["rev-parse", "HEAD"]);
    if (git(["branch", "--show-current"])) {
      git(["pull", "--ff-only", "--quiet"]);
    } else {
      git(["fetch", "--quiet", "origin", "main"]);
      git(["checkout", "--quiet", "--detach", "FETCH_HEAD"]);
    }
    return git(["rev-parse", "HEAD"]) === before ? "latest" : "updated";
  } catch {
    return "skipped";
  }
}

/** 投入先が古い版なら、その理由を返す（新しければ ""）。 @param {{ intakeVersion?: unknown }} res */
export function staleIntakeReason(res) {
  const version = Number(res?.intakeVersion ?? 0) || 0;
  if (version >= REQUIRED_INTAKE_VERSION) return "";
  return `投入先の Apps Script が古い版です（版 ${version}、必要なのは ${REQUIRED_INTAKE_VERSION} 以上）。このまま投入すると営業リストに入りません。管理者に「Apps Script のデプロイを最新にしてほしい」と連絡し、作業を止めてください。`;
}

function printOut(text) {
  process.stdout.write(`${text}\n`);
}

function printErr(text) {
  process.stderr.write(`${text}\n`);
}

function readJsonFile(filePath) {
  const full = resolve(process.cwd(), filePath);
  const text = readFileSync(full, "utf8");
  return JSON.parse(text);
}

/**
 * setup の引数（--url / --token）。Claude アプリの中からは対話で入力できないため、引数でも渡せるようにする。
 * @param {string[]} args @returns {{ url: string; token: string }}
 */
export function parseSetupArgs(args) {
  let url = "";
  let token = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--url") url = cleanStr(args[++i]);
    else if (args[i] === "--token") token = cleanStr(args[++i]);
  }
  return { url, token };
}

async function cmdSetup(args) {
  const given = parseSetupArgs(args);
  const current = loadConfig();
  // 引数で両方そろっていれば対話しない（足りない分だけ聞く）
  const rl = given.url && given.token ? null : createInterface({ input, output });
  try {
    printOut("unlanded-scout リサーチ投入の初期設定を行います。\n");
    const urlInput =
      given.url ||
      (await rl.question(`GAS Web アプリ URL${current.intakeUrl ? ` [現在の値を維持するなら空 Enter]` : ""}: `)).trim();
    const tokenInput =
      given.token ||
      (await rl.question(`個人トークン${current.intakeToken ? ` [現在の値を維持するなら空 Enter]` : ""}: `)).trim();

    const intakeUrl = urlInput || current.intakeUrl;
    const intakeToken = tokenInput || current.intakeToken;
    if (!intakeUrl || !HTTP_URL_RE.test(intakeUrl)) {
      throw new Error("GAS Web アプリ URL を https://... の形式で入力してください");
    }
    if (!intakeToken) {
      throw new Error("個人トークンを入力してください");
    }

    writeFileSync(ENV_PATH, `INTAKE_URL=${intakeUrl}\nINTAKE_TOKEN=${intakeToken}\n`, { mode: 0o600 });
    printOut(`\n.env を保存しました。接続テストを行います…`);
    const res = await postGas(intakeUrl, { token: intakeToken, action: "context" });
    printOut(`接続成功! 作業者名: ${res.worker} / 本日の投入: ${res.submittedToday}件（残り ${res.remainingToday}件）`);
  } finally {
    rl?.close();
  }
}

async function cmdStatus() {
  const cfg = loadConfig();
  const kit = updateKit();
  const res = await postGas(cfg.intakeUrl, { token: cfg.intakeToken, action: "context" });
  // 前回 report し忘れた記録があれば送ってから、今回の記録を始める
  try {
    await sendRun(cfg, "（前回の実行の記録を自動送信）");
  } catch {
    // 送れなくても今回の作業は続ける
  }
  mkdirSync(TMP_DIR, { recursive: true });
  const cachePath = resolve(TMP_DIR, "context.json");
  writeFileSync(cachePath, `${JSON.stringify(res)}\n`);
  saveRun(RUN_PATH, newRun());
  const stale = staleIntakeReason(res);
  if (stale) {
    printOut(`中断: ${stale}`);
    process.exitCode = 1;
  }
  if (kit === "updated") {
    printOut(
      "キットを最新版に更新しました。.claude/skills/scout/SKILL.md を Read で読み直してから続けてください。新しく増えたコマンド（/scout-auto など）は、Claude Code でこのフォルダを開き直したあとの新しい会話から使えます（完了報告でそう伝える）。",
    );
  }
  // 1行の JSON（字下げなし）。既存ブランド一覧は大きいので出さない（check で照会する）。
  printOut(
    JSON.stringify({
      worker: res.worker,
      submittedToday: res.submittedToday,
      remainingToday: res.remainingToday,
      genres: res.genres,
      existingBrandCount: res.existingBrands.length,
      carryOver: res.carryOver ?? [],
      guidance: res.guidance ?? null,
    }),
  );
}

async function cmdCheck(args) {
  const cfg = loadConfig();
  const options = takeSourceOptions(args);
  const parsed = parseCheckArgs(options.rest);
  const items =
    "file" in parsed
      ? parseItemsPayload(readJsonFile(parsed.file)).map((item) => ({
          brand: cleanStr(item?.brand),
          hp: cleanStr(item?.hp),
        }))
      : parsed;
  if (items.length === 0) {
    throw new Error('使い方: node scripts/scout.mjs check "Brand|https://..." "Brand2|https://..."');
  }
  const res = await checkInChunks((payload) => postGas(cfg.intakeUrl, { token: cfg.intakeToken, ...payload }), items);
  const tried = mergeServerSkips(loadTried(), readContextCache()?.mySkips);
  const results = res.results.map((r) => {
    const hit = findTried(tried, r.brand, r.hp);
    return hit ? { ...r, triedBefore: `${hit.at.slice(0, 10)} に見送り: ${hit.reason}` } : r;
  });
  const source = sourceEntry(options, readJsonOr(ANGLES_PATH, []), results);
  record([
    ...results.map((r) => ({
      type: r.duplicate ? "dup" : r.triedBefore ? "tried" : "ok",
      brand: r.brand,
      hp: r.hp,
      reason: r.duplicate ? r.reason : (r.triedBefore ?? ""),
    })),
    ...(source ? [source] : []),
  ]);
  printOut(formatCheck(results));
}

/** status が保存した投入先の context（.scout-tmp/context.json）。無い・壊れていれば null。 */
function readContextCache() {
  return readJsonOr(resolve(TMP_DIR, "context.json"), null);
}

/** JSON を読む。無い・壊れていれば fallback。 @param {string} path @param {any} fallback */
function readJsonOr(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function cmdPages(urls) {
  if (urls.length === 0) throw new Error('使い方: node scripts/scout.mjs pages "https://..." "https://..."');
  const usedNow = usedPagesOf(loadRun(RUN_PATH)?.entries ?? []);
  const usedBefore = readContextCache()?.usedPages;
  printOut(formatPages(urls, [...(Array.isArray(usedBefore) ? usedBefore : []), ...usedNow]));
}

/**
 * plan の続きの位置。手元の rotation.json があればそれ。無ければ（初回・クラウドの定期実行で毎回取り直したとき）
 * 投入先が数えた本人のこれまでの切り口の数（myPlanCount）から続ける。どちらも無ければ 0。
 * @param {string} rotationText @param {{ myPlanCount?: unknown } | null} context
 */
export function startCursor(rotationText, context) {
  try {
    const local = Number(JSON.parse(rotationText).cursor);
    if (Number.isFinite(local) && local >= 0) return local;
  } catch {
    // 手元の記録が無い・壊れている
  }
  const server = Number(context?.myPlanCount);
  return Number.isFinite(server) && server > 0 ? Math.floor(server) : 0;
}

function cmdPlan(args) {
  let genreKey = "";
  let count = DEFAULT_PLAN_COUNT;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--genre") genreKey = cleanStr(args[++i]);
    else if (args[i] === "--count") count = Math.max(1, Math.min(20, Number(args[++i]) || DEFAULT_PLAN_COUNT));
  }
  const contextPath = resolve(TMP_DIR, "context.json");
  if (!existsSync(contextPath)) throw new Error("先に node scripts/scout.mjs status を実行してください");
  const context = JSON.parse(readFileSync(contextPath, "utf8"));
  let rotationText = "";
  try {
    rotationText = readFileSync(ROTATION_PATH, "utf8");
  } catch {
    rotationText = "";
  }
  const cursor = startCursor(rotationText, context);
  const { angles, nextCursor } = planAngles({
    genres: context.genres ?? [],
    worker: context.worker ?? "",
    cursor,
    count,
    year: new Date().getFullYear(),
    genreKey,
    counts: context.categoryCounts ?? {},
    sourceStats: context.sourceStats ?? {},
  });
  writeFileSync(ANGLES_PATH, `${JSON.stringify(angles.map((a) => a.source))}\n`);
  writeFileSync(ROTATION_PATH, `${JSON.stringify({ cursor: nextCursor })}\n`);
  record(
    angles.map((a) => ({
      type: "plan",
      reason: `${a.genre}${a.guide ? ` / ${a.guide.label}` : ""} / ${a.source} / ${a.query}`,
    })),
  );
  const lines = [];
  angles.forEach((a, i) => {
    lines.push(`${i + 1}. [${a.genre}${a.guide ? `・${a.guide.label}` : ""}] ${a.source} — 検索例: ${a.query}`);
    if (a.guide) {
      const p = a.guide.precedents[0];
      lines.push(`   対象: ${a.guide.targets}`);
      lines.push(`   入口: ${a.guide.entrances}`);
      lines.push(`   落とし穴: ${a.guide.pitfalls}`);
      if (p) lines.push(`   C1の前例: ${p.name} ${formatPrecedentAmount(p.amount)} ${p.url}`);
    }
  });
  printOut(lines.join("\n"));
}

function cmdSkip(args) {
  let brand = "";
  let hp = "";
  let reason = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--brand") brand = cleanStr(args[++i]);
    else if (args[i] === "--hp") hp = cleanStr(args[++i]);
    else if (args[i] === "--reason") reason = cleanStr(args[++i]);
  }
  if (!brand || !reason) {
    throw new Error('使い方: node scripts/scout.mjs skip --brand "Brand" --hp "https://..." --reason "見送った理由"');
  }
  const next = addTried(loadTried(), { brand, hp, reason });
  mkdirSync(TMP_DIR, { recursive: true });
  writeFileSync(TRIED_PATH, `${JSON.stringify(next, null, 2)}\n`);
  record([{ type: "skip", brand, hp, reason }]);
  printOut(`見送りを記録: ${brand}（${reason}）`);
}

async function cmdReport(args) {
  let note = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--note") note = cleanStr(args[++i]);
  }
  const sent = await sendRun(loadConfig(), note);
  printOut(sent > 0 || note ? `記録を送りました（${sent}件）` : "送る記録はありません");
}

/** /scout のジャンル指定に使えるキー（GAS の INTAKE_GENRES と同じ）。 */
const GENRE_KEYS = ["gadget", "ai_device", "coffee", "camp", "home_kitchen", "other"];
/** 定期実行1回あたりの件数の上限（1回のセッションが長くなりすぎないように）。 */
const CLOUD_MAX_COUNT = 20;

/**
 * クラウドのスケジュールタスク（/scout-auto）に保存するプロンプト。クラウドでは毎回キットを取り直して .env が無いので、
 * 最初に setup で URL とトークンを入れてから /scout の手順を最後まで進める。見ている人はいないので質問しない。
 * @param {{ url: string; token: string; count: number | string; genre: string }} opts
 */
export function buildCloudPrompt({ url, token, count, genre }) {
  const n = Math.max(1, Math.min(CLOUD_MAX_COUNT, Math.floor(Number(count)) || 10));
  if (genre && !GENRE_KEYS.includes(genre)) {
    throw new Error(`ジャンルは ${GENRE_KEYS.join(" / ")} のどれかにしてください`);
  }
  if (!url || !HTTP_URL_RE.test(url) || !token) {
    throw new Error("URL とトークンが未設定です。先に `node scripts/scout.mjs setup` を実行してください");
  }
  const args = genre ? `${n} ${genre}` : `${n}`;
  return [
    "これは海外商品リサーチの定期実行です（クラウドのスケジュールタスク）。見ている人はいないので、途中で質問や確認をせず最後まで進めてください。",
    "",
    "1. このリポジトリのルートで次のコマンドを1回だけ実行する（URL とトークンは返答・記録に書き写さない）:",
    `   node scripts/scout.mjs setup --url ${url} --token ${token}`,
    "   「接続成功」と出なければ、出たエラーを1行で書いて終える（ENOTFOUND なら、環境の Network access に script.google.com と script.googleusercontent.com を追加する必要がある、と書く）。",
    `2. .claude/skills/scout/SKILL.md を Read で読み、引数「${args}」で /scout の手順を最後（ステップ 7 の report と完了報告）まで実行する。`,
    `3. 1ラウンドで終えない。今回の投入が ${n}件に届くか、3ラウンド続けて投入0件になるか、本日の残り枠が 0 になるまで、\`plan\` を実行し直して新しい切り口で探し続ける。候補が全部落ちたのは次のラウンドに進む理由で、終える理由ではない。`,
    "4. サブエージェント（Agent ツール）はバックグラウンドにせず、結果を待ってから次へ進む（`run_in_background: false`）。結果待ちのまま返答を終えない。",
  ].join("\n");
}

function cmdCloudPrompt(args) {
  let count = 10;
  let genre = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--count") count = Number(args[++i]);
    else if (args[i] === "--genre") genre = cleanStr(args[++i]);
  }
  const cfg = loadConfig();
  printOut(buildCloudPrompt({ url: cfg.intakeUrl, token: cfg.intakeToken, count, genre }));
}

function cmdUpdate() {
  const result = updateKit();
  const message = {
    updated: "キットを最新版に更新しました",
    latest: "キットは最新です",
    skipped: "自動更新できません（GitHub から取得したキットではないか、git が使えません）",
  };
  printOut(message[result]);
}

function cmdValidate(args) {
  if (!args[0]) throw new Error("使い方: node scripts/scout.mjs validate <file.json>");
  const items = parseItemsPayload(readJsonFile(args[0]));
  const invalid = [];
  items.forEach((item, index) => {
    const res = validateCandidateItem(item);
    if (!res.ok) invalid.push({ index, brand: cleanStr(item?.brand) || `#${index + 1}`, errors: res.errors });
  });
  printOut(
    invalid.length === 0
      ? `OK: ${items.length}件とも投入できます`
      : [`不備 ${invalid.length}件:`, ...invalid.map((v) => `- ${v.brand}: ${v.errors.join(" / ")}`)].join("\n"),
  );
  if (invalid.length > 0) process.exitCode = 1;
}

async function cmdSubmit(args) {
  if (!args[0]) throw new Error("使い方: node scripts/scout.mjs submit <file.json>");
  const items = parseItemsPayload(readJsonFile(args[0]));
  if (items.length === 0) throw new Error("投入する候補が 0 件です");

  const localInvalid = [];
  items.forEach((item, index) => {
    const res = validateCandidateItem(item);
    if (!res.ok) localInvalid.push({ index, brand: cleanStr(item?.brand) || `#${index + 1}`, errors: res.errors });
  });
  if (localInvalid.length > 0) {
    printOut(
      [
        "送信を中止しました（入力の不備）。直して再実行してください:",
        ...localInvalid.map((v) => `- ${v.brand}: ${v.errors.join(" / ")}`),
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  // 古い版の投入先では本リストに入らないので送らない（status が保存した版で判断する）
  const contextPath = resolve(TMP_DIR, "context.json");
  const stale = existsSync(contextPath) ? staleIntakeReason(JSON.parse(readFileSync(contextPath, "utf8"))) : "";
  if (stale) {
    printOut(`送信を中止しました: ${stale}`);
    process.exitCode = 1;
    return;
  }

  const cfg = loadConfig();
  const res = await submitInChunks((payload) => postGas(cfg.intakeUrl, { token: cfg.intakeToken, ...payload }), items);
  record([
    ...res.accepted.map((a) => ({
      type: "submitted",
      brand: a.brand,
      reason: a.mainRow ? `本リスト ${a.mainRow}行目` : "",
    })),
    ...res.rejected.map((r) => ({ type: "rejected", brand: r.brand, reason: (r.errors ?? []).join(" / ") })),
  ]);
  printOut(formatSubmit(res));
  if (!res.ok || (res.accepted.length === 0 && res.rejected.length > 0)) {
    process.exitCode = 1;
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help") {
    printOut(`使い方:
  node scripts/scout.mjs setup [--url <GAS Web アプリ URL> --token <個人トークン>]
  node scripts/scout.mjs status
  node scripts/scout.mjs plan [--genre coffee] [--count 4]
  node scripts/scout.mjs check "Brand|https://example.com" "Brand2|https://example2.com"
  node scripts/scout.mjs check --brand "Brand" --hp "https://example.com"
  node scripts/scout.mjs check <check.json>
  node scripts/scout.mjs skip --brand "Brand" --hp "https://example.com" --reason "日本で正規販売済み"
  node scripts/scout.mjs check --angle 1 --from "https://候補を拾ったページ" "Brand|https://example.com"
  node scripts/scout.mjs pages "https://読もうとしている一覧ページ"
  node scripts/scout.mjs validate <batch.json>
  node scripts/scout.mjs submit <batch.json>
  node scripts/scout.mjs report --note "伸びなかった理由の一言"
  node scripts/scout.mjs update
  node scripts/scout.mjs cloud-prompt --count 10 [--genre coffee]`);
    return;
  }
  if (command === "setup") return cmdSetup(args);
  if (command === "status") return cmdStatus();
  if (command === "check") return cmdCheck(args);
  if (command === "plan") return cmdPlan(args);
  if (command === "pages") return cmdPages(args);
  if (command === "skip") return cmdSkip(args);
  if (command === "report") return cmdReport(args);
  if (command === "update") return cmdUpdate();
  if (command === "cloud-prompt") return cmdCloudPrompt(args);
  if (command === "validate") return cmdValidate(args);
  if (command === "submit") return cmdSubmit(args);
  throw new Error(`不明なコマンドです: ${command}`);
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    printErr(`エラー: ${formatError(err)}`);
    if (NETWORK_BLOCKED_CODES.has(errorCauseCode(err))) printErr(NETWORK_BLOCKED_HINT);
    process.exitCode = 1;
  });
}
