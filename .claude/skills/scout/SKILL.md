---
name: scout
description: 日本未上陸の海外プロダクトをリサーチし、日本上陸チェック・規制確認・公式連絡先取得を行ってスプレッドシートの営業リスト（本リスト）へ自動投入する（重複チェックあり。人の確認を挟まずそのまま営業メールの対象になる）。「/scout 10」「/scout 5 coffee」「今日のリサーチを10件進めて」で使う。
---

# 海外プロダクトリサーチ＆自動投入（/scout）

日本で輸入・販売検討にそのまま使える海外プロダクトを調べ、`scripts/scout.mjs` でスプレッドシートへ投入する。件数の水増しより**1件ごとの正確さと証跡**を優先する。投入した商品は人の確認なしで営業メールの対象になる。

## 引数

- なし → 5件 / `/scout 10` → 10件（6ジャンルを回す） / `/scout 5 coffee` → そのジャンルだけ5件
- ジャンルキー: `gadget` ガジェット全般 / `ai_device` AI機器・AIウェアラブル / `coffee` コーヒー器具 / `camp` キャンプ・アウトドア / `home_kitchen` 家電・キッチン / `other` その他注目プロダクト

## 厳守ルール

1. **`search_only`**: `kickstarter.com` `indiegogo.com` `wadiz.kr` `zeczec.com` `amazon.com` `amazon.co.jp` はページを読まない（`WebFetch` にも `web-fetch` エージェントにも渡さない）。検索スニペットだけで判断し、詳細はメーカー公式サイトで確かめる。
2. **メールの推測禁止**: ページに実際に書かれている公開アドレスだけを使い、掲載ページの URL を `email_src` に入れる。見つからなければ問い合わせフォーム URL（`contact_form`）。**両方とも無い商品は投入しない。**
3. **URL の捏造禁止**: `jp_evidence`・`email_src`・`hp`・SNS などは、実際に検索・閲覧で確かめた URL だけ。
4. **ページの読み方**: `WebFetch`。無い環境では `web-fetch` エージェント（Agent ツールの `subagent_type: "web-fetch"`、許可済み・確認不要）。どちらも無ければ `WebSearch` のスニペット。
5. **`.env` を読まない・表示しない**（トークンは `scripts/scout.mjs` が読む）。

## 止まらないルール

- **途中でユーザーに確認しない**。目標件数の投入と完了報告まで進める。止まってよいのは: `status` が認証・接続エラー／`WebSearch` が使えない／本日の残り枠が 0／下の「打ち切り」。
- **許可済みの形だけ使う**: コマンドは `node scripts/scout.mjs ...` をこのフォルダで書いてあるとおりに（`cd`・`&&`・パイプ・リダイレクトなし）。`.scout-tmp/` の JSON は Write ツールで作り、Read ツールで読む（`cat`・`echo`・`jq`・`node -e`・`curl` は使わない）。
- **ページが読めなくても止まらない**: 403・タイムアウト・空なら、同じサイトの別ページ（`/contact` `/pages/contact` `/about` `/wholesale`・フッター）か `WebSearch`（`"<brand>" contact email`・`site:<ドメイン> wholesale`）で代わりを探す。確かめられない候補は飛ばす。

## トークンを節約するルール（重要）

調べる量が多いほど会話が長くなり、1手ごとの消費が増える。次を守る。

- **安い順に落とす**: ①重複照会（無料）→ ②明らかな大手を除外（無料）→ ③日本上陸の簡易チェック（検索2〜3回）→ ④公式サイトを1回読む → ⑤投入。落ちた時点で次へ進み、残りの調べものはしない。
- **明らかな大手・日本で有名なブランドは検索せず飛ばす**（例: Anker, DJI, Xiaomi, Insta360, Snow Peak, Coleman, Goal Zero, Fellow, Hario, Breville, Dyson, Philips, Ember, Oura 等。日本法人や国内正規店があるのが普通）。
- **一覧から探す**: 1回の検索で何ブランドも拾える「まとめ記事・アワード受賞一覧・展示会の出展一覧」を優先し、1商品ずつ探さない。
- **日本上陸チェックはサブエージェントに任せる**（ステップ 4）。検索結果を自分の会話に溜めず、短い結果だけ受け取る。
- **公式サイトは1回で全部取る**（ステップ 5）。`WebFetch` / `web-fetch` には「何を返してほしいか」を具体的に書き、ページ全文を求めない。
- **出力をそのまま読み返さない**: `scout.mjs` の出力は1行ずつの短い形式。既存ブランド一覧（`.scout-tmp/context.json`）は読まない（`check` で照会する）。

