# Shared dictionary integration (V1.8.1)

The IT Daily site consumes the public vocabulary database at the same GitHub Pages origin, using the pinned MIT SDK in src/vendor/jlpt-vocab (upstream commit 10c9b6fec9a35a5078297f62e7d01de484403206). The browser does not import remote executable code. Dictionary details are fetched only after the user opens a disclosure. It displays original dictionary senses, source-language glosses and example IDs; Chinese source translations are marked unreviewed. Missing/ambiguous/unavailable results never overwrite authored material or block audio, search or publication. A user selects ambiguous candidates manually. The bounded display is not a complete dictionary; the linked site provides full lookup. HTTPS host allowance is restricted to kai987.github.io for local previews; existing CSP script restrictions remain intact.

Before authoring or reviewing a daily report, optionally run:

    node scripts/dictionary-audit.mjs --date YYYY-MM-DD --output /tmp/dictionary-audit.json
    node scripts/dictionary-audit.mjs --candidates /tmp/candidate-words.json --catalog-dir /path/to/public/data --output /tmp/candidate-audit.json

Candidates are an array with term (or word), reading, level (or jlpt), optional observed form and existing identity/study metadata. The audit uses one public snapshot for the batch, preserves original forms/readings/levels, reports missing and form-only reading-review separately, and compares community level labels only when comparable. Existing new/review evidence, report frequency and publisher rules remain authoritative. Suggestions are advisory, not automatic admission to lessons. Do not send article prose, personal notes or reading histories to the dictionary. Public lookups fetch static shards, not a query endpoint. For restricted BCCWJ or exam evidence use the local research database separately and do not publish it. This tool is deliberately outside mandatory daily CI and no schedule changes are made. On failure retry manually or use a locally validated catalog. No historical source, audio or study-index data is rewritten.

## V1.8.4 central review handoff

An exact, explicitly selected dictionary pair produces a fingerprint-bound public reference. The handoff opens the central vocabulary site in a new tab; only the dictionary identity and catalog evidence are included in the URL fragment, never lesson IDs, personal notes, scores or histories. The central site verifies the reference against its current dictionary before presenting an explicit add-card confirmation. Existing review cards and histories are retained; no automatic migration or write to original learning state. The pinned handoff module is checked by the upstream Git blob lock. Original lesson/audio/quiz behavior and schedules are unchanged.

## V1.8.9

Pinned lexical resolver e82945a3d024bbb3c2dd1632885ed9cfee442a79. Exact lookup remains first. Source cards explicitly identify lemma versus surface reading and, when available, public occurrence ID/date/example. Show POS-verified morphological candidates, reading adaptation evidence, independent ext expressions and scoped contextual candidates; no whole-expression FSRS link, no automatic ambiguity selection. The advisory CLI adds lexicalResolution and lexicalCounts without changing the original exact audit, original lesson IDs, readings, audio, level or daily selection policy. Browser test verifies real authored cards with a controlled dictionary fixture.

## V1.8.9 performance maintenance

SDK 1.0.1 pinned to 813b342f11f5ac206bfa7ead5c9a2ecbdcdade06. Same public lookup contract and lexical 1.8.9 rules; indexed validated search shards, grouped batch requests, bounded completed cache and independent pending loads. No data migration, audio or lesson changes. The shared historical benchmark validated exact outputs and semantic fingerprints across 4,125 source occurrences, 1,515 queries and 294 lexical cases. Existing learner history is retained.

## SDK 1.1.0 Japanese explanations

The current SDK source revision and exact Git blobs are recorded in `src/vendor/jlpt-vocab/upstream.json`. Only an explicitly opened dictionary detail requests `getEntry(id, {japanese: true})`. Advisory batch checks, lexical resolution and reference fingerprints retain the core-only path. Legacy catalogs make no additional requests. Verified Japanese sidecars are capability gated and cached; a failed sidecar never hides the core dictionary data.

Definition language defaults to Japanese, then falls back to Chinese and the original English glosses with explicit labels. The Japanese, Chinese and English controls save only `jlpt-dictionary-language-v1`, independently of lesson and study records. The interface follows the current Chinese/Japanese page locale. Sense-bound project explanations identify AI assistance and human-review status. Dictionary source references and candidate associations are separate groups, capped at 12 records each; they never appear as confirmed JMdict senses. All displayed definitions require the selected actual form/reading pair, and unaligned references are hidden when the lesson limits supported senses. Source attribution, modification notices and full license text are available in the disclosure.

Missing Japanese data and failed sidecar reads leave Chinese/English, authored lessons, audio and review links usable. Failed reads offer an explicit retry. `dictionary-presentation.test.ts` checks fallback and scope; `tests/browser/shared-japanese.spec.ts` checks both page locales, language persistence, source grouping, pair exclusion, failure recovery and unchanged lesson/handoff identity. The original legacy browser fixture still asserts zero startup requests and four requests after opening a dictionary detail. Existing page placement is retained, including the removal of excerpt vocabulary from Japanese learning pages.

## V1.9.3 Chinese learning notes (SDK 1.2)

Explicitly opened dictionary details request `getEntry(id, {japanese: true, learning: true})`. The optional `japanese-learning.json` is independently verified against the catalog inventory, its content hash, the original project-authored Japanese definition and the complete target sense. Old catalogs make no additional learning requests. A failure displays a separate retry notice while preserving valid core and Japanese explanations.

Japanese and Chinese modes show the project-authored Chinese learning explanation, exact-original-example translations and a collapsed usage/collocation/distinction section. English mode retains the original dictionary presentation. Existing source translations remain separately attributed. New material is explicitly AI-assisted and unreviewed, with project attribution and its CC BY-SA license; it is never presented as Tomoshi or WordNet text.

Only notes for the actual selected pair and the lesson's existing supported senses can be displayed. Empty supported scope stays empty. Language/disclosure changes operate on loaded data without further requests. Original lesson prose, audio, study storage and handoff fingerprints are unchanged. The synthetic regression fixture separately tests note loading, stale/inaccessible learning data, recovery, escaping and restricted suru associations.

本次固定 SDK 源码提交为 [`7a8587e`](https://github.com/kai987/Comprehensive-Japanese-JLPT-Vocabulary-Database/commit/7a8587e6715283f7b9f96e8e9104b53fc7a7e238)，`client.mjs` 与类型声明均按 upstream.json 中的 Git blob 校验；词汇关联与复习协议继续使用原有独立固定版本。

## 2026-12-10：N1–N5 学习资料容量兼容

共享 SDK 更新至 1.4.0，固定源码提交为 [3b97092](https://github.com/kai987/Comprehensive-Japanese-JLPT-Vocabulary-Database/commit/3b9709222d58ff5e213c522771a1dc3fee8ee145)。
N3–N5 新增例句后，共享学习说明将超过旧客户端的 5,000 条上限；本版将有界容量调整为 10,000 条，继续验证完整文件摘要、精确义项、父释义、例句顺序和 32 MiB 文件上限。
已打开的词典详情可以读取扩展后的学习说明与日中例句；词汇检索、表记／读音筛选及复习身份协议继续沿用。源码与类型声明的精确 Git blob 记在 upstream.json。
