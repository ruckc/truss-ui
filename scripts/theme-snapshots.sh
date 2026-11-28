#!/usr/bin/env bash
# Copies the theme snapshot baselines generated on CI (the "Theme snapshots" workflow, .github/workflows/theme-snapshots.yml)
# into tests/__screenshots__/theme-snapshots.spec.ts/<theme>/, ready to review and commit.
#
#   gh workflow run theme-snapshots.yml --ref "$(git branch --show-current)"   # or Actions → Theme snapshots → Run workflow
#   scripts/theme-snapshots.sh            # the latest successful run of that workflow on the current branch
#   scripts/theme-snapshots.sh 123456789  # a given run id
#   git add tests/__screenshots__ && git commit -m "test(themes): regenerate theme snapshots"
set -euo pipefail

cd "$(dirname "$0")/.."
run=${1:-}
if [ -z "$run" ]; then
	branch=$(git branch --show-current)
	run=$(gh run list --workflow theme-snapshots.yml --branch "$branch" --status success --limit 1 --json databaseId --jq '.[0].databaseId // ""')
	if [ -z "$run" ]; then
		echo "No successful 'Theme snapshots' run on $branch. Start one with: gh workflow run theme-snapshots.yml --ref $branch" >&2
		exit 1
	fi
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
gh run download "$run" --pattern 'theme-snapshots-*' --dir "$tmp"

dest=tests/__screenshots__/theme-snapshots.spec.ts
count=0
for dir in "$tmp"/theme-snapshots-*; do
	theme=${dir##*/theme-snapshots-}
	# a theme's baselines are replaced as a whole, so a component dropped from the list leaves no stale PNG behind
	rm -rf "${dest:?}/$theme"
	mkdir -p "$dest/$theme"
	cp "$dir"/*.png "$dest/$theme/"
	n=$(find "$dest/$theme" -name '*.png' | wc -l)
	count=$((count + n))
	echo "$theme: $n baselines"
done
echo "Copied $count baselines from run $run into $dest. Review them (git status, an image diff), then commit:"
echo "  git add $dest && git commit -m 'test(themes): regenerate theme snapshots'"
