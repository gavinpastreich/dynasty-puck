#!/bin/sh
# Starts the auction server as the ordinary `node` user. Hosts that mount their disk owned by root (Fly.io volumes,
# Render disks, a folder on the machine) would leave that user unable to write it, so the data folder is handed over
# first; then root is dropped for good. Any arguments go to the server (e.g. --restore latest, --verify).
set -e
D="${AUCTION_DIR:-/auction}"
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$D"
  # only when something in it isn't node's already (a big folder isn't walked at every start)
  if [ -n "$(find "$D" ! -user node -print -quit 2>/dev/null)" ]; then chown -R node:node "$D"; fi
  chmod 700 "$D"
  exec su-exec node node /app/tools/auction-server/server.js "$@"
fi
exec node /app/tools/auction-server/server.js "$@"
