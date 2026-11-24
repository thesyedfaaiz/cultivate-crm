#!/usr/bin/env bash
# Run on the Lightsail box (browser SSH) AFTER:
# 1) DNS A for app -> 3.22.48.249
# 2) DELETE the AAAA record for "app" (Hostinger IPv6 causes 403)
# 3) Lightsail Networking firewall allows HTTPS (443)
set -euo pipefail

DOMAIN=app.cultivateworld.com
APP=~/apps/cultivate-crm
EMAIL=ops.cultivateworld@gmail.com

echo "==> Updating nginx site for $DOMAIN"
sudo tee /etc/nginx/sites-available/cultivate-crm >/dev/null <<EOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name $DOMAIN;

    client_max_body_size 25m;

    root $APP/client/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location /uploads/ {
        proxy_pass http://127.0.0.1:5000/uploads/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location /health {
        proxy_pass http://127.0.0.1:5000/health;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

sudo ln -sfn /etc/nginx/sites-available/cultivate-crm /etc/nginx/sites-enabled/cultivate-crm
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

echo "==> Installing certbot if needed"
sudo apt-get update -y
sudo apt-get install -y certbot python3-certbot-nginx

echo "==> Requesting Let's Encrypt certificate"
sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect

echo "==> Updating app env for HTTPS"
ENV_FILE=$APP/server/.env
sed -i "s|^CLIENT_ORIGIN=.*|CLIENT_ORIGIN=https://$DOMAIN|" "$ENV_FILE"
if grep -q '^COOKIE_SECURE=' "$ENV_FILE"; then
  sed -i 's|^COOKIE_SECURE=.*|COOKIE_SECURE=true|' "$ENV_FILE"
else
  echo 'COOKIE_SECURE=true' >> "$ENV_FILE"
fi
grep -E '^(CLIENT_ORIGIN|COOKIE_SECURE|NODE_ENV)=' "$ENV_FILE"

pm2 restart cultivate-crm-api --update-env
sleep 2
curl -fsS http://127.0.0.1:5000/health
echo
curl -fsSI "https://$DOMAIN/health" | head -n 15
echo
echo "Done. Open https://$DOMAIN"
