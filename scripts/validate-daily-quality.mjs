import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { policy, referenceMatches } from './daily-quality-policy.mjs';
import { validationOptions } from './validation-options.mjs';

const root = resolve(process.cwd());
const zhDir = join(root, 'src', 'content', 'daily');
const jaDir = join(root, 'src', 'content', 'daily-ja');
const { date: onlyDate, from } = validationOptions(process.argv.slice(2));
const minDate = onlyDate || from || process.env.DAILY_QUALITY_FROM || policy.from;

const positiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const interviewTiming = {
  speed: positiveNumber(process.env.AIVIS_INTERVIEW_SPEED, 1.0),
  idealMin: positiveNumber(process.env.INTERVIEW_DURATION_IDEAL_MIN, 24),
  idealMax: positiveNumber(process.env.INTERVIEW_DURATION_IDEAL_MAX, 34),
  hardMin: positiveNumber(process.env.INTERVIEW_DURATION_HARD_MIN, policy.interviewDurationHardMin),
  hardMax: positiveNumber(process.env.INTERVIEW_DURATION_HARD_MAX, 40),
};

const normalize = (value = '') => value.replace(/\r\n/g, '\n');
const compact = (value = '') => value.replace(/\s+/g, ' ').trim();
const stripMarkdown = (value = '') => value
  .replace(/```[\s\S]*?```/g, ' ')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/https?:\/\/\S+/g, ' ')
  .replace(/[>*_#|]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const headingRange = (source, titleNeedle) => {
  const lines = normalize(source).split('\n');
  let start = -1;
  let depth = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (!match) continue;
    if (match[2].includes(titleNeedle)) {
      start = i;
      depth = match[1].length;
      break;
    }
  }
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const match = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (match && match[1].length <= depth) {
      end = i;
      break;
    }
  }
  return { lines, start, end };
};

const subRanges = (lines, start, end, depth = 3) => {
  const starts = [];
  const prefix = '#'.repeat(depth);
  for (let i = start + 1; i < end; i += 1) {
    if (lines[i].startsWith(`${prefix} `)) starts.push(i);
  }
  return starts.map((topicStart, index) => ({
    start: topicStart,
    end: starts[index + 1] ?? end,
    heading: lines[topicStart].replace(/^#{1,6}\s+/, '').trim(),
    body: lines.slice(topicStart + 1, starts[index + 1] ?? end).join('\n'),
  }));
};

const extractArticleSections = (source) => {
  const range = headingRange(source, '1. ');
  if (!range) return [];
  return subRanges(range.lines, range.start, range.end, 3);
};

const labelType = (line) => {
  const text = line.replace(/\s+/g, '');
  if (/^\*\*.*(?:面试问题|面試問題|面接質問|質問).*：?\*\*$/.test(text)) return 'question';
  if (/^\*\*.*(?:30秒|３０秒).*回答.*：?\*\*$/.test(text)) return 'answer';
  return null;
};

const readAfterLabel = (lines, index, end) => {
  let i = index + 1;
  while (i < end && !lines[i].trim()) i += 1;
  const values = [];
  while (i < end) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      if (values.length) break;
      i += 1;
      continue;
    }
    if (/^#{1,6}\s+/.test(trimmed) || /^\*\*/.test(trimmed)) break;
    values.push(line.replace(/^\s*>\s?/, ''));
    i += 1;
  }
  return compact(values.join(' '));
};

const extractQa = (source) => {
  const range = headingRange(source, '面接で使えるポイント');
  if (!range) return [];
  return subRanges(range.lines, range.start, range.end, 3).map((topic) => {
    let question = '';
    let answer = '';
    for (let i = topic.start + 1; i < topic.end; i += 1) {
      const type = labelType(range.lines[i]);
      if (type === 'question') question = readAfterLabel(range.lines, i, topic.end);
      if (type === 'answer') answer = readAfterLabel(range.lines, i, topic.end);
    }
    return { heading: topic.heading, question, answer };
  });
};

const genericTokens = new Set([
  '重要', '確認', '評価', '必要', '場合', '利用', '導入', '運用', '本番', '実際', '実装', '設計', '改善', '対応',
  '技術', '機能', '方法', '結果', '品質', '企業', 'システム', 'サービス', 'データ', 'モデル', 'コスト', '性能',
  '情報', '記事', '今回', '同じ', '考え', '判断', '検証', '比較', '可能', '継続', '段階', '環境', '内容', '処理',
  'AI', 'System', 'Model', 'Data', 'Quality', 'Cost', 'Latency', 'Workload', 'PoC', 'Token', 'Request', 'Dashboard',
]);

