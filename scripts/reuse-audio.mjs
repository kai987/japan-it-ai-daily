import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { compatible, dailyHistory, library } from './speech-library.mjs';
import { digest, JLPT, validJlptPath } from './jlpt-catalog.mjs';
import { sourceUrl } from '../src/lib/recordingSource.mjs';
import { verifyReleaseMp3 } from './audio-cache.mjs';

export function encodeMp3(wav, path) {
  const bytes = execFileSync('ffmpeg', ['-nostdin','-loglevel','error','-i','pipe:0','-map_metadata','-1',
    '-ac','1','-ar','44100','-c:a','libmp3lame','-b:a','96k','-id3v2_version','0','-write_xing','0',
    '-f','mp3','pipe:1'], {input:wav, maxBuffer:16*1024*1024, timeout:60000});
  persist(path,bytes);
}
function persist(path, bytes) {
  verifyReleaseMp3(bytes, path);
  const temp = path + '.' + process.pid + '.partial';
  writeFileSync(temp, bytes, {flag:'wx'});
  renameSync(temp, path);
}

// The local MP3 is required for Git recovery, version and duration checks.
// Publication uses its verified source instead of uploading two more R2 keys.
export function createReuse(root,date,voice,previous) {
  const dir=join(root,'public/audio/japanese');
  const find=library({daily:()=>dailyHistory(dir,date)});
  const links={};
  const old = new Map();
  for (const field of ['word','example','audio']) {
    for (const row of [...previous?.items??[],...previous?.grammar??[],...previous?.interview??[],...previous?.review??[]]) {
      if(!row.audioDate && row[field]) old.set(row[field],row[field+'Sha256']);
    }
  }
  return {
    retained(file,path) {
      const hash=old.get(file);
      if(hash && digest(readFileSync(path))!==hash) throw Error('Existing recording changed: '+file);
      const key=date+'/'+file;
      if(previous?.reuse?.[key]) links[key]=sourceUrl(previous,date,file,hash);
    },
    async copy(file,path,text,speed) {
      if(speed!==1 || !compatible(voice,voice.modelVersion)) return false;
      const found=await find(text);
      if(!found) return false;
      persist(path,found.bytes);
      links[date+'/'+file]=found.url;
      console.log('REUSE '+found.provider+' '+file+' '+found.sha256);
      return true;
    },
    attach(manifest) {
      for(const row of [...manifest.items??[],...manifest.grammar??[]]) {
        if(!row.audioDate)continue;
        const source=JSON.parse(readFileSync(join(dir,row.audioDate,'manifest.json')));
        for(const field of ['word','example']) {
          const file=row[field], key=row.audioDate+'/'+file;
          if(file && source.reuse?.[key])links[key]=sourceUrl(source,row.audioDate,file,row[field+'Sha256']);
        }
      }
      if(Object.keys(links).length) manifest.reuse=Object.fromEntries(Object.entries(links).sort(([a],[b])=>a.localeCompare(b)));
    },
  };
}
export function checkedSource(manifest,date,file,sha,text) {
  const url=sourceUrl(manifest,date,file,sha);
  if(url?.startsWith(JLPT) && !validJlptPath(text,url.slice(JLPT.length),sha)) throw Error('JLPT utterance mismatch');
  return url;
}
export function publicationLinks(dir) {
  const links=new Map();
  for(const name of ['manifest.json','interview-manifest.json']) {
    const path=join(dir,name);
    if(!existsSync(path))continue;
    const m=JSON.parse(readFileSync(path));
    if(!m.reuse)continue;
    for(const row of [...m.items??[],...m.grammar??[],...m.interview??[],...m.review??[]]) {
      if(row.audioDate)continue;
      for(const [field,text] of [['audio',row.text],['word',row.reading||row.term],['example',row.exampleJa]]) {
        if(!row[field])continue;
        const dest=checkedSource(m,m.date,row[field],row[field+'Sha256'],text);
        if(dest)links.set(row[field],{url:dest,sha256:row[field+'Sha256']});
      }
    }
  }
  return links;
}
