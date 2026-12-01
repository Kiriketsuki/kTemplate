#!/usr/bin/env bash
# Runs every CI test file in test/ci/ and fails when one fails.
# The tests need bash, git, node and jq. lint_test.sh also needs actionlint and
# the shellcheck tool. Set ACTIONLINT to the actionlint path when it is not on PATH.

set -uo pipefail

dir=$(cd "$(dirname "$0")" && pwd)
status=0
for t in "$dir"/*_test.sh; do
	if ! bash "$t"; then
		status=1
	fi
	echo
done
if [ "$status" -eq 0 ]; then
	echo "test/ci: all files passed"
else
	echo "test/ci: a file failed" >&2
fi
exit "$status"