const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const wordTokens = (text) => {
  const cleaned = stripMarkdown(text);
  const tokens = new Set();
  for (const part of segmenter.segment(cleaned)) {
    const token = part.segment.trim();
    if (!part.isWordLike || token.length < 2) continue;
    if (genericTokens.has(token)) continue;
    if (/^[ぁ-ん]{1,3}$/.test(token)) continue;
    if (/^[0-9]+$/.test(token)) continue;
    tokens.add(token);
  }
  for (const match of cleaned.matchAll(/\b[A-Za-z][A-Za-z0-9_.+/-]{2,}\b/g)) {
    if (!genericTokens.has(match[0])) tokens.add(match[0]);
  }
  for (const match of cleaned.matchAll(/\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?(?:MB|GB|ms|秒|件|問|倍|個|本|ファイル|Task|Token)\b/g)) {
    tokens.add(match[0]);
  }
  return tokens;
};

const uniqueArticleAnchors = (articles) => {
  const sets = articles.map((article) => wordTokens(`${article.heading}\n${article.body}`));
  const df = new Map();
  sets.forEach((set) => set.forEach((token) => df.set(token, (df.get(token) || 0) + 1)));
  return sets.map((set) => new Set([...set].filter((token) => df.get(token) === 1)));
};

const answerAnchorMatches = (answer, anchors) => {
  const answerText = stripMarkdown(answer);
  return [...anchors].filter((token) => answerText.includes(token));
};

const languagePatterns = {
  zh: {
    evidence: /(\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?(?:MB|GB|ms|秒|件|问|倍|个|本|文件|Task|Token)|实测|测量|比较|调查|基准|Benchmark|验证|原文|发布|报告|公告|官方|实验|测试|统计|结果)/i,
    limitation: /(但是|但|不过|然而|另一方面|限制|局限|注意|保证|不一定|未支持|未提供|预览|Alpha|参考值|单次|一次|一回|条件|依赖|问题|反例|需要进一步|一般化|本番|实际负载|实际应用|Workload)/i,
  },
  ja: {
    evidence: /(\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?(?:MB|GB|ms|秒|件|問|倍|個|本|ファイル|Task|Token)|実測|測定|比較|調査|Benchmark|ベンチマーク|検証|原文|発表|報告|公式|実験|テスト|統計|結果|仕様)/i,
    limitation: /(ただし|一方で|対応済みですが|(?:リスク|Risk)がある|制約|限界|注意|保証|とは限ら|未対応|未提供|Preview|プレビュー|Alpha|アルファ|参考値|単発|一度|一回|条件|依存|課題|反例|追加確認|一般化|本番|実Workload|実Application|(?:ため|ので|なら|場合).{0,60}(?:必要|必須))/i,
  },
};

const sentenceList = (answer) => compact(answer)
  .split(/(?<=[。！？])/)
  .map((sentence) => sentence.trim())
  .filter((sentence) => sentence.length >= 16);

const tokenJaccard = (a, b) => {
  const aSet = wordTokens(a);
  const bSet = wordTokens(b);
  const union = new Set([...aSet, ...bSet]);
  if (!union.size) return 0;
  let intersection = 0;
  aSet.forEach((token) => { if (bSet.has(token)) intersection += 1; });
  return intersection / union.size;
};

