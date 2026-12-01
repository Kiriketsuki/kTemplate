#!/usr/bin/env bash
# Checks that three branch name rules agree on awkward titles:
#   1. scripts/issue-branch.sh --print (the local helper),
#   2. the run block of .github/actions/sanitize-branch-name (the legacy handler),
#   3. a byte-for-byte port of BranchName in sKiss
#      (internal/forge/github/branchname.go).

# shellcheck source=test/ci/lib.sh
. "$(dirname "$0")/lib.sh"

echo "branch name parity"

ACTION_RUN=$(mktemp_dir)/sanitize.sh
awk '/^ *run: \|/ { inrun = 1; next } inrun { sub(/^              /, ""); print }' \
	"$REPO_ROOT/.github/actions/sanitize-branch-name/action.yml" >"$ACTION_RUN"

from_action() {
	local out
	out=$(mktemp_dir)/out
	ISSUE_TITLE="$3" ISSUE_NUMBER="$2" PREFIX="$1" GITHUB_OUTPUT="$out" bash "$ACTION_RUN" >/dev/null
	sed -n 's/^branch-name=//p' "$out"
}

from_helper() {
	bash "$REPO_ROOT/scripts/issue-branch.sh" "$2" --type "$1" --title "$3" --print
}

# The sKiss rule works on UTF-8 bytes, so the port reads the title as bytes.
from_skiss() {
	# shellcheck disable=SC2016 # The JavaScript text is literal.
	PREFIX="$1" ISSUE="$2" TITLE="$3" node -e '
		const t = Buffer.from(process.env.TITLE, "utf8");
		let slug = "", pending = false;
		for (const byte of t) {
			let c = byte;
			if (c >= 65 && c <= 90) c += 32;
			if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) {
				if (pending && slug.length > 0) slug += "-";
				pending = false;
				slug += String.fromCharCode(c);
			} else {
				pending = true;
			}
		}
		const head = `${process.env.PREFIX}/${process.env.ISSUE}`;
		let name = `${head}-${slug}`;
		if (name.length > 100) {
			name = name.slice(0, 100).replace(/-+$/, "");
			if (name === head) name = `${head}-issue`;
		}
		console.log(name);
	'
}

LONG=$(printf 'word %.0s' $(seq 1 40))
CUT_AT_HYPHEN="$(printf 'a%.0s' $(seq 1 81)) bcdef"
TITLES=(
	"Add the council fix loop"
	"[Task]: Wire the reusable checks"
	"Fix \$(rm -rf /) and \`id\` in titles"
	"-n leading dash title"
	"ünïcode — em dash and 漢字 title"
	"!!!"
	""
	"Version 2.0.1 / v3 tags"
	"$LONG"
	"$CUT_AT_HYPHEN"
	"MiXeD CaSe   spaces\tand tabs"
)

for type in feature bug task; do
	for i in "${!TITLES[@]}"; do
		title="${TITLES[$i]}"
		want=$(from_skiss "$type" 1234 "$title")
		assert_eq "$type title $i helper equals sKiss" "$want" "$(from_helper "$type" 1234 "$title")"
		assert_eq "$type title $i action equals sKiss" "$want" "$(from_action "$type" 1234 "$title")"
	done
done

name=$(from_helper feature 7 "$LONG")
if [ "${#name}" -le 100 ]; then pass "a long title gives at most 100 bytes"; else fail "a long title gives at most 100 bytes" "$name"; fi

finish "branch_name_test"
