#!/usr/bin/env bash
# Puts the auction server on a fresh Ubuntu (22.04 or later) or Debian (12 or later) machine, with HTTPS.
# docs/AUCTION_ROOM.md, "Hosting". On the machine, as root (or with sudo):
#
#   curl -fsSLO https://raw.githubusercontent.com/gavinpastreich/dynasty-puck/claude/happy-lamport-cxojhx/tools/auction-server/deploy/setup-vps.sh
#   less setup-vps.sh                    (read it first)
#   sudo bash setup-vps.sh auction.example.com
#
# Before: point the name (a DNS "A" record) at this machine's address, and open ports 80 and 443 in the host's
# firewall. Running it again is safe: it updates the code and restarts the server (a few seconds; the auction is kept).
#
# Options: --branch <git branch> (default below), --origin <site address>, --dir <install folder>, --no-firewall
# --draft <name>: the draft room too, beside the auction (docs/wip/DRAFT_ROOM.md, "Hosting"); once on, it stays on
set -euo pipefail

DOMAIN=""
DRAFT=""
BRANCH="${DP_BRANCH:-claude/happy-lamport-cxojhx}"   # the auction room's branch until it is on main
ORIGIN="https://gavinpastreich.github.io"
DIR="/opt/dynasty-puck"
REPO="https://github.com/gavinpastreich/dynasty-puck.git"
FIREWALL=1
while [ $# -gt 0 ]; do
  case "$1" in
    --branch) BRANCH="$2"; shift 2 ;;
    --origin) ORIGIN="$2"; shift 2 ;;
    --dir) DIR="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --no-firewall) FIREWALL=0; shift ;;
    --draft) DRAFT="${2:-}"; [ -n "$DRAFT" ] || { echo "--draft needs a name, e.g. --draft draft.example.com" >&2; exit 2; }; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    -*) echo "Unknown option: $1" >&2; exit 2 ;;
    *) DOMAIN="$1"; shift ;;
  esac
done
say() { printf '\n== %s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run it as root (sudo bash setup-vps.sh <domain>)"
[ -n "$DOMAIN" ] || die "give the server's name: sudo bash setup-vps.sh auction.example.com"
printf '%s' "$DOMAIN" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$' || die "\"$DOMAIN\" isn't a host name"
if [ -n "$DRAFT" ]; then
  printf '%s' "$DRAFT" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$' || die "\"$DRAFT\" isn't a host name"
  [ "${DRAFT,,}" != "${DOMAIN,,}" ] || die "the draft needs a name of its own (a second DNS record), not the auction's"
fi
. /etc/os-release
case "${ID:-}" in ubuntu|debian) ;; *) die "this script knows Ubuntu and Debian (found ${ID:-unknown}); see docs/AUCTION_ROOM.md for other hosts" ;; esac

say "Packages (git, curl, Docker with Compose)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git >/dev/null
if ! docker compose version >/dev/null 2>&1; then
  # Docker's own package repository (docs.docker.com/engine/install), for a current Docker with the Compose plugin
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi
if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then systemctl enable --now docker >/dev/null; fi
docker compose version

if [ "$FIREWALL" = 1 ] && command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  say "Firewall (ufw is on): allowing SSH, 80 and 443"
  ufw allow OpenSSH >/dev/null || ufw allow 22/tcp >/dev/null
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
fi

say "The code ($BRANCH) in $DIR"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch -q --depth 1 origin "$BRANCH"
  git -C "$DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  if [ -d "$REPO" ]; then git clone -q --branch "$BRANCH" "$REPO" "$DIR"; else git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$DIR"; fi
fi
git -C "$DIR" log -1 --format='%h %s (%cd)' --date=short
D="$DIR/tools/auction-server/deploy"
[ -f "$D/docker-compose.yml" ] || die "no tools/auction-server/deploy in branch $BRANCH"

say "Settings ($D/.env)"
if [ ! -f "$D/.env" ]; then
  sed -e "s#^AUCTION_DOMAIN=.*#AUCTION_DOMAIN=$DOMAIN#" -e "s#^AUCTION_ORIGIN=.*#AUCTION_ORIGIN=$ORIGIN#" "$D/env.example" > "$D/.env"
  chmod 600 "$D/.env"
  echo "written"
else
  grep -q "^AUCTION_DOMAIN=$DOMAIN\$" "$D/.env" || echo "kept the .env that was there (its AUCTION_DOMAIN: $(grep '^AUCTION_DOMAIN=' "$D/.env" | cut -d= -f2-))"
fi
if [ -n "$DRAFT" ]; then
  [ -f "$D/docker-compose.draft.yml" ] || die "branch $BRANCH has no draft room to host"
  if grep -q '^COMPOSE_FILE=' "$D/.env" && ! grep -q '^COMPOSE_FILE=.*docker-compose\.draft\.yml' "$D/.env"; then
    die "$D/.env has a COMPOSE_FILE of its own: add docker-compose.draft.yml to it, then run this again"
  fi
  if grep -q '^DRAFT_DOMAIN=' "$D/.env"; then
    grep -q "^DRAFT_DOMAIN=$DRAFT\$" "$D/.env" || echo "kept the draft's name that was there ($(grep '^DRAFT_DOMAIN=' "$D/.env" | tail -1 | cut -d= -f2-))"
  else
    printf '\nDRAFT_DOMAIN=%s\n' "$DRAFT" >> "$D/.env"
  fi
  grep -q '^COMPOSE_FILE=' "$D/.env" || echo "COMPOSE_FILE=docker-compose.yml:docker-compose.draft.yml" >> "$D/.env"
