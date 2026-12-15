#!/bin/sh
# Start script for a hosted preview (e.g. Render). The free host's disk is wiped on every restart,
# so the database is created and seeded at boot when it doesn't exist yet.
set -e
export DATABASE_PATH="${DATABASE_PATH:-./data/app.db}"
export APP_URL="${APP_URL:-$RENDER_EXTERNAL_URL}"
if [ ! -f "$DATABASE_PATH" ]; then npx tsx scripts/seed.ts; fi
exec npx next start -p "${PORT:-3000}"
