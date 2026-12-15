import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from '../../scripts/jlpt-catalog.mjs';
import roots from '../../scripts/jlpt-root.json' with { type:'json' };
const dir = new URL('./indices/',import.meta.url);
mkdirSync(dir,{recursive:true});
const names = new Set(Object.values(roots).flat().map(h => h+'.json'));
for(const name of names) {
  const raw = readFileSync(join(process.argv[2],name));
  if (digest(raw)+'.json' !== name) throw Error('Corrupt JLPT shard');
  writeFileSync(new URL(name,dir),raw);
}
if (readdirSync(dir).length!==names.size) throw Error('Unexpected assets');
console.log(names.size+' verified shards');
