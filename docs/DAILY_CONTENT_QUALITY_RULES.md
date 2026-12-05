# Daily Content Quality Rules

このドキュメントは、日本 IT/AI 日報の **生成品質・面接 Q&A 品質・中日同期・自動検証・公開条件** を一か所で確認できるようにまとめた運用ルールです。

> 運用開始日: **2026-09-08**
>
> 履歴修復後の検証対象: **2026-08-12 以降の全日付**。詳細は下記「履歴と公開の検証」を参照。
>
> 目的: 毎日の生成モデルに依存せず、できるだけ GPT-5.6 Sol 相当の分析深度を安定して維持する。

---

## 1. 基本方針

日報は単なるニュース要約ではなく、次の 4 つを同時に満たすことを目標とします。

1. **原文に忠実であること**
2. **技術的に十分な深さがあること**
3. **日本の IT / AI 面接で再利用できること**
4. **日本語学習素材としても利用できること**

最重要なのは、文章を「それらしく詳しく」することではなく、**原文に存在する具体的な仕組み・数値・実験条件・制約・技術判断を残したまま、企業エンジニアの視点へ引き上げること**です。

---

## 2. Source of Truth

当日の Top 5 について、以下を原文から確定します。

- title
- source
- topic
- URL
- 製品名 / サービス名 / Framework 名
- 数値
- 実験条件
- 評価結果
- 制約
- 原文上の技術判断

これらの **原始記事を唯一の Source of Truth** とします。

### 中国語モードと日本語モード

- 中国語モードと日本語モードは、原則としてそれぞれ原文から独立生成する。
- 中国語 Markdown 全体を日本語へ機械翻訳しない。
- 日本語稿を中国語へ逆翻訳しない。
- 日本語モードは、可能な限り原文の自然な日本語の用語と語感を使う。

例外は Section 3 の面接 Q&A だけです。これは後述の通り、両モードで完全に共通化します。

---

## 3. Top 5 詳細解説の品質基準

各記事は「2〜3 句の短い要約」で終わらせず、少なくとも次の観点を含めます。

### 必須観点

- 背景 / 課題
- 仕組み / Mechanism
- 具体的な API・Feature・Architecture・Tool・Command など
- 実験 / Benchmark / Vendor 発表 / 公式仕様など、証拠の種類
- 数値や条件がある場合はその条件
- 結果
- 制約・反例・適用範囲・未検証点
- なぜ面接で使えるのか

### 文字数を品質指標にしない

中国語と日本語では、同じ情報量でも文字数・語の分割・句読点・英数字の使い方が異なります。

そのため、**中国語版と日本語版の本文に共通の最低文字数を設けません**。また、言語別の本文文字数閾値も原則として設けません。

本文の深さは、文字数ではなく次の要素で判断します。

- 完整した論述段落が複数あるか
- 仕組みや技術的な因果関係を説明しているか
- Evidence / Measurement / Comparison を区別しているか
- 条件・制約・未検証点を示しているか
- 原文固有の API / Feature / Product / 数値などを保持しているか

### 技術的な具体性と読みやすさ（2026-10-20 追記）

- 中日両モードの本文は、まず自然な文章で設計の目的・仕組み・因果関係を説明する。原文のコードやファイル名テンプレートを、その説明の代わりにしない。
- `{promptId}.txt` のような、意味を説明していないコードのプレースホルダーを本文の叙述へ直接入れない。識別子そのものが理解に不可欠な場合だけコード例として分け、初出で「`promptId` はプロンプトを識別する ID」のように各変数の意味と用途を説明する。
- ファイル名を省く場合も、記事固有の技術的な要点は保つ。たとえば「プロンプト本文と Temperature・Thinking Budget などのモデル設定を同じ版として配布し、本文と設定の不整合を防ぐ」という仕組みを残す。一般的な「一貫性が重要」という説明だけに薄めない。
- この編集方針はニュース本文・要点・面接回答・学習用の説明や例文にも適用する。必要な原文引用、証拠ファイル中の正確な引用、説明付きのコード例は改変しない。朗読される文章では、記号の読み上げに頼らず意味が伝わる表現を優先する。

### 自動品質ゲート

