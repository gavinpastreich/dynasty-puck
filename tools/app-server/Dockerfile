# The league server in a container (staging prototype). How to run it on a host: docs/APP_GOING_LIVE.md, "Run it on a
# host". Built from the repository's top folder:
#
#   docker build -f tools/app-server/Dockerfile -t dynasty-puck-league .
#   docker run -d --name league -p 8800:8800 -v dp-league:/league dynasty-puck-league
#   docker logs league        (the commissioner's setup key, until the league is set up)
#
# The image holds the app (index.html, assets/) and the league server at the version it was built from, plus the data
# files as they were then. At start and every hour after (DP_DATA_EVERY_MIN) it fetches the data folder from the
# repository's main branch (DP_DATA_REPO, DP_DATA_BRANCH), where the nightly build puts it, so the clock scores the
# week with the latest NHL game logs. The league itself (league.json, codes, backups) lives on the /league volume.
FROM node:22-alpine
RUN apk add --no-cache git rsync tini
WORKDIR /app
COPY index.html manifest.json ./
COPY assets ./assets
COPY data ./data
COPY tools/app-server ./tools/app-server
RUN mkdir -p /league && chown -R node:node /league /app/data
USER node
ENV PORT=8800 DP_DATA_REPO=https://github.com/gavinpastreich/dynasty-puck.git DP_DATA_BRANCH=main DP_DATA_EVERY_MIN=60
EXPOSE 8800
VOLUME /league
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s CMD wget -qO- "http://127.0.0.1:${PORT}/api/status" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--", "/bin/sh", "/app/tools/app-server/container-start.sh"]
