import {test,expect} from 'vitest'
import {dictionarySenseGroups,japaneseLearningForSense,japaneseReferences,sensePresentation} from '../src/lib/dictionaryPresentation.ts'
import type {Entry} from '../src/vendor/jlpt-vocab/client.mjs'
import {japaneseCatalog} from './japanese-dictionary-fixture.ts'

test('dictionary language fallback and exact scope never promote source candidates into aligned senses',async()=>{
 const {entry,pair,other}=await japaneseCatalog(),sense=entry.senses[0]
 const ja=sensePresentation(entry,sense,pair,'ja')
 expect(ja.language).toBe('ja');if(ja.language==='ja')expect(ja.definitions.map(d=>d.status)).toEqual(['supplement'])
 expect(sensePresentation(entry,sense,pair,'zh').language).toBe('zh')
 expect(sensePresentation(entry,sense,pair,'en').language).toBe('en')
 const noAligned={...entry,japaneseDefinitions:entry.japaneseDefinitions!.filter(d=>d.status!=='supplement')}
 expect(sensePresentation(noAligned,sense,pair,'ja').language).toBe('zh')
 expect(sensePresentation({...noAligned,translations:[]},sense,pair,'ja').language).toBe('en')
 expect(sensePresentation(entry,entry.senses[1],pair,'ja').language).toBe('missing')
 expect(sensePresentation(entry,sense,other,'ja').language).toBe('missing')
 expect(sensePresentation(entry,sense,{form:pair.form,reading:'wrong'},'ja').language).toBe('missing')
 expect(japaneseReferences(entry,pair).map(d=>d.status)).toEqual(['candidate','reference'])
 expect(japaneseReferences(entry,pair,[1])).toEqual([])
 expect(japaneseReferences(entry,pair,[])).toEqual([])
 expect(japaneseReferences(entry,{form:pair.form,reading:'wrong'})).toEqual([])
})

test('readable senses keep original IDs, language fallbacks and independent examples before the display limit',async()=>{
 const {entry,pair}=await japaneseCatalog('甲','こう',false,{mode:'reading'}),original=JSON.stringify(entry)
 const expected={
  ja:{ids:[1,4,5,6,7,8,9,10,11,12,13,14,15],empty:[3,16]},
  zh:{ids:[1,4,5,7,8,9,10,11,12,13,14,15],empty:[3,6,16]},
  en:{ids:[1,4,7,8,9,10,11,12,13,14,15],empty:[3,5,6,16]},
 }
 for(const language of ['ja','zh','en'] as const){
  const {readable,empty}=dictionarySenseGroups(entry,pair,language)
  expect(readable.map(row=>row.sense.id)).toEqual(expected[language].ids)
  expect(empty.map(sense=>sense.id)).toEqual(expected[language].empty)
  expect(readable[1].presentation.language).toBe('missing')
  expect(readable[1].examples.map(example=>example.source_id)).toEqual(['independent-example'])
  expect(readable.every(row=>row.sense===entry.senses.find(sense=>sense.id===row.sense.id))).toBe(true)
 }
 expect(dictionarySenseGroups(entry,pair,'ja').readable.slice(0,10).map(row=>row.sense.id)).toEqual([1,4,5,6,7,8,9,10,11,12])
 expect(JSON.stringify(entry)).toBe(original)
})

test('scope and both pair restrictions are applied before readable, empty and source counts',async()=>{
 const {entry,pair,other}=await japaneseCatalog('甲','こう',false,{mode:'reading'})
 entry.senses.find(sense=>sense.id===7)!.restrictions.push({type:'stagr',value:other.reading})
 const groups=dictionarySenseGroups(entry,pair,'ja',[2,4,7,16])
 expect(groups.readable.map(row=>row.sense.id)).toEqual([4])
 expect(groups.empty.map(sense=>sense.id)).toEqual([16])
 expect(dictionarySenseGroups(entry,pair,'ja',[])).toEqual({readable:[],empty:[]})
 expect(dictionarySenseGroups(entry,{...pair,reading:'wrong'},'ja')).toEqual({readable:[],empty:[]})
 expect(japaneseReferences(entry,pair).filter(row=>row.status==='reference')).toHaveLength(14)
 expect(japaneseReferences(entry,pair).filter(row=>row.status==='candidate')).toHaveLength(14)
 expect(japaneseReferences(entry,pair,[4,16])).toEqual([])
})