`scripts/validate-daily-quality.mjs` では、2026-08-12 以降の各 Top 5 解説について、以下を検査します。

- 5 本すべて存在すること
- 中国語版 / 日本語版それぞれに **2 個以上の完整した論述段落**があること
- 中国語版は中国語向けの Evidence / 制約表現で検査すること
- 日本語版は日本語向けの Evidence / 制約表現で検査すること
- 制約・条件・証拠境界に相当する記述が存在すること
- Evidence / Measurement / Comparison の手がかりがない場合は警告を出すこと

「完整した論述段落」は文字数では判定せず、文章として終止記号を持つ段落を基準にします。

---

## 4. Section 3 面接 Q&A の固定ルール

### 4.1 Top 5 と 1 対 1 に対応

Top 5 各記事について、必ず 1 組ずつ Q&A を作成します。

- Top 1 → Q&A 1
- Top 2 → Q&A 2
- Top 3 → Q&A 3
- Top 4 → Q&A 4
- Top 5 → Q&A 5

したがって、Section 3 は **必ず 5 組**です。

---

### 4.2 質問は企業面接レベルまで引き上げてよい

質問は原文の内容をそのまま聞く必要はありません。

たとえば次のように、企業の設計・運用判断に引き上げても構いません。

- 本番導入なら何を評価するか
- 運用でどう検証するか
- どのような条件で採用判断するか
- Trade-off をどう説明するか
- 失敗時に何を確認するか

ただし、**質問と回答の中心テーマは必ず元記事に残す**こと。

記事と関係の薄い一般的な「AI System 運用論」へ置き換えるのは禁止です。

---

### 4.3 30 秒回答は記事固有の技術点を残す

各 30 秒回答には、少なくとも **1〜2 個の、その記事固有かつ原文で確認できる技術点**を含めます。

推奨する技術アンカーの例:

- API / Function / Feature 名
- Framework / Product / Service 名
- Command / Hook / Event
- Architecture / Retrieval 方法
- 実験条件
- 数値
- Version
- 制約
- 特有の評価方法

### 良い構造

```text
結論・判断
  ↓
原文中の具体的技術点 1〜2 個
  ↓
企業環境での検証・選択基準
```

### 禁止するパターン

```text
PoC だけで判断せず、実 Workload で評価することが重要です。
```

このような一般論だけで終わる回答は不可です。

文章の一部として使うこと自体は問題ありませんが、**それだけで回答を構成してはいけません**。

---

### 4.4 30 秒回答は文字数ではなく推定朗読時間で判定する

Section 3 の Q&A は中国語モードでも日本語モードでも **同一の日本語テキスト**を使います。

以前は共有日本語回答を文字数で制限していましたが、`OpenTelemetry`、`BM25`、`Next.js`、`MCP`、数値などを含む技術日本語では、同じ文字数でも朗読時間が大きく変わります。そのため、固定の文字数制限は使用しません。

Validator は CI 上で AivisSpeech を起動できないため、静的な **推定朗読時間**を計算します。

推定では主に次を別々に扱います。

- ひらがな / カタカナ
- 漢字（読みが複数モーラになることを考慮した重み）
- 英語の技術用語
- 全大文字の略語（AI / MCP / BM25 など）
- 数字・百分率
- 句読点による pause
- AivisSpeech の `speedScale`
- Interview 音声で使う pre / post phoneme length

`generate-interview-audio.mjs` の既定値と合わせ、標準では次を使います。

```text
AIVIS_INTERVIEW_SPEED = 1.00
```

現在の判定帯:

- **理想: 24〜34 秒**
- **許容: 20〜40 秒**
- 20 秒未満または 40 秒超 → **FAIL**
- 20〜40 秒内だが 24〜34 秒外 → **WARN**

この二段階にする理由は、静的推定には漢字の実際の読み方や AivisSpeech の発音辞書による誤差があるためです。

環境変数で調整可能です。

```text
AIVIS_INTERVIEW_SPEED
INTERVIEW_DURATION_IDEAL_MIN
INTERVIEW_DURATION_IDEAL_MAX
INTERVIEW_DURATION_HARD_MIN
INTERVIEW_DURATION_HARD_MAX
```

