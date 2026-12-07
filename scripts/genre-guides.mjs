/**
 * ジャンル別のリサーチ指針と C1 の前例（コンサル提供「海外メーカーリサーチ一式」を /scout 用に整理）。
 *
 * 出典: 01_毎日の自動リサーチ.txt の「探すジャンル」と、03_前例リスト.csv
 * （Makuake・GREEN FUNDING で 2024年11月〜2026年11月に 1,000万円を超えた 470 件）を要約したもの。
 * 各サブジャンルの precedents は、C1「同じ悩みで 1,000万円超の案件」の証跡としてそのまま使える上位 3 件。
 * plan.mjs がジャンルごとにこの指針を割り当てて /scout に表示する。データを増やすときはこのファイルだけ直せばよい。
 *
 * genreKey は GAS の INTAKE_GENRES / config/genres.yaml の 6 キー（提出時のカテゴリーを壊さないため）。
 * makuake / greenfunding は年代別の件数（1,000万円超）。total は両者の合計。
 */

/** @typedef {{ name: string; url: string; amount: number }} Precedent */
/** @typedef {{ key: string; label: string; genreKey: string; counts: { makuake: number; greenfunding: number; total: number }; targets: string; entrances: string; pitfalls: string; precedents: Precedent[] }} SubGenre */

