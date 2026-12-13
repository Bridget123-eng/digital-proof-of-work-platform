FROM node:22-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
# uses the lockfile when present (commit backend/package-lock.json for reproducible builds)
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY . .
# run as the unprivileged "node" user
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/ready || exit 1
CMD ["node", "server.js"]
