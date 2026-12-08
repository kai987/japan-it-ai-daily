import {test,expect} from 'vitest'
import {japaneseReferences,sensePresentation} from '../src/lib/dictionaryPresentation.ts'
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