const estimateJapaneseSpeechSeconds = (text) => {
  const cleaned = stripMarkdown(text);
  const occupied = new Uint8Array(cleaned.length);
  let pronunciationUnits = 0;

  // Latin technical terms and numbers are weighted separately because e.g.
  // "BM25", "OpenTelemetry" and "30%" take very different time from the
  // same number of Japanese characters when read by AivisSpeech.
  for (const match of cleaned.matchAll(/[A-Za-z][A-Za-z0-9_.+()/:-]*|\d+(?:\.\d+)?%?/g)) {
    const token = match[0];
    const start = match.index ?? 0;
    for (let i = start; i < start + token.length && i < occupied.length; i += 1) occupied[i] = 1;

    const letters = (token.match(/[A-Za-z]/g) || []).length;
    const digits = (token.match(/\d/g) || []).length;
    if (letters) {
      const acronymLike = /^[A-Z0-9_.+()/:-]+$/.test(token);
      pronunciationUnits += acronymLike
        ? (letters * 2.0) + (digits * 1.5)
        : Math.max(2.0, letters * 0.72) + (digits * 1.5);
    } else {
      pronunciationUnits += (digits * 1.7) + (token.includes('%') ? 4.0 : 0);
    }
  }

  for (let i = 0; i < cleaned.length; i += 1) {
    if (occupied[i]) continue;
    const ch = cleaned[i];
    if ((ch >= 'ぁ' && ch <= 'ヿ') || (ch >= 'ｦ' && ch <= 'ﾟ')) pronunciationUnits += 1.0;
    else if ((ch >= '㐀' && ch <= '䶿') || (ch >= '一' && ch <= '鿿')) pronunciationUnits += 1.9;
    else if ('々〆ヶ'.includes(ch)) pronunciationUnits += 1.2;
  }

  let pauseSeconds = 0;
  for (const ch of cleaned) {
    if ('、,'.includes(ch)) pauseSeconds += 0.12;
    else if ('。！？!?'.includes(ch)) pauseSeconds += 0.28;
    else if ('；;'.includes(ch)) pauseSeconds += 0.15;
    else if ('：:'.includes(ch)) pauseSeconds += 0.12;
  }

  const speed = interviewTiming.speed;
  // Calibrated on 540 speed-1.00 morioki answers through 2026-11-28.
  // Pauses and fixed pre/post phonemes are accounted for separately.
  const spokenSeconds = pronunciationUnits / (8.1 * speed);
  // generate-interview-audio.mjs uses 0.10s pre + 0.12s post phoneme length.
  return spokenSeconds + (pauseSeconds / speed) + 0.22;
};

const paragraphCount = (article) => normalize(article.body)
  .split(/\n\s*\n/)
  .map((part) => stripMarkdown(part))
  .filter((part) => /[。！？.!?]/.test(part)).length;

const validateArticleSet = (languageLabel, languageKey, articles, errors, warnings) => {
  const patterns = languagePatterns[languageKey];
  articles.forEach((article, index) => {
    const paragraphs = paragraphCount(article);
    if (paragraphs < 2) {
      errors.push(`${languageLabel} Top ${index + 1} 至少需要 2 个完整论述段落，实际 ${paragraphs}`);
    }
    const plain = stripMarkdown(article.body);
    if (!patterns.evidence.test(plain)) {
      warnings.push(`${languageLabel} Top ${index + 1} 未发现明确证据/测量/比较提示，请人工确认是否说明了证据边界`);
    }
    if (!patterns.limitation.test(plain)) {
      errors.push(`${languageLabel} Top ${index + 1} 未发现限制、适用条件或证据边界说明`);
    }
  });
};

