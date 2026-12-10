import Slugger from 'github-slugger';
import { getStudyDay } from './learning-review.mjs';

const heading = (node, depth) => node.type === 'element' && /^h[1-6]$/u.test(node.tagName) && Number(node.tagName[1]) <= depth;
const numberPrefix = /^((?:C-[13]-)?)\d+([.．、]\s*)/u;
const normalize = text => text.normalize('NFKC').replace(/〜/gu, '~').trim();
const textOf = node => node.type === 'text' ? node.value : node.children?.map(textOf).join('') ?? '';

function rankLabel(text, labels) {
  const title = normalize(text).replace(numberPrefix, '');
  return labels.find(({ label }) => {
    const term = normalize(label);
    return title.startsWith(term) && (title === term || /^[\s(|:]/u.test(title.slice(term.length)));
  });
}

function numberedHeading(node, number) {
  const [first, ...rest] = node.children;
  if (first?.type !== 'text' || !numberPrefix.test(first.value)) return node;
  return { ...node, children: [{ ...first, value: first.value.replace(numberPrefix, (_, prefix, suffix) => `${prefix}${number}${suffix}`) }, ...rest] };
}

function markedCard(node, label) {
  return { ...node, properties: { ...node.properties, 'data-report-study-card': label } };
}

function orderSection(nodes, cards) {
  const labels = cards.map(({ term, pattern }, index) => ({ label: term ?? pattern, index }));
  const blocks = [];
  const preamble = [];
  let block;
  for (const node of nodes) {
    if (heading(node, 3)) {
      block = { rank: rankLabel(textOf(node), labels), nodes: [node] };
      blocks.push(block);
    } else {
      (block?.nodes ?? preamble).push(node);
    }
  }
  if (!blocks.length) {
    // Some issues present their new cards as an ordered list.
    return nodes.map(node => {
      if (node.type !== 'element' || node.tagName !== 'ol') return node;
      const items = node.children.filter(child => child.type === 'element');
      const ranks = items.map(item => rankLabel(textOf(item), labels));
      if (!items.length || ranks.some(rank => !rank) || new Set(ranks).size !== items.length) return node;
      const ordered = items.map((item, index) => ({ item, ...ranks[index] })).sort((a, b) => a.index - b.index);
      return { ...node, children: ordered.map(({ item, label }) => markedCard(item, label)) };
    });
  }
  const last = blocks.at(-1).nodes;
  const separator = last.findIndex(node => node.type === 'element' && node.tagName === 'hr');
  const suffix = separator < 0 ? [] : last.splice(separator);
  const ordered = blocks.filter(({ rank }) => rank).sort((a, b) => a.rank.index - b.rank.index);
  let position = 0;
  return [...preamble, ...blocks.flatMap(({ rank, nodes }) => {
    if (!rank) return nodes;
    const { rank: card, nodes: [title, ...details] } = ordered[position++];
    return [markedCard(numberedHeading(title, position), card.label), ...details];
  }), ...suffix];
}

export const reportStudyOrder = {
  name: 'report-study-order',
  after(root, ctx) {
    const match = ctx.fileURL?.pathname.match(/\/src\/content\/(daily|daily-ja)\/(\d{4}-\d{2}-\d{2})\.md$/u);
    if (!match) return;
    const study = getStudyDay(match[2], match[1] === 'daily-ja' ? 'ja' : 'zh');
    const slugger = new Slugger();
    function preserveAnchors(node) {
      if (!node.children) return node;
      const properties = heading(node, 6) && typeof node.properties?.id !== 'string'
        ? { properties: { ...node.properties, id: slugger.slug(ctx.textContent(node)) } } : {};
      return { ...node, ...properties, children: node.children.map(preserveAnchors) };
    }
    // Preserve the Markdown renderer's original link targets before changing
    // ordinal text. Its heading collector sees the new order for the TOC.
    const children = root.children.map(preserveAnchors);
    const sectionAt = node => heading(node, 2) && /^C-([13])\b/u.exec(textOf(node).trim())?.[1];
    for (let start = 0; start < children.length; start += 1) {
      const section = sectionAt(children[start]);
      if (!section) continue;
      let end = start + 1;
      while (end < children.length && !heading(children[end], 2)) end += 1;
      const cards = section === '1' ? study.vocabulary : study.grammar;
      if (cards.length) children.splice(start + 1, end - start - 1, ...orderSection(children.slice(start + 1, end), cards));
    }
    ctx.replaceNode(root, { ...root, children });
  },
};
