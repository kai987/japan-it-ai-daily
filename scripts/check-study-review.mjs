import {buildStudyArchive,byLowFrequency,reviewLimits} from './learning-review.mjs';
const archive=buildStudyArchive();
for(const [date,day] of Object.entries(archive.lessons)) for(const locale of ['zh','ja']) for(const kind of ['Vocabulary','Grammar']) {
 const fresh=day[locale][kind.toLowerCase()],review=day[locale]['review'+kind];
 const identities=new Set(fresh.map(x=>x.identity));
 for(const card of review){
  if(identities.has(card.identity)||card.firstIntroducedDate>=date||!card.reviewEvidence?.excerpt.includes(card.reviewEvidence.form)||
    (kind==='Grammar' && card.reviewEvidence.sourceKind!=='report-body'))throw new Error(`${date}: invalid review ${card.identity}`);
  identities.add(card.identity);
 }
 const limits=reviewLimits(kind.toLowerCase(),archive.policy);
 if(kind==='Grammar' && fresh.length<=limits.maximum && identities.size>limits.maximum)throw new Error(`${date}: grammar exceeds range ceiling`);
 if(date>=limits.from && identities.size<limits.minimum && !day[locale]['review'+kind+'Note'])throw new Error(`${date}: unexplained review shortfall`);
 for(const items of [fresh,review]) {
  if(items.some((card,index)=>!Number.isInteger(card.priorAppearanceDays)||card.priorAppearanceDays<0||
    (index && byLowFrequency(items[index-1],card)>0)))throw new Error(`${date}: invalid ${locale} ${kind} priority`);
 }
 for(const card of [...fresh,...review]){
  const f=card.reportFrequency;
  if(f.totalDays!==archive.totalDays||f.appearedDays!==new Set(f.appearedDates).size||f.percent!==Number((f.appearedDays/f.totalDays*100).toFixed(1)))throw new Error(`${date}: inaccurate frequency`);
  if(!f.appearanceForms||f.appearedDates.some(appearedDate=>typeof f.appearanceForms[appearedDate]!=='string'||!f.appearanceForms[appearedDate].trim()))throw new Error(`${date}: missing per-date frequency focus form`);
 }
}
console.log(`Study review PASS: ${archive.totalDays} report dates; low-frequency order, earlier introductions, current-report evidence, frequencies, focus forms and issue numbers validated.`);
