import roots from '../../scripts/jlpt-root.json' with { type: 'json' };
const approved = new Set(Object.values(roots).flat());
const cache = new Map();
const prefix = 'https://indices.local/';

export async function resolveClip(shard, key, hash, get = fetch) {
  if (!approved.has(shard)) return;
  let index = cache.get(shard);
  if (!index) {
    const response = await get(prefix + shard + '.json', {redirect:'error',signal:AbortSignal.timeout(4500),cf:{cacheTtl:86400}});
    if (!response.ok) throw Error('Index unavailable');
    const raw = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    if (raw.byteLength > 65536 || Array.from(digest, x => x.toString(16).padStart(2,'0')).join('') !== shard)
      throw Error('Invalid index');
    index = JSON.parse(new TextDecoder().decode(raw));
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(shard,index);
  }
  const row = index.clips[key];
  if (row && row[2] === hash) return [index.pack,row[0],row[1]];
}
