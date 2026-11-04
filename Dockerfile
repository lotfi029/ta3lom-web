# ta3lom-web — prerendered static site served by nginx.
#
# Built by GitHub Actions (vps-deploy.yml) and pushed to ghcr.io/lotfi029/ta3lom-web. The build
# stage prerenders every route and needs the LIVE API (ADR-002):
#   - scripts/routes.mjs fetches slugs from $API_URL (the workflow passes https://api.ta3lom.sa);
#   - the prerender calls environment.production.ts's https://api.ta3lom.sa.
#
# Test builds: docker build --build-arg BUILD_MODE=ci -t ta3lom-web:test .
# That starts scripts/stub-api.mjs inside the build step and runs `build:ci` (environment.ci.ts →
# http://localhost:3000), so it needs no network and sends nothing to production. A local
# production-mode build would prerender against the live API from a home IP, which trips
# Hostinger's burst block (ta3lom-api DEPLOY.md, 403 cause 4). Never push a ci image: the workflow
# keeps the default.
#
# STORE_ENABLED (F9) must equal environment.storeEnabled in the environment file the build compiles
# (environment.production.ts, or environment.ci.ts for BUILD_MODE=ci); docker/gen-donate-redirect.mjs
# fails the build otherwise. Off by default — flip both at the store's go-live.
#
# BUILD_ID must change on every content rebuild. Without it Docker's layer cache reuses the old
# prerender whenever the source is unchanged, and published content never reaches the site.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# postinstall runs scripts/relax-ng-node-gate.mjs. It's harmless here: this image's Node is ≥ 24.15.
COPY scripts ./scripts
RUN npm ci
COPY . .
ARG API_URL=http://127.0.0.1:3000
ARG BUILD_ID=dev
ARG BUILD_MODE=production
ARG STORE_ENABLED=false
ENV API_URL=$API_URL \
    NODE_OPTIONS=--max-old-space-size=3072
RUN echo "ta3lom-web build ${BUILD_ID} (${BUILD_MODE})" && \
    if [ "$BUILD_MODE" = "ci" ]; then \
      (node scripts/stub-api.mjs > /tmp/stub.log 2>&1 &) && \
      for i in $(seq 1 30); do node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" && break; sleep 1; done && \
      API_URL=http://localhost:3000 npm run build:ci; \
    else npm run build; fi
# deploy/.htaccess stays the single source of the CSP; nginx gets a generated copy (of the built
# .htaccess, which carries the store API in connect-src when the store is on). The /donate → store
# 301s are generated from STORE_ENABLED, checked against the environment file.
RUN node docker/gen-nginx-csp.mjs > /tmp/csp.conf && \
    node docker/gen-donate-redirect.mjs --store-enabled="$STORE_ENABLED" --environment="$BUILD_MODE" > /tmp/donate-redirect.conf

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /tmp/csp.conf /etc/nginx/snippets/csp.conf
COPY --from=build /tmp/donate-redirect.conf /etc/nginx/snippets/donate-redirect.conf
COPY --from=build /app/dist/ta3lom/browser /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ar/ || exit 1
