FROM node:20-slim

RUN npm install -g pnpm@9

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-minimal \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy workspace config
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./

# Copy packages needed by executor
COPY packages/trace-format/ packages/trace-format/
COPY apps/executor/ apps/executor/

# Copy Python tracer
COPY packages/tracers/python/tracer.py apps/executor/tracers/python/tracer.py

# Install dependencies
RUN pnpm install --frozen-lockfile --filter @code-flow/executor...

ENV PORT=8080
ENV EXECUTOR_MODE=direct
EXPOSE 8080

WORKDIR /app/apps/executor
CMD ["npx", "tsx", "src/index.ts"]
