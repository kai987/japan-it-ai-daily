import { globSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { afterEach, expect, test } from 'vitest';

const earlier = '2026-11-29';
const later = '2026-12-01';
const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'duration-validation-'));
  roots.push(root);
  for (const day of [earlier, later]) {
    for (const locale of ['daily', 'daily-ja']) {
      const dir = join(root, 'src/content', locale);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, day + '.md'), readFileSync(join('src/content', locale, day + '.md')));
    }
    const dir = join(root, 'public/audio/japanese', day);
    mkdirSync(dir, { recursive: true });
    const interview = Array.from({ length: 5 }, (_, i) => {
      const audio = `interview-answer-${i + 1}.mp3`;
      writeFileSync(join(dir, audio), '26');
      return { index: i + 1, type: 'answer', audio, durationSeconds: 26, durationStatus: 'ideal' };
    });
    writeFileSync(join(dir, 'interview-manifest.json'), JSON.stringify({ interview }));
    writeFileSync(join(dir, 'manifest.json'), '{}');
  }
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'ffprobe'), `#!/bin/sh
if [ "$1" = "-version" ]; then echo "ffprobe $PROBE_VERSION"; exit 0; fi
for path do :; done
echo probe >> "$PROBE_LOG"
cat "$path"
`, { mode: 0o700 });
  const run = (script, args, env = {}) => spawnSync(process.execPath, [resolve('scripts', script), ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH,
      XDG_CACHE_HOME: join(root, 'cache'), PROBE_LOG: join(root, 'calls'), PROBE_VERSION: '1', ...env },
  });
  return { root, run, dir: join(root, 'public/audio/japanese', earlier) };
}

const validators = ['validate-daily-quality.mjs', 'validate-interview-audio-duration.mjs'];
test.each(validators)('%s checks exactly the explicitly selected day using either date syntax', (script) => {
  const { run } = fixture();
  for (const args of [['--date', earlier], ['--date=' + earlier]]) {
    const result = run(script, args);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(earlier + ': PASS');
    expect(result.stdout).not.toContain(later);
  }
  for (const args of [['--from', later], ['--from=' + later]]) {
    const result = run(script, args);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(later + ': PASS');
    expect(result.stdout).not.toContain(earlier);
  }
  for (const args of [['--date'], ['--from='], ['--date', '2026-02-30'], ['--dat', earlier], ['--date', later, '--date', earlier]]) {
    expect(run(script, args).status).not.toBe(0);
  }
});

test('duration write updates only the explicitly selected manifest', () => {
  const { root, run, dir } = fixture();
  const other = join(root, 'public/audio/japanese', later, 'interview-manifest.json');
  const original = readFileSync(other);
  const result = run(validators[1], ['--date=' + earlier, '--write']);
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(readFileSync(join(dir, 'interview-manifest.json'), 'utf8')).durationMeasuredAt).toBeTruthy();
  expect(readFileSync(other)).toEqual(original);
  const conflict = run(validators[1], ['--date', earlier, '--all', '--write']);
  expect(conflict.status).toBe(1);
  expect(readFileSync(other)).toEqual(original);
});

test('the default duration gate warns at 18 seconds and rejects shorter answers', () => {
  const { run, dir } = fixture();
  const args = ['--date', earlier, '--write'];
  const audio = join(dir, 'interview-answer-1.mp3');
  const manifest = () => JSON.parse(readFileSync(join(dir, 'interview-manifest.json'), 'utf8'));

  writeFileSync(audio, '18');
  const atMinimum = run(validators[1], args);
  expect(atMinimum.status, atMinimum.stderr).toBe(0);
  expect(manifest().durationPolicy.hardSeconds).toEqual([18, 40]);
  expect(manifest().interview[0]).toMatchObject({ durationSeconds: 18, durationStatus: 'warn' });

  writeFileSync(audio, '17.99');
  const belowMinimum = run(validators[1], args);
  expect(belowMinimum.status).toBe(1);
  expect(belowMinimum.stderr).toContain('outside hard range 18–40s');
});

test('duration reuse depends on file bytes and ffprobe version; current policy always applies', () => {
  const { root, run, dir } = fixture();
  const check = (env = {}) => run(validators[1], ['--date', earlier], env);
  const calls = () => readFileSync(join(root, 'calls'), 'utf8').trim().split('\n').length;
  expect(check().status).toBe(0);
  expect(calls()).toBe(1); // Five files with identical bytes.
  expect(check().status).toBe(0);
  expect(calls()).toBe(1);
  expect(check({ INTERVIEW_DURATION_HARD_MIN: '27', INTERVIEW_DURATION_IDEAL_MIN: '27' }).status).toBe(1);
  expect(calls()).toBe(1);
  expect(check({ PROBE_VERSION: '2' }).status).toBe(0);
  expect(calls()).toBe(2);
  writeFileSync(join(dir, 'interview-answer-1.mp3'), '15');
  expect(check().status).toBe(1);
  expect(calls()).toBe(3);
});

test('corrupt or unavailable duration cache falls back to measurement', () => {
  const { root, run } = fixture();
  const check = () => run(validators[1], ['--date', earlier]);
  expect(check().status).toBe(0);
  const cacheRoot = join(root, 'cache');
  const entries = Array.from(globSync('**/*.json', { cwd: cacheRoot }));
  expect(entries).toHaveLength(1);
  const entry = join(cacheRoot, entries[0]);
  const data = JSON.parse(readFileSync(entry, 'utf8'));
  writeFileSync(entry, JSON.stringify({ ...data, seconds: 1 }));
  expect(check().stdout).toContain('1 measured, 4 reused');
  rmSync(cacheRoot, { recursive: true });
  writeFileSync(cacheRoot, 'not a directory');
  const result = check();
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('5 measured, 0 reused');
});
