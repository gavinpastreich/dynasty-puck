#!/bin/sh
# Starts the league server in its container (tools/app-server/Dockerfile; docs/APP_GOING_LIVE.md, "Run it on a host").
#
# Keeps /app/data current: right away and every DP_DATA_EVERY_MIN minutes (default 60; 0 = never) it fetches the
# data folder from DP_DATA_BRANCH of DP_DATA_REPO (a shallow copy of that folder only) and puts the files that changed
# in place, all at once at the end. The league clock reads the data files again when they change, so the week is
# scored with the nightly game logs, and the app the server serves shows tonight's numbers. If the repository can't be
# reached, the server keeps the copy it has (the image's, or the last one fetched).
#
# Settings, from the environment (docker run -e NAME=value, or the host's settings page):
#   PORT              where the server listens (8800)
#   DP_ORIGIN         the site's address, for browsers (--origin; default any)
#   DP_TRUST_PROXY    1 behind the host's HTTPS front, so the rate limits see real addresses (--trust-proxy)
#   DP_NTFY, DP_NTFY_TOKEN, DP_SITE_URL                  phone alerts (server.js reads these itself)
#   DP_SMTP, DP_MAIL_FROM, DP_PUBLIC_URL, DP_MAIL_GAP_MS  sign-in and alert emails
#   DP_BACKUP_CMD     run after each backup with DP_BACKUP set to the file, to copy it off the machine
# Anything after the image name on `docker run` is passed to server.js (for example --new-setup-key, or --restore
# latest with the server stopped: then this runs the restore and nothing else).
set -u
APP=/app
SRC=/tmp/dp-data
EVERY="${DP_DATA_EVERY_MIN:-60}"
REPO="${DP_DATA_REPO:-https://github.com/gavinpastreich/dynasty-puck.git}"
BRANCH="${DP_DATA_BRANCH:-main}"
export GIT_TERMINAL_PROMPT=0   # a repository that wants a password fails at once instead of waiting

for a in "$@"; do
  if [ "$a" = "--restore" ]; then exec node "$APP/tools/app-server/server.js" --root "$APP" --dir /league "$@"; fi
done

refresh() {
  if [ ! -d "$SRC/.git" ]; then
    rm -rf "$SRC"
    git clone -q --depth 1 --filter=blob:none --sparse --branch "$BRANCH" "$REPO" "$SRC" &&
      git -C "$SRC" sparse-checkout set data || return 1
  else
    git -C "$SRC" fetch -q --depth 1 origin "$BRANCH" && git -C "$SRC" reset -q --hard FETCH_HEAD || return 1
  fi
  [ -s "$SRC/data/league.js" ] || { echo "data: $BRANCH has no data/league.js; kept the copy here"; return 1; }
  n=$(rsync -rc --delay-updates --delete-delay --out-format='%n' "$SRC/data/" "$APP/data/" | grep -vc '/$')
  echo "data: $BRANCH $(git -C "$SRC" log -1 --format='%h, built %cI'): $n file(s) updated"
}

if [ "$EVERY" -gt 0 ] 2>/dev/null; then
  (
    while :; do
      refresh || echo "data: couldn't fetch $REPO ($BRANCH); the server keeps the copy it has"
      sleep $((EVERY * 60))
    done
  ) &
fi

set --  --root "$APP" --dir /league "$@"
[ -n "${DP_ORIGIN:-}" ] && set -- "$@" --origin "$DP_ORIGIN"
case "${DP_TRUST_PROXY:-}" in 1|true|yes) set -- "$@" --trust-proxy ;; esac
exec node "$APP/tools/app-server/server.js" "$@"
