# The auction room's server in a container. How to run it on a host: docs/AUCTION_ROOM.md, "Hosting". Built from the
# repository's top folder:
#
#   docker build -f tools/auction-server/Dockerfile -t dynasty-puck-auction .
#   docker run -d --name auction -p 8810:8810 -v dp-auction:/auction -e AUCTION_ORIGIN=https://gavinpastreich.github.io dynasty-puck-auction
#   docker logs auction        (the commissioner's setup key, until the auction is set up)
#
# The managers use the site as always (GitHub Pages); the container only holds the auction: passwords, every bid, the
# clocks and backups, on the /auction volume. Plain Node, no packages. AUCTION_SITE=1 also serves the site copy the
# image was built with (for a test without GitHub Pages; its data is as old as the image).
FROM node:22-alpine
RUN apk add --no-cache tini su-exec
WORKDIR /app
COPY index.html manifest.json ./
COPY assets ./assets
COPY data ./data
COPY tools/auction-server ./tools/auction-server
# Web Push and email for the alerts (shared with the league server)
COPY tools/app-server/webpush.js tools/app-server/mail.js ./tools/app-server/
RUN mkdir -p /auction && chown -R node:node /auction && chmod 755 /app/tools/auction-server/entrypoint.sh
ENV PORT=8810 AUCTION_DIR=/auction
EXPOSE 8810
VOLUME /auction
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s CMD wget -qO- "http://127.0.0.1:${PORT}/api/status" >/dev/null || exit 1
# starts as root only to hand a host's disk (Fly.io, Render) to the node user, then runs the server as node
ENTRYPOINT ["/sbin/tini", "--", "/app/tools/auction-server/entrypoint.sh"]
