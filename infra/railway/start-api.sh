#!/bin/sh
set -eu
if [ "${RAILWAY_PROJECT_ID:-}" != "9444e790-e4d0-4bb8-be4b-cea3536159d3" ]; then
  echo "Refusing to migrate outside the isolated showcase project." >&2
  exit 1
fi
corepack pnpm --filter @wathiqa/api db:migrate
exec corepack pnpm --filter @wathiqa/api start
