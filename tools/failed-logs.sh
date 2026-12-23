#!/bin/bash
# The failed lines and the last lines of every check that did not pass, from tools/check.mjs's logs, so they can be read in GitHub's own log without opening an artifact.
for f in tools/scratch/check-logs/*.log; do
  grep -qE '^result (FAIL|TIMEOUT)' "$f" || continue
  echo "==== $(basename "$f" .log)"; grep -nE '^ *FAIL' "$f" | head -40 | cut -c1-600; echo "---- its last lines"; tail -n 25 "$f" | cut -c1-600
done
