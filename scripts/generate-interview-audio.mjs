import { annotateAudioFileVersions, synchronizeAudioFileVersions } from './audio-file-versions.mjs';
import { parseInterview, parseReview } from './interview-audio-content.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { renderQueue } from './speech-queue.mjs';
import { createReuse, encodeMp3 } from './reuse-audio.mjs';
import { basename, join, resolve } from 'node:path';
import {
  AUDIO_CACHE_VERSION,
  DEFAULT_MP3_FORMAT,
  createAudioTaskHash,
  isReusableAudio,
  readJsonIfExists,
  sameNumber,
} from './audio-cache.mjs';

const DEFAULT_STYLE_ID = 497929760;
const DEFAULT_ENGINE_URL = 'http://127.0.0.1:10101';
const INTERVIEW_SPEED = Number(process.env.AIVIS_INTERVIEW_SPEED || process.env.AIVIS_EXAMPLE_SPEED || '1.00');
const STYLE_ID = Number(process.env.AIVIS_STYLE_ID || DEFAULT_STYLE_ID);
const ENGINE_URL = (process.env.AIVIS_ENGINE_URL || DEFAULT_ENGINE_URL).replace(/\/$/, '');

const root = resolve(process.cwd());
const contentDir = join(root, 'src', 'content', 'daily');
const args = process.argv.slice(2);
const force = args.includes('--force');
const generateAll = args.includes('--all');

const argValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

const requestedDate = argValue('--date');
const useLatest = args.includes('--latest') || (!requestedDate && !generateAll);
const fail = (message) => {
  console.error(`\n[AivisSpeech Interview] ${message}\n`);
  process.exit(1);
};

const allDates = () => readdirSync(contentDir)
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name))
  .map((name) => basename(name, '.md'))
  .sort();

const dates = allDates();
if (!dates.length) fail(`找不到 ${contentDir} 下的日报文件。`);
if (generateAll && requestedDate) fail('不能同时使用 --all 和 --date。');

let targetDates;
if (generateAll) targetDates = dates;
else if (useLatest) targetDates = [dates.at(-1)];
else {
  if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
    fail('日期格式不正确。请使用 --date YYYY-MM-DD。');
  }
  targetDates = [requestedDate];
}

if (!Number.isFinite(STYLE_ID)) fail('AIVIS_STYLE_ID 必须是数字。');
if (!Number.isFinite(INTERVIEW_SPEED)) fail('AIVIS_INTERVIEW_SPEED 必须是数字。');
if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) fail('找不到 ffmpeg。请先执行：brew install ffmpeg');

