// Manifests can point only to immutable objects at a known public origin.
export const DAILY = 'https://pub-7561025e67be4103ac4bafb331864381.r2.dev/';
export const N1 = 'https://n1-audio-r2.kai987.workers.dev/';
export const JLPT_BASE = 'https://kai-jlpt-readings.kai987.workers.dev/';
export function sourceUrl(manifest, date, file, sha) {
  const url = manifest?.reuse?.[date + '/' + file];
  if (url === undefined) return;
  if (typeof url === 'string' && /^[a-f0-9]{64}$/.test(sha) && url.endsWith('--' + sha + '.mp3')) {
    if (url.startsWith(JLPT_BASE) && /^v2\/[a-f0-9]{64}\/[a-f0-9]{64}--[a-f0-9]{64}\.mp3$/.test(url.slice(JLPT_BASE.length))) return url;
    if (url.startsWith(N1) && /^morioki-normal\/[a-f0-9]{16}--[a-f0-9]{64}\.mp3$/.test(url.slice(N1.length))) return url;
    if (url.startsWith(DAILY) && /^japanese\/\d{4}-\d\d-\d\d\/[\w-]+--[a-f0-9]{64}\.mp3$/.test(url.slice(DAILY.length)) && url.split('/')[4] < date) return url;
  }
  throw Error('Untrusted or unversioned audio source for ' + date + '/' + file);
}
