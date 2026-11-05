#!/usr/bin/env bash
# Menjalankan stack demo BAutomate HRIS Lite: Postgres + API + Frontend.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
API_PORT=5181
FE_PORT=5180

echo "== 1/4 container PostgreSQL =="
if docker ps --format '{{.Names}}' | grep -qx hris-postgres; then
  echo "container hris-postgres sudah jalan"
else
  docker start hris-postgres >/dev/null 2>&1 || docker run -d \
    --name hris-postgres \
    -e POSTGRES_USER=hris -e POSTGRES_PASSWORD=hris -e POSTGRES_DB=hris \
    -p 5434:5432 postgres:16-alpine >/dev/null
  sleep 5
fi

echo "== 2/4 dependensi =="
[ -d "$ROOT/server/node_modules" ] || (cd "$ROOT/server" && npm install --silent)
[ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm install --silent)

echo "== 3/4 API (port $API_PORT) =="
if curl -sf "http://localhost:$API_PORT/api/health" >/dev/null 2>&1; then
  echo "API sudah jalan"
else
  (cd "$ROOT/server" && setsid npm start > "$ROOT/hris-api.log" 2>&1 < /dev/null &)
  sleep 4
fi
curl -sf "http://localhost:$API_PORT/api/health" >/dev/null && echo "API siap" || { echo "API gagal start, cek $ROOT/hris-api.log"; exit 1; }

echo "== 4/4 Frontend (port $FE_PORT) =="
if curl -sf "http://localhost:$FE_PORT/" >/dev/null 2>&1; then
  echo "frontend sudah jalan"
else
  (cd "$ROOT" && setsid npm run dev > "$ROOT/hris-fe.log" 2>&1 < /dev/null &)
  sleep 4
fi

echo
echo "Frontend : http://localhost:$FE_PORT"
echo "API      : http://localhost:$API_PORT/api"
echo "Database : postgres://hris:hris@localhost:5434/hris"
echo
echo "Akun demo:"
echo "  admin@demo-indonesia.co.id    / Admin123!"
echo "  manager@demo-indonesia.co.id  / Manager123!"
echo "  karyawan@demo-indonesia.co.id / Karyawan123!"
