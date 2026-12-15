#!/bin/sh
# Start script for a hosted preview (e.g. Render). The free host's disk is wiped on every restart,
# so the database is created and seeded at boot when it doesn't exist yet.
set -e
export DATABASE_PATH="${DATABASE_PATH:-./data/app.db}"
export APP_URL="${APP_URL:-$RENDER_EXTERNAL_URL}"
# `next build` can leave an empty database behind, so check for content rather than for the file.
HAS_CONTENT=$(node -e "try{const D=require('better-sqlite3');const d=new D(process.argv[1],{fileMustExist:true});console.log(d.prepare('SELECT COUNT(*) n FROM questions').get().n>0?1:0)}catch(e){console.log(0)}" "$DATABASE_PATH")
if [ "$HAS_CONTENT" != "1" ]; then npx tsx scripts/seed.ts || echo "Seeding at boot failed; /preview/<key> will seed on first visit."; fi
exec npx next start -p "${PORT:-3000}"
