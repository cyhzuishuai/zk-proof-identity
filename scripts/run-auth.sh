#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/auth-service"
# shellcheck disable=SC1091
source "$ROOT/scripts/load-env.sh"
load_env .env
exec go run ./cmd/server
