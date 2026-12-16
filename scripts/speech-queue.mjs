import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeMp3 } from './reuse-audio.mjs';
import { verifyReleaseMp3 } from './audio-cache.mjs';

const primary = 'http://127.0.0.1:10101';
const hash = data => createHash('sha256').update(data).digest('hex');

async function withEngines(pending, work) {
  const fd = Number(process.env.AIVIS_SESSION_FD);
  if (!Number.isInteger(fd) || fd < 3 || pending.length < 2) return work([primary]);
  const lengths = pending.map(j => j.text.length);
  const child = spawn('python3', ['-B', fileURLToPath(new URL('speech_pool.py', import.meta.url)),
    String(lengths.length), String(lengths.reduce((a,b)=>a+b,0)), String(Math.max(...lengths))],
    {stdio:['pipe','pipe','inherit',fd]});
  const ended = new Promise(resolve => {
    child.once('error', () => resolve(false));
    child.once('close', code => resolve(code === 0));
  });
  try {
    let line = '';
    for await (const chunk of child.stdout) {
      line += chunk.toString();
      if (line.includes('\n')) break;
    }
    if (!line) throw Error('Engine selection failed before synthesis');
    const urls = JSON.parse(line);
    if (urls[0] !== primary || urls.length > 4 || !urls.every(u=>/^http:\/\/127\.0\.0\.1:\d+$/.test(u))) throw Error('Unexpected engine');
    return await work(urls);
  } finally {
    child.stdin.end();
    if (!(await ended)) throw Error('Engine session did not finish normally');
  }
}

// The caller resolves existing files and provider reuse before adding work.
// Hash the complete voice/utterance profile independently of the output role.
export async function renderQueue(items, synthesize, cacheDir) {
  const byKey = new Map();
  for (const item of items) {
    const key = hash(JSON.stringify([item.voice,item.settings,item.text]));
    if (!byKey.has(key)) byKey.set(key,{...item,key,targets:[]});
    byKey.get(key).targets.push(item.path);
  }
  const pending = [];
  function materialize(job, bytes) {
    verifyReleaseMp3(bytes,job.key);
    for (const target of job.targets) {
      const temp = target+'.'+process.pid+'.pending';
      writeFileSync(temp, bytes, {flag:'wx'});
      renameSync(temp,target);
    }
  }
  for (const job of byKey.values()) {
    job.cache = join(cacheDir,job.key+'.mp3');
    const proof = job.cache+'.sha256';
    if (!existsSync(proof)) { pending.push(job); continue; }
    const bytes = readFileSync(job.cache);
    if (hash(bytes) !== readFileSync(proof,'utf8')) throw Error('Invalid resumed speech digest');
    materialize(job,bytes);
  }
  const stats = {count:pending.length, seconds:0, restored:byKey.size-pending.length};
  if (!pending.length) return stats;
  await withEngines(pending,async urls=>{
    if (urls.length>1) pending.sort((a,b)=>b.text.length-a.text.length);
    let error;
    const next = async url => {
      while (pending.length && !error) {
        const job=pending.shift();
        try {
          encodeMp3(await synthesize(job.text,url),job.cache);
          const bytes = readFileSync(job.cache);
          const temp = job.cache + '.' + process.pid + '.hash';
          writeFileSync(temp,hash(bytes),{flag:'wx'});
          renameSync(temp,job.cache+'.sha256');
          stats.seconds += bytes.length/12000;
          materialize(job,bytes);
        } catch(e) {error??=e;}
      }
    };
    await Promise.all(urls.map(next));
    if(error) throw error;
  });
  return stats;
}
