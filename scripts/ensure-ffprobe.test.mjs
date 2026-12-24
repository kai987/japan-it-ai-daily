import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function run(scenario) {
  const dir = mkdtempSync(join(tmpdir(), 'ffprobe-preflight-'));
  const executable = (name, body) => writeFileSync(join(dir, name), '#!/bin/bash\n' + body, { mode: 0o700 });
  const log = join(dir, 'calls');
  try {
    writeFileSync(log, '');
    executable('sleep', 'exit 0');
    executable('sudo', `
printf '%s\\n' "$*" >> "$MOCK_LOG"
case "$*" in
  *" update") phase=update ;;
  *"--download-only install ffmpeg") phase=download ;;
  *"--no-download install ffmpeg") phase=install ;;
  *) exit 99 ;;
esac
marker="$PATH/$phase.seen"
if [[ "$MOCK_SCENARIO" == "$phase-always" ]]; then exit 124; fi
if [[ "$MOCK_SCENARIO" == "$phase-once" && ! -e "$marker" ]]; then
  : > "$marker"; exit 124
fi
if [[ "$phase" == install && "$MOCK_SCENARIO" != missing ]]; then
  printf '#!/bin/bash\\nexit 0\\n' > "$PATH/ffprobe"
  /bin/chmod +x "$PATH/ffprobe"
fi
`);
    if (scenario === 'available') executable('ffprobe', 'exit 0');
    const result = spawnSync('/bin/bash', ['scripts/ensure-ffprobe.sh'], {
      env: { ...process.env, PATH: dir, MOCK_LOG: log, MOCK_SCENARIO: scenario }, encoding: 'utf8',
    });
    return { status: result.status, calls: readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const phase = (calls) => calls.map(call => call.endsWith('update') ? 'update' : call.includes('--download-only') ? 'download' : 'install');

describe('bounded ffprobe preflight before R2 writes', () => {
  it('does not install when ffprobe already exists', () => {
    expect(run('available')).toEqual({ status: 0, calls: [] });
  });
  it.each(['update-once', 'download-once'])('retries one failed download phase: %s', scenario => {
    const result = run(scenario);
    expect(result.status).toBe(0);
    expect(phase(result.calls)).toEqual(scenario === 'update-once' ? ['update', 'update', 'download', 'install'] : ['update', 'download', 'download', 'install']);
    expect(result.calls.every(call => call.includes('timeout --kill-after=10s') && call.includes('Acquire::Retries=0'))).toBe(true);
  });
  it.each(['update-always', 'download-always', 'install-always', 'missing'])('fails closed before synchronization: %s', scenario => {
    const result = run(scenario);
    expect(result.status).not.toBe(0);
    expect(phase(result.calls)).toEqual({
      'update-always': ['update', 'update'],
      'download-always': ['update', 'download', 'download'],
      'install-always': ['update', 'download', 'install'],
      missing: ['update', 'download', 'install'],
    }[scenario]);
  });
});
