#!/usr/bin/env bash
# Deploys recon-api on the EC2 server. GitHub Actions pipes this file over SSH:
#   ssh ubuntu@<server> 'bash -s -- staging' < scripts/deploy.sh
# It can also be run by hand on the server: bash ~/recon-api/scripts/deploy.sh staging
#
# Set RUN_MIGRATIONS=1 to apply pending Prisma migrations. Off by default because the
# database is shared with other environments.
set -euo pipefail

BRANCH="${1:-staging}"
APP_DIR="${APP_DIR:-$HOME/recon-api}"
PORT="${PORT:-8670}"

# Non-interactive SSH sessions don't read .bashrc, so load nvm (Node + PM2) explicitly.
export NVM_DIR="$HOME/.nvm"
# shellcheck source=/dev/null
. "$NVM_DIR/nvm.sh"

cd "$APP_DIR"
echo "==> Deploying $BRANCH ($(date -u +%FT%TZ))"

git fetch --prune origin
git checkout -q "$BRANCH"
# The server never has its own edits (.env and dist are git-ignored), so match the remote exactly.
git reset --hard "origin/$BRANCH"
echo "==> At $(git log --oneline -1)"

npm ci --no-audit --no-fund
npx prisma generate

if [ "${RUN_MIGRATIONS:-0}" = "1" ]; then
  echo "==> Applying migrations"
  npx prisma migrate deploy
fi

npm run build

pm2 startOrReload ecosystem.config.js --update-env
pm2 save

# A 401 from /users/me means the app is up and answering.
echo "==> Waiting for the API on :$PORT"
for _ in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/v1/users/me" || true)
  if [ "$code" != "000" ] && [ "${code:0:1}" != "5" ]; then
    echo "==> Healthy (HTTP $code)"
    exit 0
  fi
  sleep 2
done

echo "!! API did not come up. Recent logs:"
pm2 logs recon-api --lines 50 --nostream || true
exit 1
