#!/usr/bin/env bash
# Copy the hass-node-red integration docs into docs/guide/custom_integration,
# the same way the documentation workflow does, so `pnpm docs:dev` and
# `pnpm docs:build` show them. The folder is gitignored.
#
# Usage: scripts/integration-docs.sh [path-to-hass-node-red-checkout]
#   No argument: shallow-clone zachowj/hass-node-red@main (what CI uses).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dest="$root/docs/guide/custom_integration"

if [[ $# -ge 1 ]]; then
    src="$(cd "$1" && pwd)/docs"
else
    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    git clone --quiet --depth 1 https://github.com/zachowj/hass-node-red.git "$tmp"
    src="$tmp/docs"
fi

[[ -d "$src" ]] || { echo "No docs/ folder in $src" >&2; exit 1; }

rm -rf "$dest"
cp -r "$src" "$dest"
echo "Copied integration docs to ${dest#"$root"/}"
