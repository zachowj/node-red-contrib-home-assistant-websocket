# Sourced by tray-shot.sh and ui-shot.sh for `--ref <git ref>`: runs the shot
# script of that ref in a temporary worktree of it, and copies its PNGs to
# test-results/<kind>-shots/<name>@<ref>.png here. It installs and builds that
# ref, so it runs its code: read an untrusted diff first.

# Usage: shot_ref <ref> <tray|ui> [args for the script...]
shot_ref() {
    local ref=$1 kind=$2 root commit work png name out
    shift 2
    root=$PWD
    commit=$(git rev-parse --verify --quiet "$ref^{commit}") || {
        echo "not a commit: $ref" >&2
        return 1
    }
    work=$(mktemp -d)
    # expanded now: the locals are gone when the trap runs
    trap "git -C '$root' worktree remove --force '$work/tree' 2>/dev/null; rm -rf '$work'" EXIT
    git worktree add -q --detach "$work/tree" "$commit"
    (cd "$work/tree" && pnpm install --frozen-lockfile --prefer-offline --silent >&2)
    out=$root/test-results/$kind-shots
    mkdir -p "$out"
    "$work/tree/scripts/$kind-shot.sh" "$@" >"$work/paths"
    while IFS= read -r png; do
        name=$(basename "$png" .png)
        cp "$png" "$out/$name@${ref//\//-}.png"
        echo "$out/$name@${ref//\//-}.png"
    done <"$work/paths"
}
