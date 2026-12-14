import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

export const contentDirs = ['daily', 'daily-ja', 'japanese', 'japanese-ja'];
export const readContent = (root, dir, date, parsed) => {
  const path = resolve(root, 'src/content', dir, `${date}.md`);
  const source = readFileSync(path, 'utf8');
  const prior = parsed?.get(path);
  if (prior?.source === source) return prior.value;
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!frontmatter) throw new Error(`${dir}/${date}: missing frontmatter`);
  const value = { data: parse(frontmatter[1]), body: source.slice(frontmatter[0].length) };
  parsed?.set(path, { source, value });
  return value;
};
export const contentDates = (root) => [...new Set(contentDirs.flatMap((dir) => readdirSync(join(root, 'src/content', dir))))]
  .filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name)).map((name) => name.slice(0, 10)).sort();
