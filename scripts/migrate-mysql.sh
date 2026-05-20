#!/usr/bin/env bash
# 在已有数据库上执行表结构迁移（不创建 database）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
source "$ROOT/scripts/load-env.sh"
load_env "$ROOT/auth-service/.env"

: "${MYSQL_USER:?请在 auth-service/.env 设置 MYSQL_USER}"
: "${MYSQL_DATABASE:?请在 auth-service/.env 设置 MYSQL_DATABASE}"

MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
SQL_FILE="$ROOT/auth-service/migrations/001_init.sql"

ARGS=(-h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" "$MYSQL_DATABASE")
[[ -n "${MYSQL_PASSWORD:-}" ]] && ARGS=(-h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE")

echo "迁移表结构 → $MYSQL_DATABASE @ $MYSQL_HOST:$MYSQL_PORT"
mysql "${ARGS[@]}" < "$SQL_FILE"
echo "完成。已执行: $(basename "$SQL_FILE")"
