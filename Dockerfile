# One image serves both processes: web (default command) and worker (`npm run worker`).
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
# Chromium renders uploaded HTML templates.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx playwright-core install --with-deps chromium
COPY . .
# Build-time placeholders only; real values are supplied when the container runs.
RUN APP_BASE_URL=https://build.invalid DATABASE_URL=postgresql://build:build@127.0.0.1/build REDIS_URL=redis://127.0.0.1 npm run build
ENV NODE_ENV=production
RUN mkdir -p /app/.storage && chown -R node:node /app/.storage /app/.next
USER node
EXPOSE 3100
CMD ["npm", "start"]
