import { resolveClip } from './catalog.mjs';
import clips from './clips.json' with { type: 'json' };

// Only pinned public readings can be addressed. No caller-supplied bucket key,
// pack ID or absolute byte range ever reaches R2.
const common = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Range',
  'X-Content-Type-Options': 'nosniff',
};
const empty = (status, extra = {}) => new Response(null, {status, headers: {...common, 'Cache-Control': 'no-store', ...extra}});
function range(header, size) {
  if (header === null) return [0, size - 1];
  const parts = /^bytes=(\d{0,12})-(\d{0,12})$/.exec(header);
  if (!parts || (!parts[1] && !parts[2])) return;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1;
  if (start <= end) return [start, end];
}
export async function serve(request, bucket, index, assets) {
  const url = new URL(request.url);
  const v2 = /^\/v2\/([a-f0-9]{64})\/([a-f0-9]{64})--([a-f0-9]{64})[.]mp3$/.exec(url.pathname);
  if (v2 && !url.search) {
    if (!['GET','HEAD','OPTIONS'].includes(request.method)) return empty(405);
    const [,shard,key,sha] = v2;
    let slice;
    try { slice = await resolveClip(shard,key,sha,url => assets.fetch(url)); } catch { return empty(503); }
    if (!slice) return empty(404);
    return serve(new Request(url.origin + '/v1/' + sha + '.mp3', {method:request.method,headers:request.headers}),bucket,{[sha]:slice});
  }
  const hash = /^\/v1\/([a-f0-9]{64})\.mp3$/.exec(url.pathname)?.[1];
  if (url.search || !hash || !Object.hasOwn(index, hash)) return empty(404);
  if (request.method === 'OPTIONS') return empty(204);
  if (!['GET', 'HEAD'].includes(request.method)) return empty(405);
  const [pack, offset, length] = index[hash];
  if (!/^[a-f0-9]{64}$/.test(pack) || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(length) || length < 1 || length > 262144 || offset + length > 4194304) return empty(502);
  const requested = request.headers.get('range');
  const bounds = range(requested, length);
  if (!bounds) return empty(416, {'Content-Range': 'bytes */' + length});
  const [start, end] = bounds;
  try {
    const item = await bucket.get('v1/' + pack + '.bin', {range: {offset, length}});
    if (!item) return empty(404);
    const raw = await item.arrayBuffer();
    if (raw.byteLength !== length) return empty(502);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    if (Array.from(digest, x => x.toString(16).padStart(2, '0')).join('') !== hash) return empty(502);
    const headers = new Headers({...common, 'Accept-Ranges': 'bytes', 'Content-Type': 'audio/mpeg',
      'Content-Length': String(end - start + 1), 'Cache-Control': 'public, max-age=31536000, immutable, no-transform',
      'ETag': '"' + hash + '"'});
    if (requested) headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + length);
    return new Response(request.method === 'HEAD' ? null : raw.slice(start, end + 1), {status: requested ? 206 : 200, headers});
  } catch { return empty(502); }
}
export default {fetch(request, env) { return serve(request, env.AUDIO, clips, env.INDICES); }};
