import {createVocabularyClient,referenceKey,dictionaryLink} from '../vendor/jlpt-vocab/client.mjs';
import type {Snapshot,Entry,JapaneseDefinition,Pair} from '../vendor/jlpt-vocab/client.mjs';
import {reviewAddLink,reviewHomeLink} from '../vendor/jlpt-vocab/handoff.mjs';
import type {Reference} from '../vendor/jlpt-vocab/handoff.mjs';
import {resolveLexical,applicableSenses} from '../vendor/jlpt-vocab/lexical.mjs';
import type {LookupContext,LexicalCandidate,Extension,ContextReview} from '../vendor/jlpt-vocab/lexical.mjs';
import {japaneseReferences,readDictionaryLanguage,saveDictionaryLanguage,sensePresentation,type DefinitionLanguage} from './dictionaryPresentation';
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
function sourceLink(parent:HTMLElement,url:string,label:string){
 const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;parent.append(a);return a;
}
function japaneseText(parent:HTMLElement,d:JapaneseDefinition,entry:Entry,ja:boolean){
 const box=put(parent,'div','');box.className='dictionary-japanese';box.dataset.japaneseDefinition=d.key;
 put(box,'p',d.text).lang='ja';
 const kind=d.status==='reference'?(ja?'出典の参考説明・語義未対応':'来源参考 · 未对齐义项'):d.status==='candidate'?(ja?'対応候補・語義未確認':'候选关联 · 待确认义项'):d.status==='supplement'?(d.method==='ai_assisted'?(ja?'AI 補助の学習用説明':'AI 辅助补充'):(ja?'学習用の補足説明':'学习补充')):(ja?'人による確認済み説明':'人工审校释义');
 const review=d.reviewStatus==='reviewed'?(ja?'確認済み：':'已审校：')+d.reviewer+' · '+d.reviewDate:(ja?'未確認':'未审校');
 const line=put(box,'small',kind+' · '+review+' · '),source=entry.japaneseSources?.find(s=>s.id===d.source);
 if(source)sourceLink(line,source.url,source.name);else line.append(document.createTextNode(d.source));
 line.append(document.createTextNode(' · '+d.sourceEntry+' / '+d.sourceSense));
 for(const example of d.examples.slice(0,2)){
  const p=put(box,'p',(d.status==='supplement'?(ja?'補足例文：':'补充例句：'):(ja?'出典の例文：':'来源例句：'))+example);p.lang='ja';p.className='dictionary-source-example';
 }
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
 let language=readDictionaryLanguage();
 const controls=put(panel,'div','');controls.className='dictionary-language';controls.setAttribute('role','group');controls.setAttribute('aria-label',ja?'語義の言語':'释义语言');
 const languageButtons=new Map<DefinitionLanguage,HTMLButtonElement>();
 const content=put(panel,'div','');
 function renderDefinitions(){
  content.replaceChildren();for(const [value,b] of languageButtons)b.setAttribute('aria-pressed',String(value===language));
  if(language==='ja'&&e.japaneseStatus!=='available'){
   const reason=e.japaneseStatus==='error'?(ja?'日本語資料を読み込めませんでした':'日语资料暂时加载失败'):e.japaneseStatus==='unsupported'?(ja?'現在の辞書版には日本語説明がありません':'当前词库版本暂不提供日语释义'):(ja?'日本語説明は未収録です':'尚未收录日语释义');
   const notice=put(content,'p',reason+(ja?'。利用可能な中国語または原文を表示します。':'，显示可用的中文或原文。'));notice.dataset.japaneseStatus=e.japaneseStatus??'unsupported';
   if(e.japaneseStatus==='error')button(content,ja?'日本語資料を再試行':'重试日语资料',()=>{const root=panel.closest<HTMLElement>('[data-shared-dictionary]');if(root){session=undefined;void openPanel(root)}});
  }
  for(const s of compatible.slice(0,10)){
   const block=put(content,'div','');block.className='dictionary-sense';
   put(block,'small','Sense '+s.id+' · '+s.pos.join(' / '));
   const value=sensePresentation(e,s,{form,reading},language),definition=put(block,'div','');definition.dataset.definitionLanguage=value.language;
   const fallback=language==='ja'?(ja?'対応する日本語説明なし。表示言語：':'暂无对齐的日语释义，显示'):language==='zh'?(ja?'中国語説明なし。表示言語：':'暂无中文释义，显示'):'';
   if(value.language==='ja'){
    put(definition,'small','日本語');for(const d of value.definitions)japaneseText(definition,d,e,ja);
   }else if(value.language==='zh'){
    put(definition,'small',(language==='ja'?fallback:'')+(ja?'中文・未確認':'中文 · 源译文未审校'));put(definition,'p',value.texts.join('；'));
   }else if(value.language==='en'||value.language==='original'){
    put(definition,'small',fallback+(value.language==='en'?'English（原文）':'原文'));put(definition,'p',value.glosses.map(g=>g.lang+': '+g.text).join('；'));
   }else put(definition,'p',ja?'表示できる語義説明がありません。':'该义项暂无可显示的释义。');
   for(const ex of (e.examples??[]).filter(x=>x.sense===s.id).slice(0,2))put(block,'p',ex.ja+' — '+ex.en+' ['+ex.source_type+':'+ex.source_id+']');
  }
  const references=language==='ja'?japaneseReferences(e,{form,reading},supported):[];
  for(const status of ['reference','candidate'] as const){
   const rows=references.filter(d=>d.status===status);if(!rows.length)continue;
   const group=put(content,'section','');group.className='dictionary-source-references';group.dataset.japaneseReferences=status;
   put(group,'h4',status==='reference'?(ja?'日本語の出典参考（語義未対応）':'日语来源参考（未对齐义项）'):(ja?'日本語の対応候補（語義未確認）':'日语来源候选（待确认义项）'));
   for(const d of rows.slice(0,12))japaneseText(group,d,e,ja);
   if(rows.length>12)put(group,'small',ja?'先頭12件を表示。残りは辞書サイトで確認できます。':'显示前12条来源资料，更多请查看完整词库。');
  }
 }
 for(const [value,label] of [['ja','日本語'],['zh','中文'],['en','English / 原文']] as const){
  const b=button(controls,label,()=>{language=value;saveDictionaryLanguage(value);renderDefinitions()});b.className='dictionary-language-choice';languageButtons.set(value,b);
 }
 renderDefinitions();
 if(!compatible.length)put(panel,'p',ja?'この表記・読みの制限を確認してください。':'该表记和读音的义项限制需要核对。');
 if(compatible.length>10)put(panel,'small',ja?'先頭10語義を表示。':'仅显示前10个适用义项。');
 if(e.japaneseSources?.length){
  const credits=put(panel,'details','');credits.className='dictionary-source-credits';put(credits,'summary',ja?'日本語資料の出典とライセンス':'日语资料来源与许可');
  for(const source of e.japaneseSources){
   const item=put(credits,'section',''),title=put(item,'p','');sourceLink(title,source.url,source.name);title.append(document.createTextNode(' · '+source.version+' · '));sourceLink(title,source.licenseUrl,source.license);
   put(item,'p',source.attribution);put(item,'p',source.modifications);const details=put(item,'details','');put(details,'summary',ja?'ライセンス原文':'许可原文');put(details,'p',source.licenseText).className='dictionary-license';
  }
 }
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
   try{const entry=await s.getEntry(id,{japanese:true});if(!entry||!entry.pairs.some(x=>referenceKey(id,x.form,x.reading)===referenceKey(id,pair.form,pair.reading)))throw Error('Dictionary pair changed');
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
