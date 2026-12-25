#!/bin/sh
# Runs every test at once. Uses the JavaScript that comes with macOS, or Node anywhere else.
# Without either, open tests/index.html instead (see CONTRIBUTING.md).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
run() { # seed, test
  if [ -x "$JSC" ] && [ -z "$USE_NODE" ]; then
    "$JSC" -e "var SEED = $1;" tests/common.js "tests/$2.js"
  else
    node tests/run_in_node.js "var SEED = $1;" tests/common.js "tests/$2.js"
  fi
}
# any_position runs three times, with different games each time
tests='rules lessons trades suggestions questions any_position any_position-2 any_position-3 thinking_time coach_messages opponent_messages typed_questions judging'
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for name in $tests; do
  case $name in *-*) n=${name#*-} ;; *) n=0 ;; esac
  run $((${SEED:-71} + n)) "${name%-*}" > "$out/$name" 2>&1 &
done
wait
failed=0
for name in $tests; do
  echo "== $name"; cat "$out/$name"
  grep -q '^PASSED' "$out/$name" || failed=1
done
exit $failed
