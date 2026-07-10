FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml turbo.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages packages
RUN pnpm install --frozen-lockfile=false

FROM deps AS build
COPY . .
ENV DATABASE_URL=postgresql://postgres:postgres@localhost:5432/amahlink_build
RUN pnpm --filter @amahlink/web prisma generate
RUN pnpm --filter @amahlink/web build
RUN mkdir -p apps/web/.next/standalone/apps/web/.next
RUN cp -R apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static
RUN cp -R apps/web/public apps/web/.next/standalone/apps/web/public

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
COPY --from=build /app ./
EXPOSE 3000
CMD ["node", "scripts/start-railway.mjs"]
