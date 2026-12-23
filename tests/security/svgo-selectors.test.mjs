import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Exercise real Node (not Vitest's module transform) for both SVGO exports.
const fixture = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><style>g > rect.mark:nth-child(2){fill:#f00} g > rect:first-child{fill:#00f}</style><g><rect width="10" height="10"/><rect class="mark" x="10" width="10" height="10"/></g></svg>';
const expected = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><g><rect width="10" height="10" fill="#00f"/><rect x="10" width="10" height="10" fill="#f00"/></g></svg>';
const script = `import { optimize } from 'svgo';
import { createRequire } from 'node:module';
const commonjs = createRequire(import.meta.url)('svgo');
const config = { plugins: ['inlineStyles', 'convertStyleToAttrs'] };
console.log(JSON.stringify([optimize(${JSON.stringify(fixture)}, config).data, commonjs.optimize(${JSON.stringify(fixture)}, config).data]));`;

describe('SVGO selector dependency security upgrade', () => {
  it('locks all domutils copies outside the affected 1.x–4.0.2 range', () => {
    const { packages } = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
    const resolved = Object.entries(packages).filter(([path]) => /(?:^|\/)node_modules\/domutils$/.test(path));
    expect(resolved.length).toBeGreaterThan(0);
    for (const [, item] of resolved) {
      const [major, minor] = item.version.split('.').map(Number);
      expect(major > 4 || (major === 4 && minor >= 1)).toBe(true);
    }
  });

  it('preserves selector semantics for both Node 24 ESM and CommonJS exports', () => {
    const outputs = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }));
    expect(outputs).toEqual([expected, expected]);
  });
});
