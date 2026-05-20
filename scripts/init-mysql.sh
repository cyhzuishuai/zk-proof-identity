#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/scripts/load-env.sh"
load_env "$ROOT/auth-service/.env"

: "${MYSQL_USER:?请在 auth-service/.env 设置 MYSQL_USER}"
: "${MYSQL_DATABASE:?请在 auth-service/.env 设置 MYSQL_DATABASE}"

MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"

ARGS=(-h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER")
[[ -n "${MYSQL_PASSWORD:-}" ]] && ARGS+=(-p"$MYSQL_PASSWORD")

echo "创建数据库 $MYSQL_DATABASE @ $MYSQL_HOST:$MYSQL_PORT ..."
mysql "${ARGS[@]}" -e "CREATE DATABASE IF NOT EXISTS \`$MYSQL_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
echo "完成。Auth API 启动时会自动执行 migrations/001_init.sql"
