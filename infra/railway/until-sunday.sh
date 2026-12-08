#!/bin/sh
set -eu
: "${SHOWCASE_EXPIRES_AT:?A showcase expiry is required}"
deadline=$(date -u -d "$SHOWCASE_EXPIRES_AT" +%s)
remaining=$((deadline - $(date -u +%s)))
if [ "$remaining" -le 0 ]; then
  echo "The showcase review window has ended."
  exit 0
fi
echo "Showcase service will stop at $SHOWCASE_EXPIRES_AT."
set +e
timeout --signal=TERM --kill-after=30s "$remaining" "$@"
result=$?
if [ "$result" -eq 124 ]; then exit 0; fi
exit "$result"
