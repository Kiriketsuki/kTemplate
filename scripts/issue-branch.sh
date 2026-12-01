#!/usr/bin/env bash
# Makes the branch for an issue on this machine, in place of the server-side
# issue branch handler. The name follows <type>/<issue>-<slug>, the same rule
# as .github/actions/sanitize-branch-name and the sKiss BranchName function.
#
# With --title and --type, the script makes no network call. Without them, it
# makes one gh call to read the issue. It fetches only with --fetch and pushes
# only with --push, so the default run stays local and fast.
#
# Usage:
#   scripts/issue-branch.sh <issue> [options]
#
# Options:
#   --title TEXT     The issue title. Default: read with gh.
#   --type TYPE      epic, feature, task, bug or hotfix. Default: from the labels.
#   --base REF       The start point. Default: origin/main, else main.
#   --worktree DIR   Make a git worktree at DIR instead of a switch.
#   --fetch          Fetch the base branch from origin first.
#   --push           Push the branch to origin and set the upstream.
#   --print          Print the branch name only. Make nothing.
#   -R OWNER/REPO    The repo for the gh call.
#   -h, --help       Show this help.

set -euo pipefail

readonly MAX_BRANCH=100
readonly TYPES="epic feature task bug hotfix"

die() {
	echo "issue-branch: $*" >&2
	exit 2
}

usage() {
	sed -n '2,/^$/{s/^# \{0,1\}//;p;}' "$0"
}

# slugify prints the branch slug of a title. LC_ALL=C makes tr and sed work on
# bytes, so each run of other bytes becomes one hyphen, as in sKiss.
slugify() {
	# shellcheck disable=SC2018,SC2019 # A-Z on bytes is the rule. A class would be wrong here.
	printf '%s\n' "$1" | LC_ALL=C tr 'A-Z' 'a-z' |
		LC_ALL=C sed 's/[^a-z0-9][^a-z0-9]*/-/g; s/^-//; s/-$//'
}

# branch_name prints <type>/<issue>-<slug>, cut to 100 bytes.
branch_name() {
	local type="$1" issue="$2" title="$3" head name
	head="${type}/${issue}"
	name="${head}-$(slugify "$title")"
	if [ "${#name}" -gt "$MAX_BRANCH" ]; then
		name="${name:0:$MAX_BRANCH}"
		name="${name%"${name##*[!-]}"}"
		if [ "$name" = "$head" ]; then
			name="${head}-issue"
		fi
	fi
	printf '%s\n' "$name"
}

# type_from_labels picks the type by the handler priority. A hierarchy.json
# label map wins over the built-in legacy map (spec R9), so the industry
# label story maps to feature.
type_from_labels() {
	local labels="$1" label id
	if [ -f hierarchy.json ] && command -v node >/dev/null 2>&1; then
		labels=$(LABELS="$labels" node -e '
			const h = require("./hierarchy.json");
			const map = {};
			for (const group of [h.levels || {}, h.kinds || {}]) {
				for (const [id, v] of Object.entries(group)) {
					if (v && v.label) map[v.label] = id;
				}
			}
			const out = process.env.LABELS.split("\n").filter(Boolean).map(l => map[l] || l);
			console.log(out.join("\n"));
		')
	fi
	for id in $TYPES; do
		while IFS= read -r label; do
			if [ "$label" = "$id" ]; then
				printf '%s\n' "$id"
				return 0
			fi
		done <<<"$labels"
	done
	return 1
}

main() {
	local issue="" title="" type="" base="" worktree="" repo=""
	local fetch=0 push=0 print_only=0 title_set=0

	while [ $# -gt 0 ]; do
		case "$1" in
		--title) title="${2-}"; title_set=1; shift 2 ;;
		--type) type="${2-}"; shift 2 ;;
		--base) base="${2-}"; shift 2 ;;
		--worktree) worktree="${2-}"; shift 2 ;;
		--fetch) fetch=1; shift ;;
		--push) push=1; shift ;;
		--print) print_only=1; shift ;;
		-R) repo="${2-}"; shift 2 ;;
		-h | --help) usage; exit 0 ;;
		-*) die "unknown option $1. Run with --help." ;;
		*)
			[ -z "$issue" ] || die "give one issue number."
			issue="$1"
			shift
			;;
		esac
	done

	case "$issue" in
	'' | *[!0-9]*) die "give the issue number as the first argument, for example 42." ;;
	esac

	if [ "$title_set" -eq 0 ] || [ -z "$type" ]; then
		command -v gh >/dev/null 2>&1 || die "gh is missing. Pass --title and --type."
		local json
		json=$(gh issue view "$issue" ${repo:+-R "$repo"} --json title,labels \
			--template '{{.title}}{{"\n"}}{{range .labels}}{{.name}}{{"\n"}}{{end}}') ||
			die "gh could not read issue $issue."
		[ "$title_set" -eq 1 ] || title=$(printf '%s\n' "$json" | sed -n 1p)
		if [ -z "$type" ]; then
			type=$(type_from_labels "$(printf '%s\n' "$json" | sed 1d)") ||
				die "issue $issue has no type label ($TYPES). Pass --type."
		fi
	fi

	case " $TYPES " in
	*" $type "*) ;;
	*) die "type '$type' is not one of: $TYPES." ;;
	esac

	local name
	name=$(branch_name "$type" "$issue" "$title")
	if [ "$print_only" -eq 1 ]; then
		printf '%s\n' "$name"
		return 0
	fi

	if [ -z "$base" ]; then
		if git show-ref --verify --quiet refs/remotes/origin/main; then
			base=origin/main
		else
			base=main
		fi
	fi
	if [ "$fetch" -eq 1 ]; then
		git fetch --quiet origin "${base#origin/}" || die "git could not fetch ${base#origin/}."
	fi

	if git show-ref --verify --quiet "refs/heads/$name"; then
		if [ -n "$worktree" ]; then
			git worktree add "$worktree" "$name" >/dev/null
		else
			git switch --quiet "$name"
		fi
		echo "issue-branch: $name exists. Using it." >&2
	elif [ -n "$worktree" ]; then
		git worktree add --quiet --no-track -b "$name" "$worktree" "$base" ||
			die "git could not add the worktree $worktree."
	else
		git switch --quiet --no-track -c "$name" "$base" || die "git could not make $name from $base."
	fi

	if [ "$push" -eq 1 ]; then
		local dir="${worktree:-.}"
		git -C "$dir" push --quiet -u origin "$name" || die "git could not push $name."
	fi
	printf '%s\n' "$name"
}

main "$@"
