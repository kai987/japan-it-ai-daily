import { expandSearchReports, shardDigest, type SearchManifest, type SearchTitleReport, type SearchShard } from './search-index';
import type { SearchItem } from './search';

export const createSearchLoader = (indexUrl: string, fetcher: typeof fetch = fetch) => {
  let manifest: SearchManifest | undefined;
  let titleItems: SearchItem[] | undefined;
  let allItems: SearchItem[] | undefined;
  const shards = new Map<string, SearchItem[]>();

  const readJson = async (url: string, signal: AbortSignal, expectedHash?: string) => {
    // Keep one verified copy per month, including across page navigations.
    // Older manifests and browsers with storage disabled still use HTTP.
    const verify = expectedHash && globalThis.crypto?.subtle;
    let cache: Cache | undefined;
    if (verify) {
      try {
        cache = await globalThis.caches?.open('japan-it-ai-daily:search:v1');
        const text = await (await cache?.match(url))?.text();
        if (text && await shardDigest(text) === expectedHash) {
          signal.throwIfAborted();
          return JSON.parse(text) as unknown;
        }
      } catch {
        signal.throwIfAborted();
      }
    }
    signal.throwIfAborted();
    const response = await fetcher(url, {
      cache: 'no-cache', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    if (!response.ok) throw new Error(`Search index ${url}: HTTP ${response.status}`);
    const text = await response.text();
    if (verify && await shardDigest(text) !== expectedHash) {
      // A deployment may have advanced between the manifest and a shard.
      // Refresh the manifest on retry and let the persistent cache revalidate.
      signal.throwIfAborted();
      manifest = undefined;
      titleItems = undefined;
      shards.clear();
      throw new Error(`Stale search shard: ${url}`);
    }
    const data: unknown = JSON.parse(text);
    signal.throwIfAborted();
    if (cache) await cache.put(url, new Response(text)).catch(() => {});
    signal.throwIfAborted();
    return data;
  };

  const loadManifest = async (signal: AbortSignal) => {
    signal.throwIfAborted();
    if (!manifest) {
      const data = await readJson(indexUrl, signal) as SearchManifest;
      if (data?.version !== 1 || !Array.isArray(data.recent) || !Array.isArray(data.shards)
        || !data.shards.every((url) => typeof url === 'string') || typeof data.root !== 'string'
        || !['zh', 'ja'].includes(data.locale)) throw new Error('Unsupported search index');
      manifest = data;
    }
    return manifest;
  };

  const loadTitles = async (index: SearchManifest, url: string, signal: AbortSignal) => {
    if (!titleItems) {
      const data = await readJson(url, signal) as { version: number; reports: SearchTitleReport[] };
      if (data?.version !== 1 || !Array.isArray(data.reports)) throw new Error('Invalid title index');
      titleItems = expandSearchReports(data.reports.map((report) => ({
        ...report, segments: [], topics: [], description: '',
        articles: report.articles.map((item) => ({ ...item, topic: '', why: '' })),
      })), index);
    }
    return titleItems;
  };

  return {
    async recent(signal: AbortSignal): Promise<SearchItem[]> {
      const index = await loadManifest(signal);
      return expandSearchReports(index.recent, index);
    },
    async all(signal: AbortSignal, onTitles?: (items: SearchItem[]) => void): Promise<SearchItem[]> {
      signal.throwIfAborted();
      if (allItems) {
        onTitles?.(titleItems ?? allItems);
        return allItems;
      }
      const index = await loadManifest(signal);
      const preview = new AbortController();
      if (onTitles && index.titlesUrl) {
        const titleSignal = AbortSignal.any([signal, preview.signal]);
        void loadTitles(index, index.titlesUrl, titleSignal).then((titles) => {
          if (!titleSignal.aborted) onTitles(titles);
        }).catch(() => { /* Full-text search still works if the optional index is unavailable. */ });
      }
      try {
        // A result is complete only after every month succeeds. Successful shards
        // survive a failed/aborted attempt, so retry does not download them again.
        const missing = index.shards.filter(url => !shards.has(url));
        const batchSize = 3;
        for (let start = 0; start < missing.length; start += batchSize) {
          signal.throwIfAborted();
          const batch = missing.slice(start, start + batchSize);
          const results = await Promise.allSettled(batch.map(async url => {
            const data = await readJson(url, signal, index.shardHashes?.[url]) as SearchShard;
            if (data?.version !== 1 || !Array.isArray(data.reports)) throw new Error(`Invalid search shard: ${url}`);
            signal.throwIfAborted();
            if (manifest === index) shards.set(url, expandSearchReports(data.reports, index));
          }));
          signal.throwIfAborted();
          const failed = results.find(result => result.status === 'rejected');
          if (failed) throw failed.reason;
        }
        signal.throwIfAborted();
        if (manifest !== index) throw new Error('Search index changed during loading');
        allItems = index.shards.flatMap((url) => shards.get(url)!);
        return allItems;
      } finally {
        preview.abort();
      }
    },
  };
};
