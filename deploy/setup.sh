#!/bin/sh
# Creates deploy/.env with fresh secrets. Usage: sh deploy/setup.sh assets.example.com
set -eu
cd "$(dirname "$0")"
domain=${1:-}
if ! printf '%s' "$domain" | grep -Eq '^[a-z0-9-]+(\.[a-z0-9-]+)+$'; then
  echo 'Usage: sh deploy/setup.sh <domain>, such as assets.example.com' >&2
  exit 1
fi
if [ -e .env ]; then
  echo 'deploy/.env already exists, nothing changed.'
  exit 0
fi
umask 077
owner=$(openssl rand -hex 24)
app=$(openssl rand -hex 24)
jwt=$(openssl rand -hex 48)
key=$(openssl rand -base64 32)
sed -e "s|^DOMAIN=.*|DOMAIN=$domain|" \
  -e "s|^OWNER_DB_PASSWORD=.*|OWNER_DB_PASSWORD=$owner|" \
  -e "s|^APP_DB_PASSWORD=.*|APP_DB_PASSWORD=$app|" \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=$jwt|" \
  -e "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=$key|" \
  .env.example > .env.new
mv .env.new .env
echo 'Created deploy/.env. Keep a copy of it in a safe place away from this server:'
echo 'without its ENCRYPTION_KEY a backup can not open 2-step login and license keys.'
