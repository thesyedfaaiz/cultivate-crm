#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/cultivate-crm}"
PUBLIC_ORIGIN="${PUBLIC_ORIGIN:-http://3.144.34.28}"

cd "$APP_DIR"

echo "==> Installing dependencies"
npm install --prefix server
npm install --prefix client

echo "==> Building server + client"
npm run build --prefix server
# Client uses relative /api via nginx; no VITE_API_URL needed
npm run build --prefix client

echo "==> Ensuring uploads dir"
mkdir -p "$APP_DIR/server/uploads"

if [[ ! -f "$APP_DIR/server/.env" ]]; then
  echo "ERROR: missing $APP_DIR/server/.env — create it first."
  exit 1
fi

echo "==> Configuring nginx"
sudo cp "$APP_DIR/scripts/nginx-cultivate-crm.conf" /etc/nginx/sites-available/cultivate-crm
sudo ln -sfn /etc/nginx/sites-available/cultivate-crm /etc/nginx/sites-enabled/cultivate-crm
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
# Re-attach Let's Encrypt if a cert already exists (plain conf above is HTTP-only).
if sudo test -d /etc/letsencrypt/live/app.cultivateworld.com && command -v certbot >/dev/null 2>&1; then
  echo "==> Restoring HTTPS certificate"
  sudo certbot --nginx -d app.cultivateworld.com --non-interactive --reinstall --redirect || true
fi

echo "==> Starting API with pm2"
cd "$APP_DIR/server"
pm2 delete cultivate-crm-api 2>/dev/null || true
pm2 start dist/server.js --name cultivate-crm-api --cwd "$APP_DIR/server"
pm2 save
sudo env PATH="$PATH" pm2 startup systemd -u ubuntu --hp /home/ubuntu | tail -n 1 | bash || true

echo "==> Health check"
sleep 2
curl -fsS "$PUBLIC_ORIGIN/health" || curl -fsS http://127.0.0.1:5000/health
echo
echo "Deploy complete. Open: $PUBLIC_ORIGIN"