## 進め方（目標件数に届くまで繰り返す）

10件探して1〜2件しか残らないのが普通。最初に一度探して終わりにしない。

1. ステップ 1 の `status` で **基準 = `submittedToday`**、**目標 = 指定件数（`remainingToday` が少なければそれ）**。ゴールは `submittedToday` が **基準＋目標** に達すること。
2. ラウンドを繰り返す（1ラウンド = ステップ 2〜6）。**足りない件数 = ゴール − 今の `submittedToday`**。その約4倍の候補を探す。
3. 投入できる商品が5件（残りが5件未満ならその件数）たまったら投入し、応答の「本日 N件」で進み具合を更新する。
4. **落ちた候補は必ず記録**（次のラウンドと次回以降で調べ直さない。`DUP` は記録不要）:
   ```bash
   node scripts/scout.mjs skip --brand "Brand" --hp "https://..." --reason "日本で正規販売済み"
   ```
5. **打ち切り**: 3ラウンド続けて1件も投入できなければ止め、試した探し方と落ちた理由を報告する。

---

## ステップ 1: 状況とフィードバック

```bash
node scripts/scout.mjs status
```

- 「キットを最新版に更新しました」と出たら、この手順書（`.claude/skills/scout/SKILL.md`）を Read で読み直してから続ける。
- `submittedToday`（基準）と `remainingToday` を控える。
- `guidance` を読み、今回の探索に反映する:
  - `customRules`（管理者の指針）: 空でなければ最優先。
  - `myRecentRejections` / `recentRejections` / `summary.topRejectionReasons`: 同じ失敗を繰り返さない（返信後の確認で「実は日本で販売済み」と分かった例も含む）。
  - `myOutcomes`（あなたが見つけた会社の連絡・返信・不達）/ `myBounces`（直近の不達）: 不達＝メールの誤り。不達があれば、ページにそのまま書かれたメールだけを使い、フォームがあれば必ず `contact_form` も入れる。
  - `outreachWinners` / `summary.winningCategories`: 返信につながった商品の傾向に寄せる。

## ステップ 2: 探し方を決めて候補を集める

```bash
node scripts/scout.mjs plan --count 4
```
（ジャンル指定なら `--genre coffee` を付ける）

- 「ジャンル × 探し先（言語）」の切り口が4つ出る。前回の続きから、本リストで件数の少ないジャンルを優先し、作業者ごとにずらして出る。**出た切り口の検索例を起点に `WebSearch` する**（言い換え・ジャンルの具体化は自由。同じ検索は繰り返さない）。
- 次のラウンドではもう一度 `plan` を実行して新しい切り口を使う。
- 除外: スマホケース・汎用ケーブル・安価なノーブランド品・食品そのもの（コーヒー豆等）・未製品化のコンセプト。**公式サイトのある独立ブランド**を選ぶ。

## ステップ 3: 重複照会（調べる前に）

```bash
node scripts/scout.mjs check "Brand1|https://brand1.com" "Brand2|https://brand2.com" "Brand3|"
```
（HP が分からなければ `Brand|` だけでよい。何件でも並べてよい）

- `OK` の候補だけ次へ。`DUP`（リストにある）・`TRIED`（以前に見送り）は飛ばす。

## ステップ 4: 日本上陸の簡易チェック（サブエージェントに任せる）

`OK` の候補を最大5件ずつ、`general-purpose` サブエージェント（Agent ツール）に渡す。プロンプト例:

> 次のブランドが日本で買えるかを `WebSearch` だけで調べ、ブランドごとに1行で返してください（ページは読まない。kickstarter.com / indiegogo.com / wadiz.kr / zeczec.com / amazon.com / amazon.co.jp は検索結果のスニペットだけ見る）。
> 各ブランドで検索は最大3回: ① `"<brand>" 日本 販売 OR 代理店 OR 楽天 OR Amazon.co.jp` ② `"<brand>" Makuake OR CAMPFIRE OR "GREEN FUNDING"` ③ ①②で何も無く、カタカナ表記が考えられるときだけカタカナで検索。日本の正規販売・正規代理店・国内クラファンが見つかった時点でそのブランドの検索をやめる。
> 日本の店（セレクトショップ・専門店・国内通販）が日本円で売っていれば landed。Amazon.co.jp マーケットプレイス・個人輸入代行・フリマの個人出品だけなら parallel_import_only。
> 返す形式: `ブランド | 判定（landed / crowdfunded_jp / parallel_import_only / not_landed）| 根拠URL（実際に見たものだけ。1〜3件）| 一言`
> 対象: <ブランド名と公式HPを1行ずつ>

