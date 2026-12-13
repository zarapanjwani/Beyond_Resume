# One image runs everything: the API and the built website. Works on any host that runs Docker.
FROM node:22-bookworm-slim AS build
ENV PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /app
COPY client/package*.json client/
RUN cd client && npm ci --no-audit --no-fund
COPY client client
RUN cd client && npm run build
COPY server/package*.json server/
RUN cd server && npm ci --no-audit --no-fund
COPY server server
RUN cd server && npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-core ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    CHROME_NO_SANDBOX=true \
    CLIENT_DIST=../client/dist
WORKDIR /app
COPY --from=build /app/server server
COPY --from=build /app/client/dist client/dist
USER node
WORKDIR /app/server
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://localhost:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
