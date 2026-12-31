#!/usr/bin/env bash
# Saves a PNG of each node's edit tray, from the e2e fixtures, after a fresh build.
#
#   pnpm tray-shot [--seeded] [--dark] [--open <selector>] <node id>...
#
# Node ids are fixture ids (test/e2e/fixtures/*.json). --seeded fills the comms
# stores from test/e2e/seed.ts first, so pickers and action fields have data,
# and mocks the device node's triggers and actions. --dark uses Node-RED's dark
# theme. --open clicks the first match of a selector, such as '#event button',
# and saves the whole page.
# Prints the PNG paths (test-results/tray-shots/).
set -euo pipefail

usage() {
    sed -n '2,11p' "$0" >&2
    exit 2
}

seeded=0
dark=0
open=
ids=()
while [ $# -gt 0 ]; do
    case "$1" in
        --seeded) seeded=1 ;;
        --dark) dark=1 ;;
        --open)
            [ $# -gt 1 ] || usage
            open=$2
            shift
            ;;
        -*) usage ;;
        *) ids+=("$1") ;;
    esac
    shift
done
[ ${#ids[@]} -gt 0 ] || usage

cd "$(dirname "$0")/.."
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if TRAY_SHOT=$(IFS=,; echo "${ids[*]}") TRAY_SHOT_SEEDED=$seeded \
    TRAY_SHOT_DARK=$dark TRAY_SHOT_OPEN=$open \
    pnpm -s exec playwright test -c test/e2e/playwright.config.ts \
    tray-shot.spec.ts --reporter=line --output=test-results/tray-run 2>&1 |
    tee "$log" | { grep --line-buffered '^Waiting for the browser tests' >&2 || true; }; then
    grep -E '\.png$' "$log"
else
    tail -40 "$log" >&2
    exit 1
fi