/** @type {SubGenre[]} */
export const SUB_GENRES = [
  {
    key: "home_appliance",
    label: "生活家電",
    genreKey: "home_kitchen",
    counts: { makuake: 81, greenfunding: 15, total: 96 },
    targets:
      "プロジェクター・大画面、掃除・洗浄、空調・加湿・空気清浄、衣類ケア、ゴミ箱など家の中の家電（キッチン以外）",
    entrances:
      "IFA・CESの家電部門、TechRadar・Tom's Guideの家電レビュー、米国・ドイツのAmazon家電の新着、YouTubeの家電レビュー",
    pitfalls:
      "プロジェクター・ロボット掃除機は中国大手（XGIMI・Dreame等）が日本進出済み（C3）。コンセント式はPSE。大型は送料が重い",
    precedents: [
      { name: "XGIMI Elfin Flip 4K", url: "https://www.makuake.com/project/elfinflip/", amount: 934702000 },
      {
        name: "AWOL Vision Aetherion",
        url: "https://www.makuake.com/project/awol-vision-aetherion/",
        amount: 548750320,
      },
      {
        name: "ミラブル 完全ワイヤレス高圧洗浄機",
        url: "https://www.makuake.com/project/t-professional10/",
        amount: 452254610,
      },
    ],
  },
  {
    key: "cooking_coffee",
    label: "調理家電・コーヒー",
    genreKey: "coffee",
    counts: { makuake: 33, greenfunding: 14, total: 47 },
    targets: "炊飯・調理家電、食洗機、コーヒー・エスプレッソ・焙煎、製氷・飲料、キッチンの電動道具",
    entrances:
      "IFA・CESのキッチン部門、Yanko Designのキッチン特集、海外のコーヒー系YouTuber、Red Dot・iFのキッチン部門",
    pitfalls: "日本のクラファンにすでに出ているブランドが多い（C3）。コンセント式はPSE。食品に触れる部品は食品衛生法も",
    precedents: [
      {
        name: "デロンギ リヴェリア 全自動コーヒーマシン",
        url: "https://greenfunding.jp/lab/projects/8626",
        amount: 175825158,
      },
      { name: "SOUYI 全自動コーヒー", url: "https://www.makuake.com/project/souyi-japan_sy-153-4/", amount: 167386936 },
      { name: "LISSOME J1 AIスマート食洗機", url: "https://www.makuake.com/project/lissome/", amount: 133451990 },
    ],
  },
  {
    key: "ai_device",
    label: "AI・スマートデバイス",
    genreKey: "ai_device",
    counts: { makuake: 33, greenfunding: 13, total: 46 },
    targets: "AIグラス・スマートグラス、AIレコーダー・AIノート、AI翻訳機、スマートリング、AIロボット・AIペット",
    entrances:
      "CES Innovation Awards（最新年）、YouTubeの「AI gadget」等 直近3か月の人気動画、The Verge・Engadgetのレビュー",
    pitfalls: "発表だけ・予約だけで未出荷が多い（C6・C8）。中国OEM品も多い（C5）。中国大手は日本進出済み（C3）",
    precedents: [
      { name: "wena X スマートウォッチ", url: "https://greenfunding.jp/lab/projects/9288", amount: 656842323 },
      { name: "Rokid スマートAIグラス", url: "https://www.makuake.com/project/rokid_aiglasses/", amount: 636736060 },
      { name: "iFLYTEK AINOTE 2", url: "https://www.makuake.com/project/iflytek_ainote2/", amount: 468752360 },
    ],
  },
  {
    key: "audio",
    label: "オーディオ・音楽",
    genreKey: "gadget",
    counts: { makuake: 21, greenfunding: 28, total: 49 },
    targets: "新しい形のイヤホン・ヘッドホン・スピーカー、集音・聞こえのサポート、楽器・音楽制作の道具",
    entrances: "Head-Fi・What Hi-Fi?のレビュー、CESのオーディオ部門、Superbooth・NAMMの出展者、YouTubeの機材レビュー",
    pitfalls:
      "普通のイヤホン・スピーカーの汎用品は落とす（C9）。大手は自社で日本進出（C3）。楽器は国内楽器店に既存が多い",
    precedents: [
      { name: "Shokz OpenDots ONE", url: "https://greenfunding.jp/focal/projects/8753", amount: 317238701 },
      { name: "cocoe Ear（NTTソノリティ）", url: "https://greenfunding.jp/lab/projects/9165", amount: 251062877 },
      { name: "final ZE3000 for ASMR", url: "https://greenfunding.jp/final/projects/9004", amount: 189817772 },
    ],
  },
  {
    key: "pc_work",
    label: "PC周辺・仕事道具",
    genreKey: "gadget",
    counts: { makuake: 32, greenfunding: 9, total: 41 },
    targets: "ワークチェア・デスク、ストレージ・NAS、キーボード・入力機器、モニター、スキャナーなど仕事の道具",
    entrances: "Yanko Design・The Vergeのデスク特集、YouTubeのデスクセットアップ動画、Red Dot・iFのワークプレイス部門",
    pitfalls: "USBハブ・充電器のような汎用品は落とす（C9）。中国品はC5を早めに。ACアダプター付きはPSE",
    precedents: [
      { name: "UGREEN NASyncシリーズ", url: "https://greenfunding.jp/focal/projects/8650", amount: 1022625414 },
      {
        name: "LiberNovo Omni 電動ワークチェア",
        url: "https://www.makuake.com/project/libernovo_omni/",
        amount: 467054520,
      },
      { name: "COFO Chair Pro 2", url: "https://www.makuake.com/project/cofo_chairpro2/", amount: 208802697 },
    ],
  },
  {
    key: "phone_camera",
    label: "スマホ・カメラ周辺",
    genreKey: "gadget",
    counts: { makuake: 31, greenfunding: 5, total: 36 },
    targets: "カメラ・アクションカメラ、スマホ用プリンター、撮影ギア、スマホの周辺機器",
    entrances: "PetaPixel・DPReviewの新製品記事、YouTubeのカメラ・スマホ周辺レビュー、CP+・Photokinaの出展者",
    pitfalls: "アクションカメラ・ジンバルは中国大手が強い（C3・C9）。無線付きは技適",
    precedents: [
      {
        name: "Music Cam（骨伝導イヤホン一体カメラ）",
        url: "https://greenfunding.jp/lab/projects/9092",
        amount: 122647090,
      },
      {
        name: "Liene フォトステッカープリンター",
        url: "https://www.makuake.com/project/liene-pixcut-s1/",
        amount: 84575700,
      },
      { name: "8Kアクションカメラ", url: "https://www.makuake.com/project/nwojp30/", amount: 62937060 },
    ],
  },
  {
    key: "mobility",
    label: "移動（電動モビリティ・車・バイク）",
    genreKey: "gadget",
    counts: { makuake: 30, greenfunding: 3, total: 33 },
    targets: "電動アシスト自転車・電動モビリティ、車・バイクの便利機器（ナビ・ドラレコ・洗車など）",
    entrances: "Electrek・Eurobikeのアワード、YouTubeのバイク・車用品レビュー",
    pitfalls: "道路交通法の基準（特定小型原付など）に合わないと公道不可。大容量電池の輸送。中国品はC5",
    precedents: [
      { name: "COSWHEEL MIRAI G", url: "https://www.makuake.com/project/mirai-g/", amount: 126280800 },
      {
        name: "VACTORS フルカーボン電動アシスト自転車",
        url: "https://www.makuake.com/project/vactors-bicycle/",
        amount: 113911400,
      },
      { name: "AIO-6 バイクナビ", url: "https://www.makuake.com/project/aio_6/", amount: 73124146 },
    ],
  },
  {
    key: "outdoor",
    label: "アウトドア・旅",
    genreKey: "camp",
    counts: { makuake: 16, greenfunding: 9, total: 25 },
    targets: "キャンプ・登山の道具で新しい仕組みのもの、安全・ナビ、旅行・移動のテック",
    entrances: "GearJunkie・OutdoorGearLabのレビュー、ISPO・Outdoor Retailerのアワード、YouTubeのギアレビュー",
    pitfalls:
      "ポータブル電源・クーラーボックスは日本に似た商品が多い（需要の証拠）。ブランド自体が日本にないかC3を念入りに。リチウム電池の輸送",
    precedents: [
      {
        name: "solarich ポータブル電源",
        url: "https://greenfunding.jp/piucrowdfunding/projects/8918",
        amount: 52926269,
      },
      {
        name: "FrozenPack Wild ポータブル冷蔵庫",
        url: "https://www.makuake.com/project/frozenpackwild/",
        amount: 45622040,
      },
      { name: "HANG PACK mini 圧縮収納", url: "https://greenfunding.jp/lab/projects/9373", amount: 34544630 },
    ],
  },
  {
    key: "beauty_health",
    label: "美容・健康家電",
    genreKey: "home_kitchen",
    counts: { makuake: 15, greenfunding: 4, total: 19 },
    targets: "美顔器・ヘアケア・EMS・オーラルケア、体の状態を測る機器（医療機器でないもの）",
    entrances: "韓国・欧米の美容家電ランキング、Cosmoprof・CESの美容部門、Instagramの美容ガジェット紹介",
    pitfalls:
      "効果のうたい方に薬機法。EMS・集音器などは医療機器との線引きを確認。国内大手（ヤーマン・パナソニック等）が強い",
    precedents: [
      {
        name: "MIRAI SPEAKER Ear イヤーカフ型集音器",
        url: "https://greenfunding.jp/lab/projects/9307",
        amount: 503650477,
      },
      { name: "ヤーマン オーラリフト", url: "https://www.makuake.com/project/yaman-orallift/", amount: 49269000 },
      { name: "EMSウェア Sweetmyo", url: "https://www.makuake.com/project/sweetmyo_japan/", amount: 48429420 },
    ],
  },
  {
    key: "maker_hobby",
    label: "ものづくり・ホビー",
    genreKey: "gadget",
    counts: { makuake: 14, greenfunding: 12, total: 26 },
    targets: "3Dプリンター・レーザー加工機・卓上CNC、電動DIY工具、ホビーの電子機器",
    entrances: "Tom's Hardware・All3DPのレビュー、YouTubeのメイカー系チャンネル、Formnextの出展者",
    pitfalls: "中国大手（xTool・Anycubic等）は日本で販売済み（C3）。高額で10万円を超えやすい（C2）",
    precedents: [
      { name: "xTool O1 Omni Printer", url: "https://greenfunding.jp/makeblockjapan/projects/9462", amount: 418660350 },
      { name: "Makera Z1 卓上CNC", url: "https://greenfunding.jp/mospace/projects/9511", amount: 179047314 },
      { name: "xTool F2 Ultra UV", url: "https://greenfunding.jp/makeblockjapan/projects/9132", amount: 101574000 },
    ],
  },
  {
    key: "sleep",
    label: "睡眠",
    genreKey: "home_kitchen",
    counts: { makuake: 8, greenfunding: 8, total: 16 },
    targets: "寝つき・いびき・睡眠計測の機器（寝具そのものは除く）",
    entrances: "CESの睡眠部門、Sleep Foundationのレビュー、YouTubeの睡眠ガジェットレビュー",
    pitfalls: "効果のうたい方に薬機法。寝具・枕だけの商品はガジェットに当たらない",
    precedents: [
      {
        name: "final ZE500 NYUMIN 夜イヤホン",
        url: "https://www.makuake.com/project/final_ze500_nyumin/",
        amount: 77704810,
      },
      { name: "SnoreCircle Pro-Max", url: "https://greenfunding.jp/weatherlyjapan/projects/9186", amount: 48497763 },
      { name: "ALL IN ONE SLEEP DIVE", url: "https://greenfunding.jp/lab/projects/9148", amount: 33370500 },
    ],
  },
  {
    key: "sports_golf",
    label: "スポーツ・ゴルフ",
    genreKey: "other",
    counts: { makuake: 10, greenfunding: 4, total: 14 },
    targets: "ゴルフの練習・計測機器、テニスなどの練習マシン、スポーツや趣味の上達を数字で見せるセンサー",
    entrances:
      "DC Rainmaker・the5krunner・Golf Monthlyなどの専門レビュー、競技ごとの海外専門店の取扱ブランド一覧、PGA Show・ISPOの出展者",
    pitfalls: "競技人口が小さいと日本で売りにくい（気になる点に書く）。弾道計測器は高額で10万円を超えやすい（C2）",
    precedents: [
      { name: "Tenniix AIテニスマシン", url: "https://www.makuake.com/project/tenniix/", amount: 187117100 },
      {
        name: "MILESEEY GenePro G1 ゴルフ距離計",
        url: "https://greenfunding.jp/mospace/projects/8979",
        amount: 102385420,
      },
      { name: "Dnsys BOOSTSUIT", url: "https://www.makuake.com/project/dnsys-boostsuit/", amount: 90912000 },
    ],
  },
  {
    key: "pet",
    label: "ペット",
    genreKey: "home_kitchen",
    counts: { makuake: 4, greenfunding: 5, total: 9 },
    targets: "ペットの毛・トイレ・健康・見守りを新しいやり方で解決する機器",
    entrances: "Global Pet Expo・Interzooの出展者、海外ペット系メディアの新製品記事、CESのペット部門",
    pitfalls:
      "自動給餌器・GPS首輪・自動トイレは日本に似た商品が多い（需要の証拠）。ブランド自体が日本にないかC3を念入りに。日本は室内飼いが中心",
    precedents: [
      { name: "Dreame Furcatch FP10", url: "https://greenfunding.jp/afustore/projects/9286", amount: 40842866 },
      { name: "LG PuriCare AeroCatTower", url: "https://greenfunding.jp/lab/projects/8727", amount: 26227000 },
      { name: "猫専用 自動グルーミングハウス", url: "https://www.makuake.com/project/pawswing/", amount: 25910880 },
    ],
  },
  {
    key: "baby",
    label: "子ども・育児",
    genreKey: "home_kitchen",
    counts: { makuake: 1, greenfunding: 0, total: 1 },
    targets: "育児グッズ（抱っこ・授乳・寝かしつけ・お出かけ）、子どもの見守り・学びの機器",
    entrances:
      "韓国・欧米のベビーフェアの出展者、Coupang・Naver・米国Amazonのベビー用品ランキング、Instagramの育児グッズ紹介",
    pitfalls: "直近2年で1,000万円超は1件だけでC1で落ちやすい。子ども向けは安全基準（STマーク等）も確認",
    precedents: [
      {
        name: "ヒップシート（抱っこ＆荷物）第二弾",
        url: "https://www.makuake.com/project/ddiccho_hugikubag/",
        amount: 10884375,
      },
    ],
  },
];

/**
 * genreKey（6ジャンル）→ そのジャンルで見るサブジャンル。plan.mjs が切り口ごとに1つ選ぶ。
 * @returns {SubGenre[]}
 */
export function subGenresFor(genreKey) {
  return SUB_GENRES.filter((s) => s.genreKey === genreKey);
}

/**
 * 1,000万円超の前例を「1億2345万円」程度に短く表示する。
 * @param {number | string} amount
 */
export function formatPrecedentAmount(amount) {
  const n = Number(amount) || 0;
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2).replace(/\.?0+$/, "")}億円`;
  return `${Math.round(n / 10_000).toLocaleString("ja-JP")}万円`;
}
