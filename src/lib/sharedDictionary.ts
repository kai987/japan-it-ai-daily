import {createVocabularyClient,referenceKey,dictionaryLink} from '../vendor/jlpt-vocab/client.mjs';
import type {Snapshot,Entry,Pair} from '../vendor/jlpt-vocab/client.mjs';
import {reviewAddLink,reviewHomeLink} from '../vendor/jlpt-vocab/handoff.mjs';
import type {Reference} from '../vendor/jlpt-vocab/handoff.mjs';
import {resolveLexical,applicableSenses} from '../vendor/jlpt-vocab/lexical.mjs';
import type {LookupContext,LexicalCandidate,Extension,ContextReview} from '../vendor/jlpt-vocab/lexical.mjs';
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
function showEntry(panel:HTMLElement,e:Entry,locale:string,day:string,form:string,reading:string,ref:Reference,association?:LexicalCandidate,reviewed?:ContextReview){
 const ja=locale==='ja';
 panel.replaceChildren();
 put(panel,'strong',(e.forms.length?e.forms:e.readings).join('・')+'（'+e.readings.join('・')+'）');
 put(panel,'p','JMdict #'+e.id+' · '+day);
 if(association){const note=put(panel,'p',ja?'原形・語形の関連候補（完全一致ではありません）':'原形关联候选（不是精确匹配）');note.dataset.lexicalAssociation=association.relation;const r=association.readingEvidence;if(r)put(panel,'p',(ja?'教材の読み：':'原教材读音：')+r.originalReading+' · '+(ja?'原形の読み：':'原形读音：')+r.lemmaReading+' · JMdict: '+r.dictionaryReading);}
 if(reviewed){const note=put(panel,'p',(ja?'確認済みの教材文脈に対応する候補：':'已审核教材语境候选：')+reviewed.reason);note.dataset.contextReview=String(reviewed.selectedId);}
 if(e.levels?.length)put(panel,'p',(ja?'参考レベル（非公式）：':'参考等级（非官方）：')+e.levels.map(x=>x.level).join(' / '));
 const supported=association?.supportSenseIds??reviewed?.supportedPairs.find(p=>p.form===form&&p.reading===reading)?.supportSenseIds;
 const compatible=applicableSenses(e,{form,reading}).filter(s=>!supported||supported.includes(s.id));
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
 const add=document.createElement('a');add.href=reviewAddLink(ref,'it-daily');add.target='_blank';add.rel='noopener noreferrer';add.dataset.reviewHandoff='';add.textContent=association?(ja?'辞書の原形を共通復習へ（確認）':'加入原形统一复习（确认）'):(ja?'共通復習に追加（確認画面）':'加入统一复习（确认）');links.append(add);
 links.append(document.createTextNode(' · '));const home=document.createElement('a');home.href=reviewHomeLink();home.target='_blank';home.rel='noopener noreferrer';home.dataset.reviewHome='';home.textContent=ja?'共通復習を開く':'打开统一复习';links.append(home);
}
function showExtension(panel:HTMLElement,extension:Extension,ja:boolean){
 panel.replaceChildren();const box=document.createElement('div');box.dataset.lexicalExtension=extension.id;panel.append(box);
 put(box,'strong',extension.word+'（'+extension.reading+'）');
 put(box,'p',extension.verified?(ja?'独立した表現・用語（JMdict 全体語の一致ではありません）':'独立扩展表达（不是 JMdict 整词匹配）'):(ja?'構成語の証拠を再確認してください':'组件证据有变化，待复核'));
 put(box,'p',extension.id+' · '+extension.note);
 if(extension.lemmaReading!==extension.reading)put(box,'p',(ja?'原形の読み候補：':'完整原形读音候选：')+extension.lemmaReading);
 for(const component of extension.components){
  const line=put(box,'p',component.form+'（'+component.reading+'） · '+(component.verified?'JMdict':'要复核')+' ');
  for(const c of component.candidates){const a=document.createElement('a');a.href=dictionaryLink({entryId:c.id});a.target='_blank';a.rel='noopener noreferrer';a.textContent='#'+c.id;line.append(a,document.createTextNode(' '))}
 }
 if(extension.excludedIds.length)put(box,'p',(ja?'同音異義・統合禁止：':'同音异义，不得合并：')+extension.excludedIds.map(id=>'#'+id).join(' / '));
 put(box,'small',ja?'元の教材の説明と学習記録を保持します。構成語への自動登録は行いません。':'保留原教材释义与记录，不将整词自动添加为组成词汇的复习卡片。');
}
async function openPanel(root:HTMLElement){
 const panel=root.querySelector<HTMLElement>('[data-dictionary-content]');if(!panel)return;
 const ja=root.dataset.locale==='ja',locale=root.dataset.locale??'zh',word=root.dataset.word??'',reading=root.dataset.reading??'';
 root.dataset.dictionaryState='loading';panel.replaceChildren();put(panel,'p',ja?'辞書を読み込み中…':'正在查询词库…');
 try{
  const context:LookupContext={};
  if(root.dataset.readingRole==='lemma'||root.dataset.readingRole==='surface')context.readingRole=root.dataset.readingRole;
  if(root.dataset.surfaceForm)context.surfaceForm=root.dataset.surfaceForm;
  if(root.dataset.occurrence)context.occurrence=JSON.parse(root.dataset.occurrence);
  const s=await snapshot(),resolved=await resolveLexical(s,{word,reading},context),result=resolved.exact;
  if(resolved.extension){
   showExtension(panel,resolved.extension,ja);root.dataset.dictionaryState='done';return
  }
  if(resolved.status==='missing'){
   panel.replaceChildren();put(panel,'p',ja?'完全一致・関連候補なし。教材の内容はそのまま使用できます。':'未找到精确词条或有证据的关联候选；原教材仍可使用。');
   root.dataset.dictionaryState='done';return
  }
  async function select(id:number,pair:Pair,association?:LexicalCandidate,reviewed?:ContextReview){
   panel!.replaceChildren();put(panel!,'p',ja?'語義を読み込み中…':'正在加载义项…');
   try{const entry=await s.getEntry(id);if(!entry||!entry.pairs.some(x=>referenceKey(id,x.form,x.reading)===referenceKey(id,pair.form,pair.reading)))throw Error('Dictionary pair changed');
    const ref=await s.makeReference(id,pair.form,pair.reading);
    showEntry(panel!,entry,locale,s.metadata.created,pair.form,pair.reading,ref,association,reviewed);root.dataset.dictionaryState='done';
   }catch{session=undefined;panel!.replaceChildren();put(panel!,'p',ja?'辞書を取得できません。教材は変更されません。':'词库暂时无法获取，原教材不受影响。');button(panel!,ja?'再試行':'重试',()=>void openPanel(root));root.dataset.dictionaryState='error'}
  }
  if(resolved.candidates.length){
   if(resolved.candidates.length===1){const c=resolved.candidates[0];await select(c.id,c,c);return}
   panel.replaceChildren();put(panel,'p',ja?'関連候補が複数あります。確認してください。':'多个原形关联候选，请选择。');
   for(const c of resolved.candidates.slice(0,30))button(panel,c.form+'（'+c.reading+'） #'+c.id+' · '+c.relation,()=>void select(c.id,c,c));
   root.dataset.dictionaryState='done';return
  }
  if(result.status==='matched'&&result.candidates[0].pairs.length===1){const c=result.candidates[0];await select(c.id,c.pairs[0]);return}
  panel.replaceChildren();put(panel,'p',ja?'候補が複数あります。文脈に合う項目を選択してください。':'存在多个候选，请结合语境选择；不会自动指定词义。');
  const reviewed=resolved.reviewed;
  if(reviewed){const note=put(panel,'p',(ja?'確認済み教材文脈の候補：':'已审核教材语境候选：')+'#'+reviewed.selectedId+' · '+reviewed.reason);note.dataset.contextReview=String(reviewed.selectedId)}
  const candidates=result.candidates.flatMap(c=>c.pairs.map(p=>({c,p}))).sort((a,b)=>Number(b.c.id===reviewed?.selectedId)-Number(a.c.id===reviewed?.selectedId));
  for(const {c,p} of candidates.slice(0,30)){
   const rec=c.id===reviewed?.selectedId&&reviewed.supportedPairs.some(x=>x.form===p.form&&x.reading===p.reading)?reviewed:undefined;
   button(panel,p.form+'（'+p.reading+'） #'+c.id+(rec?(ja?' · 文脈候補':' · 语境候选'):''),()=>void select(c.id,p,undefined,rec));
  }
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