これは **本文の長さ制限ではありません**。Section 3 の共有日本語回答が「約30秒」の口頭回答として極端に短い / 長い状態を防ぐためだけの音声品質ゲートです。

---

### 4.5 制約・実験境界を残す

元記事に以下がある場合、回答側にも可能な限り 1 つは残します。

- 単発測定
- 1 条件 1 回のみ
- Vendor Benchmark
- Alpha / Preview
- 特定 Workload 限定
- 特定 Repository 限定
- 未対応機能
- 再現性未確認
- Cost / TCO が未比較

単一記事の結果を一般化しないことが重要です。

---

### 4.6 テンプレート化の禁止

5 個の回答は、それぞれ異なる論点と技術アンカーを持つ必要があります。

自動検証では以下を確認します。

- 完全に同じ長文 Sentence が複数回答で再利用されていないか
- 回答同士の語彙 Jaccard 類似度が高すぎないか

現在の失敗閾値:

- **類似度 0.68 以上 → FAIL**

また、以下のような英語一般語を「専門的に見せるためだけ」に大量使用しないこと。

- Request
- Model
- Token
- Latency
- Dashboard
- Workload
- Cost
- Quality

必要な場合は使用してよいですが、**記事固有の技術用語を優先**します。

---

## 5. 中日 Q&A 完全同期

Section 3 の `質問 + 30秒回答` は、日中両モードで同一文字列を使います。

2026-09-18の移行済み日付と2026-09-19以降は、`src/data/interviews/YYYY-MM-DD.json` にcanonical shared textを置きます。質問・回答は原文記事から作成した同一の日本語文字列を両モードで使い、復習カードの要点は`points.zh`と`points.ja`で管理します。過去の未移行日付は既存Markdownと互換Parserを維持します。

`docs/structured-interview-policy.json`の`requiredFrom`以降は、新規日付を一覧へ手作業で追加しなくてもJSONが必須です。JSONが欠落・破損している場合、Markdownへの自動Fallbackは禁止します。5組のQ&A、3問の復習カード、Top 5との参照・順序、両モードの表示用コピーを検証します。

JSONから表示用Markdownを生成するには、`npm run interview:render -- --date YYYY-MM-DD --locale ja --section interview`を使います。`--locale zh`、`--section review`も指定できます。出力は標準出力のみで、既存ファイルや他のSectionを上書きしません。中国語本文を日本語生成の出典には使いません。

次の項目は完全一致が必要です。

- 数量
- 順序
- 質問文
- 回答文
- 数字
- 技術固有名詞
- 句読点

### なぜ exact match が必要か

AivisSpeech の `interview-manifest.json` はテキストを厳密一致で音声へ対応付けるため、日中両モードで同一 Q&A を使用する必要があります。

チェックコマンド:

```bash
npm run bilingual:check-interview
npm run interview:check
```

実装:

```text
scripts/sync-bilingual-interview.mjs
scripts/validate-structured-interviews.mjs
scripts/render-interview-sections.mjs
```

---

## 6. 自動品質ゲート

実装ファイル:

```text
scripts/validate-daily-quality.mjs
```

通常チェック:

```bash
npm run quality:check
```

当日だけチェック:

```bash
npm run quality:check:latest
```

### 主な FAIL 条件

- Top 5 が 5 本ではない
- 日中どちらかの詳細解説が不足
- 完整した論述段落が 2 個未満
- 制約 / 条件 / Evidence Boundary がない
- Section 3 が 5 組ではない
- 共有日本語 30 秒回答の推定朗読時間が **20〜40 秒**の許容範囲外
- 対応記事との独有技術アンカーが 2 個未満
- 記事に制約があるのに Q&A に制約 / 検証条件がない
- 複数回答で同一テンプレート文を再利用
- 回答同士の類似度が 0.68 以上

### WARN 条件の例

- 共有日本語回答の推定朗読時間が 20〜40 秒には入るが、理想の **24〜34 秒**から外れる
- Evidence / Measurement / Comparison の明示が弱く、人工確認が必要

### 言語別チェック

中国語本文と日本語本文は同じ文字数ルールで評価しません。

Validator はそれぞれ別の Evidence / Limitation Pattern を使用します。

