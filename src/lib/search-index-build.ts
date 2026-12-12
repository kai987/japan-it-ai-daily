import { getCollection } from 'astro:content';
import type { SiteLocale } from './locale';
import { buildSearchIndex, shardDigest } from './search-index';

export const getSearchIndex = async (locale: SiteLocale) => {
  const index = buildSearchIndex(
    await getCollection(locale === 'ja' ? 'dailyJa' : 'daily'),
    import.meta.env.BASE_URL,
    locale,
  );
  index.manifest.shardHashes = Object.fromEntries(await Promise.all([...index.shards].map(async ([month, shard]) => [
    `${index.manifest.root}search/${month}.json`,
    await shardDigest(JSON.stringify(shard)),
  ] as const)));
  return index;
};

export const searchJsonResponse = (value: unknown) => new Response(JSON.stringify(value), {
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
});
