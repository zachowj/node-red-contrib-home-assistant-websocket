#!/usr/bin/env bash
# Saves a PNG of each node's edit tray, from the e2e fixtures, after a fresh build.
#
#   pnpm tray-shot [--seeded] <node id> [<node id>...]
#
# Node ids are fixture ids (test/e2e/fixtures/*.json). --seeded fills the comms
# stores from test/e2e/seed.ts first, so pickers and action fields have data.
# Prints the PNG paths (test-results/tray-shots/).
set -euo pipefail

seeded=0
ids=()
for arg in "$@"; do
    case "$arg" in
        --seeded) seeded=1 ;;
        *) ids+=("$arg") ;;
    esac
done
[ ${#ids[@]} -gt 0 ] || { sed -n '2,8p' "$0" >&2; exit 2; }

cd "$(dirname "$0")/.."
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if TRAY_SHOT=$(IFS=,; echo "${ids[*]}") TRAY_SHOT_SEEDED=$seeded \
    pnpm -s exec playwright test -c test/e2e/playwright.config.ts \
    tray-shot.spec.ts --reporter=line --output=test-results/tray-run >"$log" 2>&1; then
    grep -E '\.png$' "$log"
else
    tail -40 "$log" >&2
    exit 1
fi
