#!/usr/bin/env bash
set -euo pipefail

required=(
  DATABASE_URL
  APP_URL
  AUTH_SECRET
  ADMIN_EMAIL
  ADMIN_INITIAL_PASSWORD
  STORAGE_ENDPOINT
  STORAGE_BUCKET
  STORAGE_ACCESS_KEY_ID
  STORAGE_SECRET_ACCESS_KEY
  LIVEKIT_URL
  LIVEKIT_API_KEY
  LIVEKIT_API_SECRET
)

missing=0
for name in "${required[@]}"; do
  if [ -z "${!name:-}" ]; then
    echo "Missing $name"
    missing=1
  fi
done

if [ "$missing" -ne 0 ]; then
  exit 1
fi

echo "AmahLink environment looks complete."
