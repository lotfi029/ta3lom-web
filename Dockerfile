# ta3lom-web — prerendered static site served by nginx.
#
# Built by GitHub Actions (vps-deploy.yml) and pushed to ghcr.io/lotfi029/ta3lom-web. The build
# stage prerenders every route and needs the LIVE API (ADR-002):
#   - scripts/routes.mjs fetches slugs from $API_URL (the workflow passes https://api.ta3lom.sa);
#   - the prerender calls environment.production.ts's https://api.ta3lom.sa.
# For a local build against the stub API: docker build --build-arg API_URL=http://host.docker.internal:3000 .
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
ENV API_URL=$API_URL \
    NODE_OPTIONS=--max-old-space-size=3072
RUN echo "ta3lom-web build ${BUILD_ID}" && npm run build
# deploy/.htaccess stays the single source of the CSP; nginx gets a generated copy.
RUN node docker/gen-nginx-csp.mjs > /tmp/csp.conf

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /tmp/csp.conf /etc/nginx/snippets/csp.conf
COPY --from=build /app/dist/ta3lom/browser /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ar/ || exit 1