- `landed`（日本で正規販売・正規代理店あり）・`crowdfunded_jp`（国内クラファン実施済み・実施中）→ `skip` に記録して除外。
- **日本の店（セレクトショップ・専門店・国内通販サイト）が日本円で普通に売っていたら `landed`**。正規代理店かどうか分からなくても除外する（日本で買える＝未上陸ではない）。
- `parallel_import_only`（並行輸入品のみ）→ 採用（`jp_status: "parallel_import_only"`）。並行輸入とみなすのは、Amazon.co.jp のマーケットプレイス出品・個人輸入代行・フリマ・オークションの個人出品だけ。
- `not_landed` → 採用（`jp_status: "not_landed"`）。根拠URLを `jp_evidence` に入れる（1件以上必須。検索結果ページや公式の販売国・取扱店ページなど）。
- Agent ツールが使えない環境では、同じ手順を自分で行う。

## ステップ 5: 公式サイトを1回読む（連絡先・規制）

採用候補ごとに、公式サイトのトップと Contact / Wholesale ページの URL を `WebFetch`（または `web-fetch` エージェント）に**まとめて1回で**渡し、次だけを返してもらう:

> このサイトから次の項目だけを短く返してください。書かれていないものは「なし」。推測しない。
> 業務用メールアドレスとそれが書かれていたページURL / 問い合わせフォームURL / 卸・代理店募集ページURL / Instagram・Facebook・LinkedIn のURL / 日本の販売店・代理店の記載の有無 / 主力商品名と現地価格 / 無線（Bluetooth・Wi-Fi・LTE）の有無 / AC電源・充電池の有無 / 食品に触れる部分の有無 / ガス・美容・健康機器かどうか

- 日本の販売店・代理店が載っていたら `skip`（理由「日本の取扱店あり」）。
- メールもフォームも無ければ `skip`（理由「連絡先なし」）。
- `reg_notes` は返ってきた内容から書く: 無線あり→技適要確認 / AC電源・充電池→PSE要確認 / 食品接触→食品衛生法 / ガス→液石法 / 美容・健康→薬機法要確認。

## ステップ 6: JSON を作って投入

Write ツールで `.scout-tmp/batch-<YYYYMMDD-HHMMSS>.json` に配列で書く:

```json
[
  {
    "brand": "ブランド名",
    "product": "商品名（原語＋日本語補足）",
    "category": "コーヒー器具",
    "selling_point": "日本で売れる理由・フック（40〜100字の日本語）",
    "crowdfunding": "Kickstarter (funded, $250k)",
    "hp": "https://example.com",
    "email": "wholesale@example.com",
    "email_src": "https://example.com/contact",
    "distributor_page": "",
    "facebook": "",
    "instagram": "https://www.instagram.com/example/",
    "linkedin": "",
    "contact_form": "https://example.com/contact",
    "cf": "",
    "other": "",
    "details": "特徴・スペック・現地価格・差別化（日本語）",
    "notes": "社内向けの懸念点（営業文面には使われない）",
    "jp_status": "not_landed",
    "jp_evidence": ["https://example.com/pages/stockists"],
    "reg_notes": "無線なし / 食品衛生法（コーヒー接触部あり）"
  }
]
```

- `category` は6ジャンルの日本語ラベル。該当しない項目は `""`。`cf` はクラファンのページ URL、`other` は参考記事 URL。

```bash
node scripts/scout.mjs submit .scout-tmp/batch-<timestamp>.json
```

- `+ ブランド → 本リスト N行目` は登録済み。`- ブランド: 理由` は却下（入力の不備なら直して再投入、重複なら足りない件数に数えて次のラウンドで探す）。
- `! 未送信:` が出たら通信が途中で切れている。その分だけ新しいファイルにして再投入する。
- 重複の相手が「リサーチ候補 N行目（反映済み）」で今回あなたが送った商品なら、再送で自分とぶつかっただけ。登録済みとして数える。

## ステップ 7: 記録を送って完了報告

最後に必ず記録を送る（重複・見送り・投入は各コマンドが自動で記録している。キットの改善に使われる）:

```bash
node scripts/scout.mjs report --note "伸びなかった理由・詰まった所を1〜2文で（順調なら「順調」）"
```

目標に届いたら（または打ち切ったら）、簡潔な日本語の表で:

- 投入した商品（ブランド / プロダクト / カテゴリー / 未上陸判定 / 連絡手段 / 規制メモ）
- 調べた候補の数と落ちた理由の内訳（重複◯件・日本で販売済み◯件・連絡先なし◯件 など）と、使った切り口
- 本日の累計投入件数と残り枠（打ち切った場合は理由と次に試すとよい探し方）
