#!/usr/bin/env bash
# Saves PNGs of the editor as a script leaves it, after a fresh build: for
# dialogs, the sidebar and whatever else `pnpm tray-shot` can't show.
#
#   pnpm ui-shot [--ref <git ref>] [--dark] <script.ts|js>
#
# --ref shoots that ref instead, such as origin/main for a before picture, and
# adds @<ref> to the file names. It installs and builds the ref in a temporary
# worktree, so it runs its code. Give it before the other options.
#
# The script exports a function. It gets `page`, `shot(name)` and everything
# that test/e2e/helpers exports, so it needs no imports and can live anywhere.
# `shot(name, locator)` saves one element instead of the page. `openNode(page,
# id)` opens a fixture node's tray and returns nothing: locate from `page`. A
# closed <select> hides its options; set its `size` to show them. The editor's
# storage notice and debug sidebar are closed first, to leave the room.
#
#   export default async ({ page, shot, openSidebar }) => {
#       await openSidebar(page);
#       await shot('sidebar', page.locator('ha-ws-sidebar-panel'));
#   };
#
# Prints the PNG paths (test-results/ui-shots/).
set -euo pipefail

usage() {
    sed -n '2,24p' "$0" >&2
    exit 2
}

if [ "${1-}" = --ref ]; then
    [ $# -gt 2 ] || usage
    # the script is this checkout's, which the ref may not have
    args=("${@:3}")
    args[-1]=$(realpath "${args[-1]}")
    cd "$(dirname "$0")/.."
    source scripts/shot-ref.sh
    shot_ref "$2" ui "${args[@]}"
    exit
fi

dark=0
if [ "${1-}" = --dark ]; then
    dark=1
    shift
fi
[ $# -eq 1 ] && [ -f "$1" ] || usage
script=$(realpath "$1")

cd "$(dirname "$0")/.."
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if UI_SHOT=$script UI_SHOT_DARK=$dark \
    pnpm -s exec playwright test -c test/e2e/playwright.config.ts \
    ui-shot.spec.ts --reporter=line --output=test-results/ui-run 2>&1 |
    tee "$log" | { grep --line-buffered '^Waiting for the browser tests' >&2 || true; }; then
    grep -E '\.png$' "$log"
else
    tail -40 "$log" >&2
    exit 1
fi