- 中国語: `实测`、`比较`、`调查`、`限制`、`局限`、`条件` など
- 日本語: `実測`、`比較`、`調査`、`制約`、`限界`、`条件` など

### 技術アンカーの判定

Section 3 の Q&A は共有日本語テキストなので、技術アンカーは **日本語版 Top 5 詳細解説**から抽出します。

Validator は日本語 Top 5 各記事から単語・製品名・英数字・数値などを抽出し、5 記事の中でその記事だけに現れる Token を **unique article anchors** として扱います。

回答側に、その記事の unique anchor が最低 2 個存在することを確認します。

中国語本文から日語 Q&A のアンカーを照合することはしません。

これは完全な意味理解ではありませんが、**一般論だけの回答を機械的に弾くための最低限の品質ゲート**として機能します。

---

## 7. CI / Deploy での強制実行

GitHub Pages の正式公開前に、次の順で検査します。

```text
Type Check
  ↓
Bilingual Interview Q&A Check
  ↓
Daily Content Quality Check
  ↓
Audio Script Check
  ↓
Tests
  ↓
Astro Build
  ↓
CSP Check
  ↓
Deploy
```

正式 Deploy Workflow:

```text
.github/workflows/deploy.yml
```

通常 CI / Security Workflow:

```text
.github/workflows/security-check.yml
```

品質チェックに失敗した場合、GitHub Pages の公開処理を続行しません。

---

## 8. 四つの同期対象ファイル

毎日、以下の 4 ファイルを同じ日付で整合させます。

```text
src/content/daily/YYYY-MM-DD.md
src/content/japanese/YYYY-MM-DD.md
src/content/daily-ja/YYYY-MM-DD.md
src/content/japanese-ja/YYYY-MM-DD.md
```

### daily

中国語モードの完全な A + B + C。

### japanese

中国語モード向け Structured Japanese Learning Data。

### daily-ja

自然な日本語で再構成した完全な A + B + C。

Section 3 の Q&A だけは `daily` と exact match。

### japanese-ja

日本語モード向け Structured Japanese Learning Data。

語彙・文法の identity は中国語側と対応させ、説明フィールドは自然な日本語で記述します。

---

## 9. 日本語学習 C セクション

新規項目は Top 5 の原文から抽出します。新規・復習の区別、全履歴の同一性判定と復習候補の根拠は [learning-review](learning-review/README.md) と [publication runbook](daily-publication/README.md) に従います。件数を満たすために未確認の項目を追加しません。

### JLPT 語彙

