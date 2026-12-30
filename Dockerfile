# syntax=docker/dockerfile:1
FROM node:20-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:20-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    WORKER_HEALTH_HOST=127.0.0.1 \
    WORKER_HEALTH_PORT=8765 \
    PORT=3000 \
    NEXT_HOST=0.0.0.0
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg fonts-dejavu-core python3 python3-venv ca-certificates tini bash \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/inmemori-venv
ENV PATH="/opt/inmemori-venv/bin:${PATH}"
WORKDIR /app
COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/src ./src
COPY --from=builder /app/next.config.mjs ./next.config.mjs
COPY workers ./workers
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r workers/requirements-render.txt
COPY start.sh ./start.sh
RUN chmod 0755 ./start.sh \
    && chown -R node:node /app /opt/inmemori-venv
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/app/start.sh"]
