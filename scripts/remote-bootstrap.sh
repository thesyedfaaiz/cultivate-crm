#!/usr/bin/env bash
# First-time setup on a fresh Lightsail box after Node/nginx/pm2 are installed.
# Usage: bash scripts/remote-bootstrap.sh
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/cultivate-crm}"
PUBLIC_ORIGIN="${PUBLIC_ORIGIN:-http://3.144.34.28}"

cd "$APP_DIR"

if [[ ! -f server/.env ]]; then
  echo "Create server/.env before bootstrap (copy from .env.prod and set CLIENT_ORIGIN=$PUBLIC_ORIGIN)."
  exit 1
fi

npm ci --prefix server
npm ci --prefix client
npm run build --prefix server
npm run build --prefix client
mkdir -p server/uploads

sudo cp scripts/nginx-cultivate-crm.conf /etc/nginx/sites-available/cultivate-crm
sudo ln -sfn /etc/nginx/sites-available/cultivate-crm /etc/nginx/sites-enabled/cultivate-crm
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

cd server
pm2 delete cultivate-crm-api 2>/dev/null || true
pm2 start dist/server.js --name cultivate-crm-api --cwd "$APP_DIR/server"
pm2 save
sudo env PATH="$PATH" bash -c "pm2 startup systemd -u ubuntu --hp /home/ubuntu" | tail -n 1 | bash || true

curl -fsS http://127.0.0.1:5000/health
echo
echo "Open $PUBLIC_ORIGIN"