- 新規は約 20 語を目指すが、原文と全履歴検査で確認できる実数を保持する
- 不足分は共有 learning-review の当日根拠を持つ既習語で補い、新規＋復習で約 20 語を目指す
- N1 / N2 優先
- 同じ優先度なら前日までの出現日数が少ない語を優先する
- 節選の理解に必要な語は、本文の活用形と辞書形を確認する。正式カードの選定外になった語も [C-1の読解用語彙](learning-review/README.md#記事を読むための語彙) に残す
- 名詞に偏らせない
- 動詞 5〜7 程度
- 形容詞 2〜3 程度
- 副詞 2〜3 程度
- 接続詞 / 慣用表現なども含める

### IT / AI 専門語彙

- 5〜10 個

### JLPT 文法

- 新規は 0〜8 個。新規＋復習で 5〜8 個を目指し、8 は上限であって必須件数ではない
- 新規が 5 個未満の場合は実数と理由を `grammarSelectionNote` に記録する。0 個なら `grammar: []` / `grammarCount: 0` を保持する
- 新規の `sourceUrl` / `sourceForm` / `sourceAnchor` と、復習の初出日・当日用例を検証する。合計不足も実数と理由を表示する
- N1 / N2 中心
- 当日の記事文脈と接続

### 今日必背

- 新規 Vocabulary から最大 10 個
- 新規 Grammar から最大 5 個（新規が 0 個なら 0 個）
- 復習を C-4 の新規重点項目へ混入させない

---

## 10. 人間による最終判断

自動 Gate は品質の最低ラインを保証するためのものです。

以下は機械チェックだけでは完全に判定できません。

- 原文の意味を正しく理解しているか
- 技術判断が妥当か
- 数字を誤って一般化していないか
- Interview Answer が自然な日本語か
- 実際の日本企業面接で使いやすいか
- 記事の重要なポイントを取り違えていないか

そのため、最終的には次の問いで判断します。

> **記事タイトルを隠した状態でも、この回答が多数の AI 記事へそのまま使い回せるなら、具体性不足として書き直す。**

逆に、回答を聞くだけで元記事の技術テーマや特徴がある程度分かるなら、望ましい状態です。

---

## 11. 運用上の優先順位

品質判断の優先順位は次の通りです。

1. 原文事実の正確性
2. 数字・条件・Evidence Boundary の正確性
3. Top 5 と Q&A の対応
4. 記事固有技術点の保持
5. 企業面接としての実用性
6. 自然な日本語
7. 中日表示の一貫性
8. 文章量

**文字数を増やすために未確認情報を追加することは禁止**します。

本文については、文字数自体を公開可否の条件にしません。情報量が少ない公式 Announcement の場合は、無理に長文化せず、

- 何が確認できるか
- 何が確認できないか
- 何を追加検証すべきか

を明確に分けます。

---

## 12. 関連ファイル

```text
scripts/validate-daily-quality.mjs
scripts/sync-bilingual-interview.mjs
scripts/generate-interview-audio.mjs
package.json
.github/workflows/deploy.yml
.github/workflows/security-check.yml
```

この文書は人間向けの運用仕様です。

**実際に Deploy を止める最終的な機械判定は `scripts/validate-daily-quality.mjs` と CI Workflow が Source of Truth です。**

## 13. 履歴と公開の検証

- `docs/daily-quality-policy.json` に履歴の検証開始日を定義する。既定の内容検査は 8/12 以降を含み、対象 0 件は失敗とする。
- 9/7 はユーザーが変更しないよう指定した参照稿。Top 1 の境界表現に関する既知の 2 件だけを例外として記録する。本文の SHA-256 が一致するときだけ適用し、変更された本文には継承しない。
- 9/7 の既存音声 manifest の `legacy` 表記も、同じくファイルの SHA-256 が一致するときだけ保持する。実音声の 20–40 秒の許容範囲、保存時長との差、ファイルの存在は引き続き検査する。現在の理想範囲は 24–34 秒なので、25.68 秒自体は WARN の理由にならない。
- `npm run audio:integrity:check` は生成済み音声の中日 Q&A・復習文と manifest、語彙・文法の identity・例文と学習音声の対応を検査する。部分生成、参照先欠落、不一致や破損は失敗する。完全に未生成の日付は optional として区別する。
- `npm run audio:duration:check` は音声ディレクトリだけでなく日報の日付も列挙する。音声未生成のみでは本文公開を止めず、既存のブラウザー日本語音声へフォールバックする。生成済み録音の実測品質は別途必須で検証する。
- 現行 Pages は `.github/workflows/deploy.yml`、録音の R2 公開は `.github/workflows/sync-r2-audio.yml` が担当する。本文公開成功と R2 公開成功を別々に報告する。R2 の認証不足や公開バイト検証失敗を音声公開成功として扱わない。
- push の比較元 commit が取得済みなら、R2 へのアップロードは変更された音声ファイルだけに限定する。音声変更がない場合も公開ハッシュ検査は省略しない。手動実行・比較元が不明な場合は全体を同期する。
- R2 検査では全参照 MP3 の公開 URL を取得し、当該 commit のローカルファイルとバイト数・SHA-256 を比較する。既存 CDN キャッシュも検査対象。ファイル数と 1 件の HTTP 応答だけでは公開判定しない。
- `npm run test:browser` はビルド済みサイトに対して、中日アーカイブの実際の可視件数、URL、戻る操作、キーボードフォーカス、言語切替、モバイル表示、検索の遅延応答・再試行を検査する。CI では Chromium のインストールとビルド後に必ず実行する。

検索は完全一致の全文検索と既存の並び順を維持する。単語の前処理を再利用し、入力は 120 ms の debounce と IME composition を考慮する。タイプミスの曖昧一致は長さの近い単語に限定し、長文の全位置に対する編集距離計算は行わない。