fi
# (on as well when an earlier run turned it on)
DRAFT=""
if grep -q '^COMPOSE_FILE=.*docker-compose\.draft\.yml' "$D/.env"; then DRAFT="$(grep '^DRAFT_DOMAIN=' "$D/.env" | tail -1 | cut -d= -f2- || true)"; fi

say "Does $DOMAIN point here?"
NAME_IPS="$( (getent ahostsv4 "$DOMAIN" 2>/dev/null || true) | awk '{print $1}' | sort -u | tr '\n' ' ')"
HERE_IPS="$(hostname -I 2>/dev/null || true)"
echo "  $DOMAIN -> ${NAME_IPS:-nothing yet}"
echo "  this machine's addresses: ${HERE_IPS:-unknown}"
[ -n "$NAME_IPS" ] || echo "  The name doesn't resolve yet: add the DNS A record. Caddy keeps trying and gets the certificate once it does."
if [ -n "$DRAFT" ]; then
  DRAFT_IPS="$( (getent ahostsv4 "$DRAFT" 2>/dev/null || true) | awk '{print $1}' | sort -u | tr '\n' ' ')"
  echo "  $DRAFT -> ${DRAFT_IPS:-nothing yet: it needs a DNS A record of its own}"
fi

cd "$D"
# ports 80 and 443 have to be free the first time (another web server on the machine is the usual reason they aren't)
if [ -z "$(docker compose ps -q --status running caddy 2>/dev/null || true)" ]; then
  for P in 80 443; do
    if command -v ss >/dev/null 2>&1; then HELD="$(ss -Hltnp "sport = :$P" 2>/dev/null || true)"
    else HELD="$( (exec 3<>"/dev/tcp/127.0.0.1/$P") 2>/dev/null && echo held || true)"; fi   # no ss here: does anything answer?
    if [ -n "$HELD" ]; then
      WHO="$(printf '%s' "$HELD" | grep -o '"[^"]*",pid=[0-9]*' | head -1 | sed 's/"\([^"]*\)",pid=\([0-9]*\)/\1, process \2/' || true)"
      die "port $P is already in use on this machine (${WHO:-program unknown}). Stop that program, or use a machine without another web server, then run this again. Nothing was started."
    fi
  done
fi

say "Build and start (the first build takes a minute or two)"
docker compose up -d --build
docker image prune -f >/dev/null 2>&1 || true

say "Waiting for https://$DOMAIN/api/status"
okay=0
for i in $(seq 1 60); do
  if curl -fsS -m 5 "https://$DOMAIN/api/status" >/dev/null 2>&1; then okay=1; break; fi
  sleep 3
done
if [ "$okay" = 1 ]; then
  echo "  HTTPS is up: $(curl -fsS -m 5 "https://$DOMAIN/api/status")"
else
  echo "  Not answering over HTTPS yet. Usually the DNS record or ports 80/443 (the host's firewall)."
  echo "  Caddy's log: docker compose -f $D/docker-compose.yml logs caddy | tail -20"
fi

say "Done"
KEY="$(docker compose logs auction 2>/dev/null | grep -o 'SETUP KEY: [^ ]*' | tail -1 | cut -d' ' -f3 || true)"
if [ -n "$KEY" ]; then
  ROOM="$(grep '^AUCTION_SITE_URL=' "$D/.env" | tail -1 | cut -d= -f2- || true)"; ROOM="${ROOM:-https://gavinpastreich.github.io/dynasty-puck/}"
  echo "  SETUP KEY: $KEY"
  echo "  Now open this link (only you: it holds the setup key), check the settings and press \"Create the auction\":"
  echo "  ${ROOM%/}/#/auction-setup?server=https%3A%2F%2F$DOMAIN&key=$KEY"
else
  echo "  The auction is already set up (no setup key printed). Status: https://$DOMAIN/api/status"
fi
echo "  Logs:    docker compose -f $D/docker-compose.yml logs -f auction"
echo "  Update:  sudo bash $D/setup-vps.sh $DOMAIN      (pulls the code, rebuilds, restarts in seconds)"
echo "  Backups: docker compose -f $D/docker-compose.yml exec auction ls /auction/backups"
if [ -n "$DRAFT" ]; then
  say "The draft room"
  okay=0
  for i in $(seq 1 60); do
    if curl -fsS -m 5 "https://$DRAFT/api/status" >/dev/null 2>&1; then okay=1; break; fi
    sleep 3
  done
  if [ "$okay" = 1 ]; then echo "  HTTPS is up: https://$DRAFT/api/status"
  else echo "  https://$DRAFT isn't answering yet. Usually its DNS record. The auction doesn't need it."; fi
  KEY="$(docker compose logs draft 2>/dev/null | grep -o 'SETUP KEY: [^ ]*' | tail -1 | cut -d' ' -f3 || true)"
  ROOM="$(grep '^AUCTION_SITE_URL=' "$D/.env" | tail -1 | cut -d= -f2- || true)"; ROOM="${ROOM:-https://gavinpastreich.github.io/dynasty-puck/}"
  if [ -n "$KEY" ]; then
    echo "  SETUP KEY of the draft: $KEY"
    echo "  Open ${ROOM%/}/#/draft-room?server=https%3A%2F%2F$DRAFT"
    echo "  then \"For the commissioner: set the league's draft up\", and type the key there."
  else
    echo "  The draft is already set up (no setup key printed)."
  fi
  echo "  Logs:    cd $D && docker compose logs -f draft"
  echo "  Backups: cd $D && docker compose exec draft ls /auction/backups"
fi