const api = async (path, options = {}) => {
  let response;
  try {
    response = await fetch(`${ENGINE_URL}${path}`, options);
  } catch (error) {
    fail(`无法连接 ${ENGINE_URL}。请保持 AivisSpeech 开启。\n${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new Error(`${options.method || 'GET'} ${path} → HTTP ${response.status} ${await response.text().catch(() => '')}`);
  return response;
};

const findVoice = async () => {
  const speakers = await (await api('/speakers')).json();
  for (const speaker of speakers) {
    const style = speaker.styles?.find((item) => Number(item.id) === STYLE_ID);
    if (style) return { speaker, style };
  }
  fail(`AivisSpeech 中找不到 Style ID ${STYLE_ID}。`);
};

const synthesisSettings = () => ({
  speedScale: INTERVIEW_SPEED,
  intonationScale: 1.0,
  volumeScale: 1.0,
  outputSamplingRate: DEFAULT_MP3_FORMAT.sampleRate,
  outputStereo: false,
});

const synthesize = async (text, endpoint = ENGINE_URL) => {
  const queryUrl = new URL(`${endpoint}/audio_query`);
  queryUrl.searchParams.set('text', text);
  queryUrl.searchParams.set('speaker', String(STYLE_ID));
  const queryResponse = await fetch(queryUrl, { method: 'POST' });
  if (!queryResponse.ok) throw new Error(`audio_query failed: HTTP ${queryResponse.status}`);
  const query = await queryResponse.json();
  const settings = synthesisSettings();
  query.speedScale = settings.speedScale;
  query.intonationScale = settings.intonationScale;
  query.volumeScale = settings.volumeScale;
  query.outputSamplingRate = settings.outputSamplingRate;
  if ('outputStereo' in query) query.outputStereo = settings.outputStereo;

  const synthesisUrl = new URL(`${endpoint}/synthesis`);
  synthesisUrl.searchParams.set('speaker', String(STYLE_ID));
  const response = await fetch(synthesisUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query),
  });
  if (!response.ok) throw new Error(`synthesis failed: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
};

const pad = (value) => String(value).padStart(2, '0');
const { speaker, style } = await findVoice();
const voiceFingerprint = {
  styleId: STYLE_ID,
  speakerUuid: speaker.speaker_uuid ?? '',
  modelVersion: speaker.version ?? '',
};
const taskHash = (text, scope) => createAudioTaskHash({
  scope,
  text,
  voice: voiceFingerprint,
  synthesis: synthesisSettings(),
  format: DEFAULT_MP3_FORMAT,
});

const legacyManifestMatchesConfig = (manifest) => Boolean(
  manifest
  && sameNumber(manifest.voice?.styleId, STYLE_ID)
  && String(manifest.voice?.speakerUuid ?? '') === String(voiceFingerprint.speakerUuid)
  && String(manifest.voice?.modelVersion ?? '') === String(voiceFingerprint.modelVersion)
  && sameNumber(manifest.settings?.speed, INTERVIEW_SPEED)
  && sameNumber(manifest.settings?.intonationScale, 1)
  && (!manifest.engineUrl || manifest.engineUrl === ENGINE_URL)
  && (
    !manifest.format
    || (
      manifest.format.container === DEFAULT_MP3_FORMAT.container
      && sameNumber(manifest.format.sampleRate, DEFAULT_MP3_FORMAT.sampleRate)
      && manifest.format.bitrate === DEFAULT_MP3_FORMAT.bitrate
      && sameNumber(manifest.format.channels, DEFAULT_MP3_FORMAT.channels)
    )
  )
);

const previousAudioRecords = (manifest) => {
  const records = new Map();
  for (const item of Array.isArray(manifest?.interview) ? manifest.interview : []) {
    if (item?.audio) {
      records.set(item.audio, {
        hash: item.audioHash,
        text: item.text || '',
        durationSeconds: item.durationSeconds,
        durationStatus: item.durationStatus,
      });
    }
  }
  for (const item of Array.isArray(manifest?.review) ? manifest.review : []) {
    if (item?.audio) {
      records.set(item.audio, {
        hash: item.audioHash,
        text: item.text || '',
        durationSeconds: item.durationSeconds,
      });
    }
  }
  return records;
};

const preservedDurationFields = (file, reused, type) => {
  if (!reused) return {};
  const previous = previousAudioRecordsCache.get(file);
  if (!Number.isFinite(Number(previous?.durationSeconds))) return {};
  const fields = { durationSeconds: Number(previous.durationSeconds) };
  if (type === 'answer' && previous.durationStatus) fields.durationStatus = previous.durationStatus;
  return fields;
};

console.log(`\nAivisSpeech Interview: ${speaker.name} / ${style.name} / Style ID ${STYLE_ID}`);
console.log(`Speed: interview=${INTERVIEW_SPEED.toFixed(2)}`);
console.log(`Target dates: ${targetDates.length}${generateAll ? ' (ALL)' : ''}`);
console.log(`Force overwrite: ${force ? 'YES' : 'NO'}`);
console.log(`Audio cache: SHA-256 v${AUDIO_CACHE_VERSION}\n`);

let totalGenerated = 0;
let totalSkipped = 0;
let totalMigrated = 0;
let processedDates = 0;
let previousAudioRecordsCache = new Map();

for (const date of targetDates) {
  const contentPath = join(contentDir, `${date}.md`);
  if (!existsSync(contentPath)) continue;
  const source = readFileSync(contentPath, 'utf8');
  const interview = parseInterview(source);
  const review = parseReview(source);
  if (!interview.length && !review.length) {
    console.log(`SKIP ${date}: 没有面试语音内容。`);
    continue;
  }

  const outputDir = join(root, 'public', 'audio', 'japanese', date);
  mkdirSync(outputDir, { recursive: true });
  const manifestPath = join(outputDir, 'interview-manifest.json');
  const previousManifest = readJsonIfExists(manifestPath);
  const previousRecords = previousAudioRecords(previousManifest);
  const reuse = createReuse(root, date, { ...voiceFingerprint, name: speaker.name, style: style.name }, previousManifest);
  previousAudioRecordsCache = previousRecords;
  const legacyConfigMatches = legacyManifestMatchesConfig(previousManifest);

  let questionIndex = 0;
  let answerIndex = 0;
  let reviewIndex = 0;
  let generated = 0;
  let seconds = 0;
  const queue = [];
  const managed = requestedDate && !force && !generateAll && process.env.AIVIS_SESSION_FD
    && process.env.AIVIS_SERIAL !== '1' && ENGINE_URL === DEFAULT_ENGINE_URL && STYLE_ID === DEFAULT_STYLE_ID;

  let skipped = 0;
  let migrated = 0;
  const manifestInterview = [];
  const manifestReview = [];

  console.log(`\n=== ${date} · ${interview.length} interview · ${review.length} review ===`);

  const ensureAudio = async ({ file, path, text, scope }) => {
    const expectedHash = taskHash(text, scope);
    const previous = previousRecords.get(file);
    const legacyMatches = Boolean(
      legacyConfigMatches
      && previous
      && !previous.hash
      && previous.text === text
    );

    // Preserve previously published speech after the switch to engine-default padding.
    const preserved = !force && legacyConfigMatches && previous?.text === text && existsSync(path)
      && previous.hash === createAudioTaskHash({scope, text, voice: voiceFingerprint, format: DEFAULT_MP3_FORMAT,
        synthesis: { ...synthesisSettings(), prePhonemeLength: .10, postPhonemeLength: .12 } });
    if (preserved || isReusableAudio({
      force,
      filePath: path,
      expectedHash,
      previousHash: previous?.hash,
      legacyMatches,
    })) {
      reuse.retained(file,path);
      skipped += 1;
      if (legacyMatches) migrated += 1;
      console.log(`SKIP ${file}${legacyMatches ? '  [cache migrated]' : '  [hash match]'}`);
      return { audioHash: preserved ? previous.hash : expectedHash, reused: true };
    }
    if (await reuse.copy(file, path, text, INTERVIEW_SPEED)) {
      skipped += 1;
      return { audioHash: expectedHash, reused: false };
    }

    console.log(`${existsSync(path) ? 'REGEN' : 'GEN  '} ${file}  ${text}`);
    try {
      if (managed) {
        queue.push({text, path, voice:voiceFingerprint, settings:synthesisSettings()});
      } else {
        encodeMp3(await synthesize(text), path);
        seconds += readFileSync(path).length/12000;
      }
      generated += 1;
      return { audioHash: expectedHash, reused: false };
    } catch (error) {
      fail(`${date}/${file} 生成失败：${error instanceof Error ? error.message : String(error)}`);
    }
  };

  for (const item of interview) {
    const index = item.type === 'question' ? ++questionIndex : ++answerIndex;
    const file = `interview-${item.type}-${pad(index)}.mp3`;
    const path = join(outputDir, file);
    const { audioHash, reused } = await ensureAudio({
      file,
      path,
      text: item.text,
      scope: `interview-${item.type}`,
    });
    manifestInterview.push({
      index,
      type: item.type,
      text: item.text,
      audio: file,
      audioHash,
      ...preservedDurationFields(file, reused, item.type),
    });
  }

  for (const text of review) {
    const index = ++reviewIndex;
    const file = `review-question-${pad(index)}.mp3`;
    const path = join(outputDir, file);
    const { audioHash, reused } = await ensureAudio({
      file,
      path,
      text,
      scope: 'interview-review-question',
    });
    manifestReview.push({
      index,
      text,
      audio: file,
      audioHash,
      ...preservedDurationFields(file, reused, 'review'),
    });
  }

  if (queue.length) {
    const scratch = execFileSync('git',['rev-parse','--path-format=absolute','--git-path','speech-cache/'+date],{encoding:'utf8'}).trim();
    mkdirSync(scratch,{recursive:true,mode:0o700});
    const stats = await renderQueue(queue,synthesize,scratch);
    console.log('AIVIS_COUNT_JSON='+JSON.stringify(stats));
  } else if (process.env.AIVIS_SESSION_FD) {
    console.log('AIVIS_COUNT_JSON='+JSON.stringify({count:generated,seconds}));
  }
  const changed = generated > 0 || migrated > 0 || !previousManifest;
  const manifest = {
    date,
    generatedAt: changed
      ? new Date().toISOString()
      : previousManifest.generatedAt ?? new Date().toISOString(),
    audioCache: {
      version: AUDIO_CACHE_VERSION,
      algorithm: 'sha256',
    },
    engineUrl: ENGINE_URL,
    voice: {
      name: speaker.name,
      style: style.name,
      styleId: STYLE_ID,
      speakerUuid: speaker.speaker_uuid,
      modelVersion: speaker.version,
    },
    format: { ...DEFAULT_MP3_FORMAT },
    settings: { speed: INTERVIEW_SPEED, intonationScale: 1.0 },
    ...(previousManifest?.durationPolicy ? { durationPolicy: previousManifest.durationPolicy } : {}),
    ...(previousManifest?.durationMeasuredAt ? { durationMeasuredAt: previousManifest.durationMeasuredAt } : {}),
    interview: manifestInterview,
    review: manifestReview,
  };
  annotateAudioFileVersions(manifest, join(root, 'public', 'audio', 'japanese'));
  reuse.attach(manifest);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`完成 ${date}：生成/更新 ${generated} 个，跳过 ${skipped} 个，迁移 hash ${migrated} 个。`);
  totalGenerated += generated;
  totalSkipped += skipped;
  totalMigrated += migrated;
  processedDates += 1;
}

console.log('\n========================================');
console.log(`全部完成：${processedDates}/${targetDates.length} 天`);
console.log(`生成/更新：${totalGenerated} 个 MP3`);
console.log(`跳过：${totalSkipped} 个 MP3`);
console.log(`迁移 hash：${totalMigrated} 个 MP3`);
console.log(`Voice: ${speaker.name} / ${style.name} / ${STYLE_ID}`);
console.log(`Speed: ${INTERVIEW_SPEED.toFixed(2)}`);
console.log('========================================\n');
// Refresh later review references if a source recording was regenerated.
synchronizeAudioFileVersions(join(root, 'public', 'audio', 'japanese'));