const validateReport = (date, zhSource, jaSource) => {
  const errors = [];
  const warnings = [];
  const zhArticles = extractArticleSections(zhSource);
  const jaArticles = extractArticleSections(jaSource);
  const zhQa = extractQa(zhSource);
  const jaQa = extractQa(jaSource);

  if (zhArticles.length !== 5) errors.push(`中文 Top 5 详细解说应为 5 篇，实际 ${zhArticles.length}`);
  if (jaArticles.length !== 5) errors.push(`日语 Top 5 详细解说应为 5 篇，实际 ${jaArticles.length}`);
  if (zhQa.length !== 5) errors.push(`中文模式 Section 3 应为 5 组 Q&A，实际 ${zhQa.length}`);
  if (jaQa.length !== 5) errors.push(`日语模式 Section 3 应为 5 组 Q&A，实际 ${jaQa.length}`);

  validateArticleSet('中文', 'zh', zhArticles, errors, warnings);
  validateArticleSet('日语', 'ja', jaArticles, errors, warnings);

  // Section 3 is shared Japanese text in both language modes, so validate its
  // article-specific anchors against the Japanese Top 5 body, not the Chinese prose.
  const anchors = uniqueArticleAnchors(jaArticles);
  zhQa.forEach((qa, index) => {
    if (!qa.question) errors.push(`Q&A ${index + 1} 缺少質問`);
    if (!qa.answer) errors.push(`Q&A ${index + 1} 缺少30秒回答`);

    const estimatedSeconds = estimateJapaneseSpeechSeconds(qa.answer);
    if (estimatedSeconds < interviewTiming.hardMin || estimatedSeconds > interviewTiming.hardMax) {
      errors.push(
        `Q&A ${index + 1} 预计朗读 ${estimatedSeconds.toFixed(1)} 秒，超出约30秒回答的可接受范围 `
        + `${interviewTiming.hardMin}–${interviewTiming.hardMax} 秒（AivisSpeech speed=${interviewTiming.speed.toFixed(2)}）`,
      );
    } else if (estimatedSeconds < interviewTiming.idealMin || estimatedSeconds > interviewTiming.idealMax) {
      warnings.push(
        `Q&A ${index + 1} 预计朗读 ${estimatedSeconds.toFixed(1)} 秒；理想目标为 `
        + `${interviewTiming.idealMin}–${interviewTiming.idealMax} 秒（AivisSpeech speed=${interviewTiming.speed.toFixed(2)}）`,
      );
    }

    const matches = answerAnchorMatches(qa.answer, anchors[index] || new Set());
    if (matches.length < 2) {
      errors.push(`Q&A ${index + 1} 与对应日语文章共享的独有技术锚点不足 2 个；检测到：${matches.join(', ') || '无'}`);
    }
    const articlePlain = stripMarkdown(jaArticles[index]?.body || '');
    if (languagePatterns.ja.limitation.test(articlePlain) && !languagePatterns.ja.limitation.test(qa.answer)) {
      errors.push(`Q&A ${index + 1} 对应日语文章存在限制/边界，但回答未体现任何限制或验证条件`);
    }
  });

  const sentenceOwners = new Map();
  zhQa.forEach((qa, index) => {
    sentenceList(qa.answer).forEach((sentence) => {
      const key = sentence.replace(/\s+/g, '');
      const owners = sentenceOwners.get(key) || [];
      owners.push(index + 1);
      sentenceOwners.set(key, owners);
    });
  });
  for (const [sentence, owners] of sentenceOwners.entries()) {
    if (owners.length >= 2) errors.push(`Q&A 模板句重复于 ${owners.join(', ')}：${sentence}`);
  }

  for (let i = 0; i < zhQa.length; i += 1) {
    for (let j = i + 1; j < zhQa.length; j += 1) {
      const similarity = tokenJaccard(zhQa[i].answer, zhQa[j].answer);
      if (similarity >= 0.68) {
        errors.push(`Q&A ${i + 1} 与 ${j + 1} 词汇相似度过高：${similarity.toFixed(2)}，疑似模板化`);
      }
    }
  }

  return { date, errors, warnings };
};

const dates = [...new Set([...readdirSync(zhDir), ...readdirSync(jaDir)])]
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name))
  .map((name) => basename(name, '.md'))
  .filter((date) => date >= minDate)
  .filter((date) => !onlyDate || date === onlyDate)
  .sort();

if (!dates.length) {
  console.log(`Daily quality gate: no report dates to validate (from ${minDate}).`);
  process.exit(1);
}

let failed = false;
for (const date of dates) {
  const zhPath = join(zhDir, `${date}.md`);
  const jaPath = join(jaDir, `${date}.md`);
  if (!existsSync(zhPath) || !existsSync(jaPath)) {
    console.error(`\n${date}\n  ERROR: missing bilingual report pair for ${date}`);
    failed = true;
    continue;
  }
  const result = validateReport(date, readFileSync(zhPath, 'utf8'), readFileSync(jaPath, 'utf8'));
  if (date === policy.referenceDate && referenceMatches(root, ['src/content/daily', 'src/content/daily-ja'])) {
    const exempt = result.errors.filter((error) => policy.qualityErrors.includes(error));
    result.errors = result.errors.filter((error) => !policy.qualityErrors.includes(error));
    exempt.forEach((error) => console.log(`  REFERENCE EXCEPTION (${date}): ${error}`));
  }
  console.log(`\n${date}: ${result.errors.length ? 'FAIL' : 'PASS'}`);
  result.warnings.forEach((warning) => console.warn(`  WARN: ${warning}`));
  result.errors.forEach((error) => console.error(`  ERROR: ${error}`));
  if (result.errors.length) failed = true;
}

if (failed) process.exit(1);
console.log('\nDaily quality gate passed.');