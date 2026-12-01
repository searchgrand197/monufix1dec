#!/usr/bin/env bash
# Update /root/smartledger from git without replacing the VPS database, .env,
# or WhatsApp session. Run this on the server:
#   bash /root/smartledger/deploy.sh
set -euo pipefail

APP_DIR="/root/smartledger"
DATA_DIR="/root/smartledger-data"
BRANCH="${BRANCH:-main}"

if [ ! -d "$APP_DIR/.git" ]; then
  echo "Expected a git checkout at $APP_DIR" >&2
  exit 1
fi

cd "$APP_DIR"
mkdir -p "$DATA_DIR"

preserve() {
  local src="$1"
  local dest="$2"
  if [ -e "$src" ]; then
    rm -rf "$dest"
    cp -a "$src" "$dest"
    echo "Saved $(basename "$src") -> $dest"
  fi
}

restore() {
  local src="$1"
  local dest="$2"
  if [ -e "$src" ]; then
    rm -rf "$dest"
    cp -a "$src" "$dest"
    echo "Restored $(basename "$dest") from the VPS copy"
  fi
}

echo "Keeping the VPS database and secrets outside git..."
preserve "$APP_DIR/db.sqlite3" "$DATA_DIR/db.sqlite3"
preserve "$APP_DIR/.env" "$DATA_DIR/.env"
preserve "$APP_DIR/message-sender/.baileys_auth" "$DATA_DIR/baileys_auth"

# Drop local edits to files git still tracks so pull can fast-forward.
# The copies above are what get written back.
if [ -f "$APP_DIR/db.sqlite3" ]; then
  git checkout -- db.sqlite3 || true
fi
if [ -f "$APP_DIR/.env" ]; then
  git checkout -- .env || true
fi

echo "Pulling $BRANCH..."
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "Putting the VPS database back (git copy is not used)..."
restore "$DATA_DIR/db.sqlite3" "$APP_DIR/db.sqlite3"
restore "$DATA_DIR/.env" "$APP_DIR/.env"
restore "$DATA_DIR/baileys_auth" "$APP_DIR/message-sender/.baileys_auth"

if [ ! -f "$APP_DIR/db.sqlite3" ]; then
  echo "No VPS database was found to restore." >&2
  exit 1
fi

PY="python3"
if [ -x "$APP_DIR/venv/bin/python" ]; then
  PY="$APP_DIR/venv/bin/python"
fi

echo "Installing Python dependencies..."
"$PY" -m pip install -r "$APP_DIR/requirements.txt"

echo "Applying migrations only (no seed, no database replace)..."
"$PY" "$APP_DIR/manage.py" migrate --noinput

if [ -f "$APP_DIR/frontend/package.json" ]; then
  echo "Building frontend..."
  (cd "$APP_DIR/frontend" && npm install && npm run build)
fi

restart_unit() {
  local name="$1"
  if command -v systemctl >/dev/null 2>&1 && systemctl cat "$name" >/dev/null 2>&1; then
    systemctl restart "$name"
    echo "Restarted systemd unit $name"
    return 0
  fi
  return 1
}

if restart_unit smartledger || restart_unit monufix || restart_unit gunicorn; then
  :
elif pgrep -f "gunicorn config.wsgi" >/dev/null 2>&1; then
  pkill -f "gunicorn config.wsgi" || true
  sleep 1
  if [ -x "$APP_DIR/venv/bin/gunicorn" ]; then
    nohup "$APP_DIR/venv/bin/gunicorn" config.wsgi:application --bind 0.0.0.0:8000 --workers 3 \
      >> "$APP_DIR/gunicorn.log" 2>&1 &
    echo "Restarted gunicorn"
  fi
else
  echo "Code updated. Restart the app process if it is not managed by systemd."
fi

# An old sender keeps port 8787 and the new code never loads, so no QR appears.
if command -v fuser >/dev/null 2>&1; then
  fuser -k 8787/tcp >/dev/null 2>&1 || true
fi
pkill -f "message-sender/server.js" >/dev/null 2>&1 || true
echo "Stopped any WhatsApp sender on port 8787"

echo "Deploy finished. VPS database was kept at $APP_DIR/db.sqlite3"
