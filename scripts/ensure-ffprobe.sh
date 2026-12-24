#!/usr/bin/env bash
# GitHub hosted Ubuntu preflight only. Never run a package retry after audio
# synchronization starts. Download retries are bounded; dpkg is invoked once.
set -euo pipefail

if command -v ffprobe >/dev/null 2>&1; then
  exit 0
fi

apt_network=(-o Acquire::Retries=0 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30)
retry_fetch() {
  local seconds="$1"
  shift
  local rc
  if sudo timeout --kill-after=10s "${seconds}s" apt-get "${apt_network[@]}" "$@"; then
    return 0
  else
    rc=$?
    printf 'APT preflight failed (exit %s), retrying once\n' "$rc" >&2
  fi
  sleep 3
  sudo timeout --kill-after=10s "${seconds}s" apt-get "${apt_network[@]}" "$@"
}

retry_fetch 90 update
retry_fetch 120 -y --download-only install ffmpeg
# Install from the fully downloaded packages only. Never retry partial dpkg
# state; timeout/failure stays blocking on this disposable hosted runner.
sudo timeout --kill-after=10s 120s apt-get "${apt_network[@]}" -y --no-download install ffmpeg
command -v ffprobe >/dev/null 2>&1
