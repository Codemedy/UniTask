# UniTask — one container: front-end + API + SQLite database.
# No npm install is needed: the server uses only built-in Node.js modules.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    UNITASK_DB=/app/data/unitask.db \
    SEED_DEMO=true \
    UNITASK_IN_DOCKER=1 \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning

COPY . .
RUN mkdir -p /app/data

EXPOSE 8080
VOLUME ["/app/data"]

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/auth/me" >/dev/null || exit 1

# First start: create the database with the demo account (demo@unitask.app / demo1234).
# Later starts keep the existing data. Set SEED_DEMO=false to start with an empty database.
CMD ["sh", "-c", "if [ \"$SEED_DEMO\" != false ] && [ ! -f \"$UNITASK_DB\" ]; then node scripts/db-seed.js --db \"$UNITASK_DB\"; fi; exec node server/index.js"]
