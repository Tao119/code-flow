export const CONFIG = {
  port: Number(process.env['PORT'] ?? 3001),
  dockerSocket: process.env['DOCKER_SOCKET'] ?? '/var/run/docker.sock',

  // Container limits
  container: {
    memoryBytes: 256 * 1024 * 1024, // 256MB
    nanoCpus: 500_000_000, // 0.5 CPU
    pidsLimit: 64,
    timeoutMs: 30_000, // 30 seconds
    tmpfsSizeMb: 10,
  },

  // Docker images per language
  images: {
    python: 'codeflow-python:latest',
    javascript: 'codeflow-javascript:latest',
    typescript: 'codeflow-typescript:latest',
    c: 'codeflow-c-cpp:latest',
    cpp: 'codeflow-c-cpp:latest',
    csharp: 'codeflow-csharp:latest',
    rust: 'codeflow-rust:latest',
    go: 'codeflow-go:latest',
  } as Record<string, string>,

  // Rate limiting
  rateLimit: {
    maxPerMinute: 10,
    maxPerHour: 100,
  },
} as const
