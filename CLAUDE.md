# 商品リサーチ作業ワークスペース

このフォルダは、日本未上陸の海外プロダクトをリサーチしてスプレッドシートへ投入するための作業用キットです。

- 作業時は `/scout` スキル（`.claude/skills/scout/SKILL.md`）に従い、合格条件 C1〜C9 で判定してください。
- 人が見つけた商品リンクの合否は `/judge` スキル（`.claude/skills/judge/SKILL.md`。調べるだけで投入しない）で判定できます。
- PC を閉じたまま決めた時間に `/scout` を自動で回す設定は `/scout-auto` スキル（`.claude/skills/scout-auto/SKILL.md`）で作ります。
- `.env` ファイルの中身は絶対に読み取ったり表示したりしないでください。
- Kickstarter / Indiegogo / Wadiz / zeczec / Amazon は規約上クロール禁止（`search_only`）です。`WebFetch` や `web-fetch` エージェントで直接取得せず、`WebSearch` の結果のみで確認してください。
- 公式サイトなどのページ本文は `WebFetch` で読みます。`WebFetch` ツールが無い環境では `web-fetch` エージェントを使ってください（許可済み）。
- メールアドレスは公式サイト等で実在確認できた公開アドレスのみを使い、推測で生成しないでください（掲載元URL `email_src` が必須です）。
