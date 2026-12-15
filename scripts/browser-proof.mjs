// This receipt can replace only an identical browser pass. Never use it to
// authorize a publication, skip source checks, or bypass the live Pages test.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, lstatSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { validatePublicationRequest } from './daily-publisher.mjs';

const failUnless = (ok, message) => { if (!ok) throw new Error(message); };
const sha = data => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const get = path => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', timeout: 30000, maxBuffer: 8000000 }));

export function siteHash(root) {
  const files = [];
  function visit(dir, prefix) {
    failUnless(lstatSync(dir).isDirectory(), 'Unsafe build root');
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (stat.isDirectory()) visit(path, prefix + name + '/');
      else {
        failUnless(stat.isFile(), 'Unexpected build entry');
        files.push([prefix + name, stat.size, sha(readFileSync(path))]);
      }
    }
  }
  visit(root, '');
  failUnless(files.some(([name]) => name === 'study-index.json'), 'Missing study snapshot');
  return sha(JSON.stringify(files));
}

function inputs() {
  return { site: siteHash('dist'), node: process.version, arch: process.arch,
    platform: process.platform, image: process.env.ImageOS, version: process.env.ImageVersion,
    audio: process.env.PUBLIC_AUDIO_BASE_URL, lock: sha(readFileSync('package-lock.json')) };
}

export function verifyReceipt({ request, repo, run, jobs, receipt, tree, draftTree, parent, local }) {
  const r = validatePublicationRequest(request);
  failUnless(!r.platformRepair && parent === r.baseCommit && tree === draftTree &&
    /^[0-9a-f]{40}$/.test(tree), 'Tree must match an ordinary one-parent draft');
  failUnless(run.id === r.preflightRunId && run.head_sha === r.draftCommit && run.head_branch === r.draftBranch &&
    run.path === r.preflightWorkflowPath && run.event === 'push' && run.status === 'completed' && run.conclusion === 'success' &&
    run.repository?.full_name === repo && run.head_repository?.full_name === repo &&
    Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0, 'Untrusted draft run');
  function passed(name, steps) {
    const matches = jobs.filter(job => job.name === name);
    const [job] = matches;
    failUnless(matches.length === 1 && job.run_id === run.id && job.head_sha === r.draftCommit &&
      job.status === 'completed' && job.conclusion === 'success' && steps.every(step =>
        job.steps?.some(s => s.name === step && s.status === 'completed' && s.conclusion === 'success')),
      'Missing exact draft gate ' + name);
  }
  passed('checks', ['Type check', 'Verify content integrity', 'Verify original-source evidence',
    'Verify bilingual interview Q&A', 'Verify daily content quality', 'Check audio scripts',
    'Verify recorded audio URL versions', 'Run tests', 'Verify publication recovery', 'Audit dependencies']);
  passed('build', ['Build site', 'Verify CSP', 'Record expected publication from the verified artifact',
    'Retain draft browser inputs', 'Upload artifact']);
  for (let i = 1; i <= 4; i++) passed('browser (' + i + ')', ['Verify browser archive', 'Verify browser interactions',
    ...(i === 1 ? ['Verify report speech smoke'] : [])]);
  failUnless(isDeepStrictEqual(receipt,{ schema: 1, repo, run: run.id, attempt: run.run_attempt,
    commit: r.draftCommit, tree, inputs: local }), 'Source or build differs from tested bytes');
}

function reuse(requestPath) {
  const request = validatePublicationRequest(JSON.parse(readFileSync(requestPath)));
  const repo = process.env.GITHUB_REPOSITORY;
  const endpoint = 'repos/' + repo + '/actions/runs/' + request.preflightRunId;
  const run = get(endpoint);
  const page = get(endpoint + '/attempts/' + run.run_attempt + '/jobs?per_page=100');
  failUnless(page.total_count === page.jobs.length, 'Incomplete jobs page');
  const folder = mkdtempSync(join(tmpdir(), 'browser-proof-'));
  execFileSync('gh', ['run', 'download', String(run.id), '--repo', repo,
    '--name', 'browser-inputs-' + run.run_attempt, '--dir', folder], { timeout: 30000 });
  const receipt = JSON.parse(readFileSync(join(folder,'inputs.json')));
  failUnless(git('rev-parse','HEAD') === request.baseCommit, 'Base changed');
  git('diff','--exit-code','--quiet');
  const additions = git('diff','--cached','--name-only','--diff-filter=A','HEAD').split('\n').sort();
  failUnless(isDeepStrictEqual(additions,[...request.files].sort()), 'Reuse requires the six new files');
  for (const file of additions) failUnless(lstatSync(file).isFile(), 'Expected a regular publication file');
  verifyReceipt({ request, repo, run, jobs: page.jobs, receipt, tree: git('write-tree'),
    draftTree: git('rev-parse', request.draftCommit + '^{tree}'),
    parent: git('show','-s','--format=%P',request.draftCommit), local: inputs() });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, path] = process.argv.slice(2), env = process.env;
  if (mode === 'record') {
    const data = { schema: 1, repo: env.GITHUB_REPOSITORY, run: Number(env.GITHUB_RUN_ID),
      attempt: Number(env.GITHUB_RUN_ATTEMPT), commit: git('rev-parse','HEAD'),
      tree: git('rev-parse','HEAD^{tree}'), inputs: inputs() };
    failUnless(data.commit === env.GITHUB_SHA, 'Build checkout drift');
    git('diff','--exit-code','--quiet','HEAD');
    writeFileSync(path, JSON.stringify(data));
    appendFileSync(env.GITHUB_OUTPUT,'site=' + data.inputs.site + '\n');
  } else if (mode === 'check') {
    failUnless(siteHash('dist') === env.EXPECTED_SITE, 'Browser archive bytes differ');
  } else if (mode === 'reuse') {
    let reused = false;
    try {
      reuse(path);
      reused = true;
    } catch (error) {
      console.log('Full independent browser run required:', error.message.split('\n')[0]);
    }
    appendFileSync(env.GITHUB_OUTPUT, 'reused=' + reused + '\n');
    appendFileSync(env.GITHUB_STEP_SUMMARY, reused
      ? 'All browser shards verified on the identical draft tree and rebuilt site.\n'
      : 'Run the full browser checks on the candidate.\n');
  } else throw new Error('Unknown browser proof operation');
}
