import {createVocabularyClient,referenceKey,dictionaryLink} from '../vendor/jlpt-vocab/client.mjs';
import type {Snapshot,Entry,Candidate} from '../vendor/jlpt-vocab/client.mjs';
import {reviewAddLink,reviewHomeLink} from '../vendor/jlpt-vocab/handoff.mjs';
import type {Reference} from '../vendor/jlpt-vocab/handoff.mjs';
let session:Promise<Snapshot>|undefined;
const client=createVocabularyClient();
function snapshot(){
 return session??=client.openSnapshot().catch(e=>{session=undefined;throw e});
}
function put(parent:HTMLElement,tag:string,text:string){
 const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
}
function button(parent:HTMLElement,label:string,action:()=>void){
 const b=document.createElement('button');b.type='button';b.className='dictionary-action';b.textContent=label;b.addEventListener('click',action);parent.append(b);return b;
}
function showEntry(panel:HTMLElement,e:Entry,locale:string,day:string,form:string,reading:string,ref:Reference){
 const ja=locale==='ja';
 panel.replaceChildren();
 put(panel,'strong',(e.forms.length?e.forms:e.readings).join('・')+'（'+e.readings.join('・')+'）');
 put(panel,'p','JMdict #'+e.id+' · '+day);
 if(e.levels?.length)put(panel,'p',(ja?'参考レベル（非公式）：':'参考等级（非官方）：')+e.levels.map(x=>x.level).join(' / '));
 const compatible=e.senses.filter(s=>['stagk','stagr'].every(type=>{const allowed=s.restrictions.filter(r=>r.type===type);return !allowed.length||allowed.some(r=>r.value===(type==='stagk'?form:reading))}));
 for(const s of compatible.slice(0,10)){
  const block=document.createElement('div');block.className='dictionary-sense';panel.append(block);
  put(block,'small','Sense '+s.id+' · '+s.pos.join(' / '));
  const tr=e.translations?.filter(t=>t.master_sense===s.id).flatMap(t=>t.glosses.map(g=>g.text))??[];
  if(tr.length)put(block,'p','中文（未审校）：'+tr.join('；'));
  if(s.glosses.length)put(block,'p',s.glosses.map(g=>g.lang+': '+g.text).join('；'));
  for(const ex of (e.examples??[]).filter(x=>x.sense===s.id).slice(0,2)){
   put(block,'p',ex.ja+' — '+ex.en+' ['+ex.source_type+':'+ex.source_id+']');
  }
 }
 if(!compatible.length)put(panel,'p',ja?'この表記・読みの制限を確認してください。':'该表记和读音的义项限制需要核对。');
 if(compatible.length>10)put(panel,'small',ja?'先頭10語義を表示。':'仅显示前10个适用义项。');
 const a=document.createElement('a');a.href=dictionaryLink({entryId:e.id});a.target='_blank';a.rel='noopener noreferrer';a.textContent=ja?'辞書サイトを開く':'打开完整词库';panel.append(a);
 const links=put(panel,'p','');
 const add=document.createElement('a');add.href=reviewAddLink(ref,'it-daily');add.target='_blank';add.rel='noopener noreferrer';add.dataset.reviewHandoff='';add.textContent=ja?'共通復習に追加（確認画面）':'加入统一复习（确认）';links.append(add);
 links.append(document.createTextNode(' · '));const home=document.createElement('a');home.href=reviewHomeLink();home.target='_blank';home.rel='noopener noreferrer';home.dataset.reviewHome='';home.textContent=ja?'共通復習を開く':'打开统一复习';links.append(home);
}
async function openPanel(root:HTMLElement){
 const panel=root.querySelector<HTMLElement>('[data-dictionary-content]');if(!panel)return;
 const ja=root.dataset.locale==='ja',locale=root.dataset.locale??'zh',word=root.dataset.word??'',reading=root.dataset.reading??'';
 root.dataset.dictionaryState='loading';panel.replaceChildren();put(panel,'p',ja?'辞書を読み込み中…':'正在查询词库…');
 try{
  const s=await snapshot(),result=await s.lookup({word,reading});
  if(result.status==='missing'){
   panel.replaceChildren();
   put(panel,'p',ja?'完全一致なし。教材の内容はそのまま使用できます。':'未找到完全一致词条；教材内容仍然有效，专业术语或读音需另行核查。');
   root.dataset.dictionaryState='done';return
  }
  async function select(c:Candidate,pair:{form:string;reading:string}){
   panel!.replaceChildren();put(panel!,'p',ja?'語義を読み込み中…':'正在加载义项…');
   try{const entry=await s.getEntry(c.id);if(!entry||!entry.pairs.some(x=>referenceKey(c.id,x.form,x.reading)===referenceKey(c.id,pair.form,pair.reading)))throw Error('Dictionary pair changed');
    const ref=await s.makeReference(c.id,pair.form,pair.reading);
    showEntry(panel!,entry,locale,s.metadata.created,pair.form,pair.reading,ref);root.dataset.dictionaryState='done';
   }catch{session=undefined;panel!.replaceChildren();put(panel!,'p',ja?'辞書を取得できません。教材は変更されません。':'词库暂时无法获取，原教材不受影响。');button(panel!,ja?'再試行':'重试',()=>void openPanel(root));root.dataset.dictionaryState='error'}
  }
  if(result.status==='matched'&&result.candidates[0].pairs.length===1){const c=result.candidates[0];await select(c,c.pairs[0]);return}
  panel.replaceChildren();put(panel,'p',ja?'候補が複数あります。文脈に合う項目を選択してください。':'存在多个候选，请结合语境选择；不会自动指定词义。');
  const candidates=result.candidates.flatMap(c=>c.pairs.map(p=>({c,p})));
  for(const {c,p} of candidates.slice(0,30))button(panel,p.form+'（'+p.reading+'） #'+c.id,()=>void select(c,p));
  if(candidates.length>30)put(panel,'small',ja?'先頭30候補のみ表示。':'显示前30个候选，请在完整词库中进一步查找。');
  root.dataset.dictionaryState='done';
 }catch{session=undefined;panel.replaceChildren();put(panel,'p',ja?'辞書は一時的に利用できません。教材はそのまま表示しています。':'词库暂时不可用，原教材仍可使用。');button(panel,ja?'再試行':'重试',()=>void openPanel(root));root.dataset.dictionaryState='error'}
}
export function mountDictionarySupplements(root:ParentNode){
 for(const el of root.querySelectorAll<HTMLDetailsElement>('[data-shared-dictionary]')){
  if(el.dataset.dictionaryBound)continue;
  el.dataset.dictionaryBound='true';
  el.addEventListener('toggle',()=>{if(el.open&&!el.dataset.dictionaryState)void openPanel(el)});
  if(el.open)void openPanel(el);
 }
}
