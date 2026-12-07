/** Advisory-only validation of IT Daily authored vocabulary against the shared dictionary. */
import {createVocabularyClient} from '../src/vendor/jlpt-vocab/client.mjs';
import {resolveLexical,LEXICAL_VERSION} from '../src/vendor/jlpt-vocab/lexical.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {pathToFileURL} from 'node:url';

export function makeClient(directory){
 if(!directory)return createVocabularyClient();
 const root=resolve(directory);
 return createVocabularyClient({baseUrl:'https://local-catalog.invalid/',fetchImpl:async input=>{
  const url=new URL(String(input));if(url.origin!=='https://local-catalog.invalid'||!url.pathname.startsWith('/data/'))throw Error('Unexpected catalog URL');
  const file=resolve(root,url.pathname.slice('/data/'.length));const rel=relative(root,file);
  if(!rel||rel.startsWith('..')||!file.endsWith('.json'))throw Error('Unsafe catalog path');
  try{return new Response(await readFile(file))}catch(e){if(e.code==='ENOENT')return new Response('',{status:404});throw e}
 }});
}
export async function auditCards(cards,snapshot,date){
 if(!Array.isArray(cards)||cards.length>5000)throw Error('Invalid audit card list');
 const items=[];
 for(let i=0;i<cards.length;i+=200){
  const batch=cards.slice(i,i+200);
  const queries=batch.map(c=>({word:c.term??c.word,reading:c.reading??''}));
  const results=await snapshot.lookupMany(queries);
  for(let j=0;j<batch.length;j++){
   const c=batch[j],q=queries[j],r=results[j],expected=c.level??c.jlpt??null;
   let status=r.status,formCandidates=[];
   if(r.status==='missing'&&q.reading){const f=await snapshot.lookup({word:q.word});formCandidates=f.candidates.map(x=>({id:x.id,readings:[...new Set(x.pairs.map(p=>p.reading))]}));if(f.status!=='missing')status='reading-review'}
   const context=c.form?{readingRole:'surface',surfaceForm:c.form}:{readingRole:'lemma',...(date&&c.identity&&c.exampleJa?{occurrence:{project:'it-daily',date,scope:c.studyKind==='review'?'review':'new',id:c.identity,example:c.exampleJa}}:{})};
   const resolution=await resolveLexical(snapshot,q,context);
   const tag=r.status==='matched'?r.candidates[0].level:null;
   const comparable=expected&&['N1','N2','N3','N4','N5','N5/N4'].includes(expected);
   const levelStatus=!comparable?'not-comparable':!tag?'unknown':(expected===tag||expected==='N5/N4'&&['N4','N5'].includes(tag))?'agree':'different';
   // Never assign an exam level or rewrite an inflected form from a general dictionary candidate.
   items.push({occurrenceId:c.identity??c.id??null,word:q.word,reading:q.reading,observedForm:c.form??null,expectedLevel:expected,
    status,candidateIds:r.candidates.map(x=>x.id),formCandidates,communityLevel:tag,levelStatus,
    lexicalResolution:{version:LEXICAL_VERSION,status:resolution.status,candidates:resolution.candidates,extension:resolution.extension??null,reviewed:resolution.reviewed??null},
    studyKind:c.studyKind??null,firstIntroducedDate:c.firstIntroducedDate??null,
    reportFrequency:c.reportFrequency??null,
    recommendation:status==='matched'&&q.reading&&r.candidates[0].pairs.length===1?(c.studyKind==='review'?'review-contextual-existing':c.studyKind==='new'?'new-candidate-check-context':'candidate-check-context'):'manual-review',
    sourceSnapshot:snapshot.metadata.snapshot,sourceVersion:snapshot.metadata.version});
  }
 }
 const counts={},lexicalCounts={};for(const i of items){counts[i.status]=(counts[i.status]??0)+1;const k=i.lexicalResolution.status;lexicalCounts[k]=(lexicalCounts[k]??0)+1;}
 return {schema:1,kind:'it-daily-advisory',catalog:{snapshot:snapshot.metadata.snapshot,version:snapshot.metadata.version,created:snapshot.metadata.created,license:snapshot.metadata.license,credits:snapshot.metadata.credits},counts,lexicalCounts,items,limitations:'Original exact audit is preserved; lexicalResolution adds separate POS, reading, extension and context candidates; original lexical identity, sense, report frequency, level and review policy remain authoritative. Missing is not necessarily incorrect; technical terms are valid outside JMdict. No publication or content mutation.'};
}
async function main(){
 const args=process.argv.slice(2),opts={};
 for(let i=0;i<args.length;i+=2){if(!['--date','--candidates','--catalog-dir','--output'].includes(args[i])||!args[i+1])throw Error('Usage: node scripts/dictionary-audit.mjs [--date YYYY-MM-DD | --candidates file.json] [--catalog-dir data] [--output /tmp/audit.json]');opts[args[i]]=args[i+1]}
 if(opts['--date']&&opts['--candidates'])throw Error('Choose date or candidates');
 let cards,selectedDate;
 if(opts['--candidates'])cards=JSON.parse(await readFile(opts['--candidates'],'utf8'));
 else{const {getStudyArchive,getStudyDay}=await import('./learning-review.mjs');selectedDate=opts['--date']??getStudyArchive().lastDate;const day=getStudyDay(selectedDate,'zh');cards=[...day.vocabulary,...day.reviewVocabulary,...day.readingVocabulary]}
 const result=await auditCards(cards,await makeClient(opts['--catalog-dir']).openSnapshot(),selectedDate);
 const text=JSON.stringify(result,null,2)+'\n';
 if(opts['--output'])await writeFile(opts['--output'],text,{flag:'wx'});else process.stdout.write(text);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error('Advisory audit unavailable:',e.message);process.exitCode=1});
