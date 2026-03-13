FROM node:20-slim

RUN npm install -g pnpm@9

# Install base tools and language runtimes
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    python3 \
    python3-minimal \
    gcc \
    g++ \
    gdb \
    libc6-dev \
    curl \
    wget \
    lldb \
  && rm -rf /var/lib/apt/lists/*

# Install Go (official binary, Debian's is too old)
RUN curl -fsSL https://go.dev/dl/go1.22.5.linux-amd64.tar.gz | tar -C /usr/local -xz
ENV PATH="/usr/local/go/bin:${PATH}"

# Install Rust toolchain
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable --profile minimal
ENV PATH="/root/.cargo/bin:${PATH}"

# Install Delve for Go debugging
RUN GOBIN=/usr/local/bin go install github.com/go-delve/delve/cmd/dlv@latest

# Install .NET SDK 8.0
RUN wget -q https://dot.net/v1/dotnet-install.sh -O /tmp/dotnet-install.sh \
  && chmod +x /tmp/dotnet-install.sh \
  && /tmp/dotnet-install.sh --channel 8.0 --install-dir /usr/share/dotnet \
  && ln -s /usr/share/dotnet/dotnet /usr/local/bin/dotnet \
  && rm /tmp/dotnet-install.sh
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1

WORKDIR /app

# Copy workspace config
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./

# Copy packages needed by executor
COPY packages/trace-format/ packages/trace-format/
COPY apps/executor/ apps/executor/

# Copy all tracers
COPY packages/tracers/python/tracer.py apps/executor/tracers/python/tracer.py
COPY packages/tracers/javascript/ apps/executor/tracers/javascript/
COPY packages/tracers/c-cpp/ apps/executor/tracers/c-cpp/
COPY packages/tracers/rust/ apps/executor/tracers/rust/
COPY packages/tracers/go/ apps/executor/tracers/go/
COPY packages/tracers/csharp/ apps/executor/tracers/csharp/

# Install executor dependencies
RUN pnpm install --frozen-lockfile --filter @code-flow/executor...

# Install JavaScript tracer dependencies (Babel)
RUN cd apps/executor/tracers/javascript && npm install --omit=dev

ENV PORT=8080
ENV EXECUTOR_MODE=direct
EXPOSE 8080

WORKDIR /app/apps/executor
CMD ["npx", "tsx", "src/index.ts"]
