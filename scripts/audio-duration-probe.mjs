import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readJsonIfExists } from './audio-cache.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function createDurationProbe() {
  const version = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' });
  if (version.status !== 0 || !version.stdout.trim()) throw Error('Unable to identify ffprobe. Install ffmpeg and retry.');
  const versionHash = sha256(version.stdout);
  const cacheRoot = process.env.XDG_CACHE_HOME || join(homedir(), '.cache');
  const directory = join(cacheRoot, 'japan-it-ai-daily', 'ffprobe-duration-v1', versionHash);
  let writable = true;
  try {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  } catch { writable = false; }

  return (path) => {
    const digest = sha256(readFileSync(path));
    const entry = join(directory, digest + '.json');
    // Bind the stored value to both inputs so damaged or misplaced entries miss.
    const checksum = (seconds) => sha256(`${versionHash}:${digest}:${seconds}`);
    const cached = readJsonIfExists(entry);
    if (Number.isFinite(cached?.seconds) && cached.seconds > 0 && cached.checksum === checksum(cached.seconds)) {
      return { seconds: cached.seconds, reused: true };
    }

    const result = spawnSync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', path,
    ], { encoding: 'utf8' });
    if (result.status !== 0) throw Error(result.stderr?.trim() || `ffprobe failed: ${path}`);
    const value = Number(result.stdout.trim());
    if (!Number.isFinite(value) || value <= 0) throw Error(`Invalid audio duration: ${path}`);
    const seconds = Math.round(value * 1000) / 1000;
    if (sha256(readFileSync(path)) !== digest) throw Error(`Audio changed during measurement: ${path}`);
    if (writable) {
      const temporary = entry + '.' + randomUUID();
      try {
        writeFileSync(temporary, JSON.stringify({ seconds, checksum: checksum(seconds) }), { flag: 'wx', mode: 0o600 });
        renameSync(temporary, entry);
      } catch {
        writable = false;
        try { rmSync(temporary, { force: true }); } catch { /* cache is optional */ }
      }
    }
    return { seconds, reused: false };
  };
}
