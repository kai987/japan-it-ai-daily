import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { requiredPublishPaths } from '../../scripts/daily-publisher.mjs';
import { siteHash, verifyReceipt } from '../../scripts/browser-proof.mjs';

const fixture = () => {
  const date = '2026-12-15', tree = 'c'.repeat(40), repo = 'owner/repo';
  const request = { schemaVersion: 1, targetDate: date, baseCommit: 'a'.repeat(40), draftCommit: 'b'.repeat(40),
    requestId: 'independent-verified', draftBranch: 'draft/daily-' + date, preflightRunId: 3,
    preflightWorkflowPath: '.github/workflows/deploy.yml', requestedAt: '2026-12-15T10:30:00+09:00',
    files: requiredPublishPaths(date) };
  const ok = { status: 'completed', conclusion: 'success' };
  const run = { ...ok, id: 3, head_branch: request.draftBranch, head_sha: request.draftCommit, event: 'push',
    path: request.preflightWorkflowPath, repository: { full_name: repo }, head_repository: { full_name: repo }, run_attempt: 2 };
  const job = (name, names) => ({ name, ...ok, run_id: run.id, head_sha: request.draftCommit, steps: names.map(name => ({ name, ...ok })) });
  const jobs = [
    job('checks', ['Type check', 'Verify content integrity', 'Verify original-source evidence', 'Verify bilingual interview Q&A',
      'Verify daily content quality', 'Check audio scripts', 'Verify recorded audio URL versions', 'Run tests',
      'Verify publication recovery', 'Audit dependencies']),
    job('build', ['Build site', 'Verify CSP', 'Record expected publication from the verified artifact', 'Retain draft browser inputs', 'Upload artifact']),
    ...[1,2,3,4].map(n => job('browser (' + n + ')', ['Verify browser archive', 'Verify browser interactions',
      ...(n === 1 ? ['Verify report speech smoke'] : [])])),
  ];
  const local = { site: 'e'.repeat(64), node: 'test', image: 'linux', version: '1', lock: 'd'.repeat(64), audio: 'https://test' };
  return { request, repo, run, jobs, tree, draftTree: tree, parent: request.baseCommit, local,
    receipt: { schema: 1, repo, run: run.id, attempt: run.run_attempt, tree, commit: run.head_sha, inputs: { ...local } } };
};

test('only exact draft, checkout, site and attempt can cover the publisher browser check', () => {
  verifyReceipt(fixture());
  for (const change of [
    p => p.jobs.pop(), p => p.jobs.push(p.jobs[0]), p => p.jobs[2].steps.pop(), p => p.run.head_repository.full_name = 'fork',
    p => p.run.run_attempt++, p => p.run.path = 'other', p => p.parent = p.tree, p => p.run.head_branch = 'main',
    p => p.tree = p.parent, p => p.receipt.commit = p.parent, p => p.receipt.inputs.site = 'f'.repeat(64),
    p => p.local.version = '2', p => p.local.lock = 'other', p => p.local.audio = 'https://other',
    p => p.run.conclusion = 'failure', p => p.run.event = 'workflow_dispatch',
  ]) {
    const sample = fixture(); change(sample); assert.throws(() => verifyReceipt(sample));
  }
});
test('every expected shard and every required step is mandatory', () => {
  for (const [i, job] of fixture().jobs.entries()) for (const [j] of job.steps.entries()) {
    const sample = fixture();
    sample.jobs[i].steps[j].conclusion = 'skipped';
    assert.throws(() => verifyReceipt(sample), /Missing exact draft gate/);
  }
});
test('site digest covers additions, edits and links', () => {
  const dir = mkdtempSync(join(tmpdir(),'browser-proof-'));
  try {
    writeFileSync(join(dir,'study-index.json'),'{}');
    const initial = siteHash(dir);
    writeFileSync(join(dir,'index.html'),'hello');
    const withFile = siteHash(dir); assert.notEqual(initial,withFile);
    writeFileSync(join(dir,'index.html'),'Hello');
    assert.notEqual(withFile,siteHash(dir));
    symlinkSync('index.html',join(dir,'link'));
    assert.throws(() => siteHash(dir));
  } finally { rmSync(dir,{ recursive: true, force: true }); }
});

test('Pages requires both concurrent checks and all four browser shards', async () => {
  const { readFileSync } = await import('node:fs');
  const read = name => readFileSync(new URL('../../.github/workflows/'+name+'.yml', import.meta.url),'utf8');
  const workflow = read('deploy');
  const deploy = workflow.slice(workflow.indexOf('\n  deploy:'));
  assert.match(deploy,/needs: \[build, checks, browser\]/);
  for (const job of ['build','checks','browser']) assert.ok(deploy.includes("needs."+job+".result == 'success'"));
  assert.match(workflow,/shard: \[1, 2, 3, 4\]/);
  assert.match(workflow,/--shard=\$\{\{ matrix.shard \}\}\/4/);
  assert.match(workflow,/if: matrix.shard == 1\s+run: npm run test:browser:speech-smoke/);
  const publisher = read('publish-daily');
  for (const name of ['Install browser','Fast report speech smoke','Full browser regression']) {
    assert.ok(publisher.includes('name: '+name+"\n        if: steps.proof.outputs.reused != 'true'"));
  }
  assert.ok(publisher.includes('git diff --exit-code --quiet'));
  assert.ok(publisher.indexOf('name: Verify CSP') < publisher.indexOf('name: Commit and fast-forward main'));
});