test('blank texts and incomplete optional examples do not create readable placeholders or suppress a real fallback',async()=>{
 const {entry,pair}=await japaneseCatalog()
 const blank:Entry={...entry,senses:[{...entry.senses[0],glosses:[{lang:'eng',text:' \t'}]}],
  translations:[{master_sense:1,glosses:[{text:' \n'}],review_status:'unreviewed'}],
  japaneseDefinitions:entry.japaneseDefinitions!.filter(row=>row.sense===1).map(row=>({...row,text:' '})),
  examples:[{sense:1,ja:'  ',en:'\t',source_type:'fixture',source_id:'empty',target:pair.form}],
 }
 expect(dictionarySenseGroups(blank,pair,'ja').readable).toEqual([])
 expect(dictionarySenseGroups(blank,pair,'ja').empty.map(sense=>sense.id)).toEqual([1])
 const fallback={...blank,senses:[{...blank.senses[0],glosses:[{lang:'eng',text:' '},{lang:'ger',text:'Original fallback'}]}]}
 expect(sensePresentation(fallback,fallback.senses[0],pair,'ja')).toEqual({language:'original',glosses:[{lang:'ger',text:'Original fallback'}]})
 const exampleOnly={...blank,examples:[{sense:1,en:'An English-only example.'}] as Entry['examples']}
 expect(dictionarySenseGroups(exampleOnly,pair,'ja').readable[0].examples).toHaveLength(1)
})

test('bound learning notes retain exact pair and supported-sense scope in Chinese mode',async()=>{
 const {entry,pair,other}=await japaneseCatalog('甲','こう',false,{mode:'reading',learning:true})
 const before=JSON.stringify(entry)
 expect(dictionarySenseGroups(entry,pair,'zh').readable.filter(row=>row.learningNotes.length).map(row=>row.sense.id)).toEqual([1,6])
 expect(dictionarySenseGroups(entry,pair,'zh',[6]).readable.map(row=>row.sense.id)).toEqual([6])
 expect(dictionarySenseGroups(entry,pair,'zh',[])).toEqual({readable:[],empty:[]})
 expect(dictionarySenseGroups(entry,other,'zh').readable.map(row=>row.sense.id)).toEqual([2])
 expect(dictionarySenseGroups(entry,pair,'en').readable.every(row=>row.learningNotes.length===0)).toBe(true)
 expect(japaneseLearningForSense(entry,entry.senses[0],other)).toEqual([])
 expect(japaneseLearningForSense(entry,entry.senses[0],{form:pair.form,reading:'wrong'})).toEqual([])
 expect(JSON.stringify(entry)).toBe(before)
})

test('learning presentation cannot reuse a stale parent definition or an error layer',async()=>{
 const {entry,pair}=await japaneseCatalog('甲','こう',false,{learning:true})
 const sense=entry.senses[0]
 expect(japaneseLearningForSense(entry,sense,pair)).toHaveLength(1)
 expect(japaneseLearningForSense({...entry,japaneseLearningStatus:'error'},sense,pair)).toEqual([])
 expect(japaneseLearningForSense({...entry,japaneseDefinitions:[]},sense,pair)).toEqual([])
 for(const field of ['definitionHash','targetHash'] as const){
  const changed={...entry,japaneseLearningNotes:entry.japaneseLearningNotes!.map(note=>({...note,[field]:'f'.repeat(64)}))}
  expect(japaneseLearningForSense(changed,sense,pair)).toEqual([])
 }
})
