export type SearchKind = 'report' | 'article';

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  source: string;
  topic: string;
  why: string;
  date: string;
  href: string;
  external: boolean;
  reportTitle: string;
  reportDescription: string;
  reportTopics: string[];
  segments: string[];
}

export interface SearchResult extends SearchItem {
  matchSnippet: string;
}

export const cleanSearchSegment = (value: string): string => value
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/^>\s?/gm, '')
  .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
  .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/https?:\/\/\S+/g, '')
  .replace(/[*_`~]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

export const reportSegments = (value: unknown): string[] => String(value ?? '')
  .split(/\n{2,}/)
  .map(cleanSearchSegment)
  .filter((segment) => segment.length >= 2);

export const normalizeSearchText = (value: unknown): string => String(value ?? '')
  .normalize('NFKC')
  .toLocaleLowerCase('ja-JP')
  .replace(/\s+/g, ' ')
  .trim();

export const compactSearchText = (value: unknown): string => normalizeSearchText(value)
  .replace(/[\s\p{P}\p{S}]+/gu, '');

const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        current[j - 1]! + 1,
        previous[j]! + 1,
        previous[j - 1]! + cost,
      );
    }
    previous = current;
  }
  return previous[b.length]!;
};

// Fuzzy matching is limited to similarly sized words, instead of every
// sliding substring of every field. Exact full-text matching stays unchanged.
const wordSegmenter = new Intl.Segmenter('ja', { granularity: 'word' });
type PreparedField = { compact: string; readonly words: string[] };
// Historical article rows repeat the same report metadata. Share its prepared
// form, but bound the cache so navigating across locales/releases stays cheap.
const preparedFields = new Map<string, PreparedField>();
const prepareField = (text: string): PreparedField => {
  const cached = preparedFields.get(text);
  if (cached) return cached;
  let words: string[] | undefined;
  const field = {
    compact: compactSearchText(text),
    get words() {
      return words ??= [...wordSegmenter.segment(text)]
        .filter((part) => part.isWordLike)
        .map((part) => compactSearchText(part.segment));
    },
  };
  if (preparedFields.size >= 4096) {
    const oldest = preparedFields.keys().next().value;
    if (oldest !== undefined) preparedFields.delete(oldest);
  }
  preparedFields.set(text, field);
  return field;
};

const editSimilarity = (query: string, words: string[]): number => {
  if (query.length < 3 || query.length > 32) return 0;
  let best = 0;
  for (const word of words) {
    if (word.length < 3 || Math.abs(query.length - word.length) > 2) continue;
    best = Math.max(best, 1 - levenshtein(query, word) / Math.max(query.length, word.length));
    if (best >= 0.92) break;
  }
  return best;
};

const subsequenceScore = (query: string, text: string): number => {
  let cursor = 0;
  let first = -1;
  let last = -1;

  for (const char of query) {
    const found = text.indexOf(char, cursor);
    if (found < 0) return 0;
    if (first < 0) first = found;
    last = found;
    cursor = found + 1;
  }

  const span = last - first + 1;
  const extra = Math.max(0, span - query.length);
  const startPenalty = Math.min(first, 20) * 0.008;
  const gapPenalty = Math.min(extra, 20) * 0.018;
  return Math.max(0, 0.72 - startPenalty - gapPenalty);
};

const preparedFieldScore = (normalizedQuery: string, field: PreparedField): number => {
  const normalizedText = field.compact;
  if (!normalizedQuery || !normalizedText) return 0;
  if (normalizedQuery === normalizedText) return 1;
  const found = normalizedText.indexOf(normalizedQuery);
  if (found >= 0) return Math.max(0.78, 0.97 - Math.min(found, 40) * 0.006);
  const subsequence = subsequenceScore(normalizedQuery, normalizedText);
  const edit = normalizedQuery.length >= 3 && normalizedQuery.length <= 32
    ? editSimilarity(normalizedQuery, field.words) : 0;
  return Math.max(subsequence, edit >= 0.62 ? edit * 0.82 : 0);
};

export const fieldScore = (query: string, text: unknown): number =>
  preparedFieldScore(compactSearchText(query), prepareField(String(text ?? '')));

const preparedItems = new WeakMap<SearchItem, {
  fields: Array<[PreparedField, number]>;
  segments: string[];
}>();

const prepareItem = (item: SearchItem) => {
  const cached = preparedItems.get(item);
  if (cached) return cached;
  const fields: Array<[string, number]> = item.kind === 'report'
    ? [[item.title, 3.6], [item.reportDescription, 1.1], [item.reportTopics.join(' '), 1.2]]
    : [[item.title, 5], [item.topic, 2.2], [item.source, 1.5], [item.why, 1.15],
       [item.reportTitle, 0.65], [item.reportDescription, 0.55], [item.reportTopics.join(' '), 0.9]];
  const prepared = {
    fields: fields.map(([text, weight]): [PreparedField, number] => [prepareField(text), weight]),
    segments: item.segments.map(compactSearchText),
  };
  preparedItems.set(item, prepared);
  return prepared;
};

export const prepareSearchItems = (items: readonly SearchItem[]): void => {
  items.forEach(prepareItem);
};

export const matchingSegment = (item: SearchItem, query: string): string => {
  if (item.kind !== 'report') return '';
  const normalizedQuery = compactSearchText(query);
  if (!normalizedQuery) return '';
  const index = prepareItem(item).segments.findIndex((segment) => segment.includes(normalizedQuery));
  return item.segments[index] ?? '';
};

const itemScore = (item: SearchItem, query: string, segment: string): number => {
  const compactQuery = compactSearchText(query);
  const metadataScore = prepareItem(item).fields.reduce(
    (total, [field, weight]) => total + preparedFieldScore(compactQuery, field) * weight, 0,
  );
  return metadataScore + (item.kind === 'report' && segment ? 3.4 : 0);
};

export const makeSearchSnippet = (segment: string, query: string): string => {
  const text = String(segment || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  const lowerText = text.toLocaleLowerCase('ja-JP');
  const lowerQuery = String(query || '').toLocaleLowerCase('ja-JP');
  const hit = lowerText.indexOf(lowerQuery);
  if (hit < 0) return text.length > 150 ? `${text.slice(0, 147)}…` : text;

  const before = 48;
  const after = 86;
  const start = Math.max(0, hit - before);
  const end = Math.min(text.length, hit + lowerQuery.length + after);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
};

interface ScoredSearchItem {
  item: SearchItem;
  segment: string;
  score: number;
}

const scoreItem = (item: SearchItem, query: string): ScoredSearchItem => {
  const segment = matchingSegment(item, query);
  return { item, segment, score: itemScore(item, query, segment) };
};

const compareSearchItems = (a: ScoredSearchItem, b: ScoredSearchItem): number => {
  const bothAreFullTextReports = a.item.kind === 'report'
    && b.item.kind === 'report'
    && Boolean(a.segment)
    && Boolean(b.segment);

  // A full-text report hit already proves that the report contains the query.
  // Between such reports, recency is more useful than extra score from a title,
  // topic, or description that happens to repeat the same keyword.
  if (bothAreFullTextReports) {
    const dateDiff = b.item.date.localeCompare(a.item.date);
    if (dateDiff) return dateDiff;

    const scoreDiff = b.score - a.score;
    if (scoreDiff) return scoreDiff;
    return 0;
  }

  const scoreDiff = b.score - a.score;
  if (scoreDiff) return scoreDiff;

  const dateDiff = b.item.date.localeCompare(a.item.date);
  if (dateDiff) return dateDiff;

  if (a.item.kind === b.item.kind) return 0;
  return a.item.kind === 'article' ? -1 : 1;
};

const rankedResults = (scored: ScoredSearchItem[], query: string, limit: number): SearchResult[] => scored
  .filter(({ score }) => score >= 0.72)
  .sort(compareSearchItems)
  .slice(0, limit)
  .map(({ item, segment }) => ({ ...item, matchSnippet: makeSearchSnippet(segment, query) }));

export const searchItems = (
  items: readonly SearchItem[],
  query: string,
  limit = 8,
): SearchResult[] => {
  const normalized = normalizeSearchText(query);
  if (!normalized) {
    return items
      .filter((item) => item.kind === 'article')
      .slice(0, 6)
      .map((item) => ({ ...item, matchSnippet: '' }));
  }

  return rankedResults(items.map((item) => scoreItem(item, normalized)), query, limit);
};

// Keep input, dismissal and paint responsive while normalizing historical prose
// and scoring. Both paths share the exact same global ranking and limit.
export const searchItemsAsync = async (
  items: readonly SearchItem[],
  query: string,
  { signal, yieldControl = () => new Promise<void>((resolve) => setTimeout(resolve, 0)), now = () => performance.now() }: {
    signal?: AbortSignal;
    yieldControl?: () => Promise<void>;
    now?: () => number;
  } = {},
): Promise<SearchResult[]> => {
  signal?.throwIfAborted();
  const normalized = normalizeSearchText(query);
  if (!normalized) return searchItems(items, query);
  const scored: ScoredSearchItem[] = [];
  await yieldControl();
  signal?.throwIfAborted();
  let sliceStarted = now();
  for (const item of items) {
    scored.push(scoreItem(item, normalized));
    // Budget work by elapsed time, not item count: cheap rows should not
    // queue hundreds of nested timers, and expensive rows yield promptly.
    if (now() - sliceStarted >= 6) {
      await yieldControl();
      signal?.throwIfAborted();
      sliceStarted = now();
    }
  }
  signal?.throwIfAborted();
  return rankedResults(scored, query, 8);
};
