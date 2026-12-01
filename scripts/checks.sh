#!/usr/bin/env bash
# Runs the kTemplate checks. A person, an agent and the CI module run the same
# command: bash scripts/checks.sh all. A repo made from the template replaces
# this file with its own checks.

set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
case "${1:-all}" in
all | ci) bash "$root/test/ci/run.sh" ;;
*)
	echo "checks: unknown mode ${1}. Use: all" >&2
	exit 2
	;;
esac
