import { spawn } from 'node:child_process'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ExecutionTrace, SupportedLanguage } from '@code-flow/trace-format'

const TIMEOUT_MS = 30_000
const TRACER_DIR = join(process.cwd(), 'tracers')

interface ExecutionJob {
  readonly code: string
  readonly language: string
  readonly stdin?: string
}

interface LanguageConfig {
  readonly command: string
  readonly tracerFile: string
  readonly extension: string
  readonly needsStdinPlaceholder?: boolean
  readonly suffixArgs?: readonly string[]
}

const LANGUAGE_CONFIG: Record<string, LanguageConfig> = {
  python: {
    command: 'python3',
    tracerFile: 'python/tracer.py',
    extension: 'py',
  },
  javascript: {
    command: 'node',
    tracerFile: 'javascript/tracer.mjs',
    extension: 'js',
    needsStdinPlaceholder: true,
    suffixArgs: ['javascript'],
  },
  typescript: {
    command: 'node',
    tracerFile: 'javascript/tracer.mjs',
    extension: 'ts',
    needsStdinPlaceholder: true,
    suffixArgs: ['typescript'],
  },
  c: {
    command: 'python3',
    tracerFile: 'c-cpp/tracer.py',
    extension: 'c',
    suffixArgs: ['c'],
  },
  cpp: {
    command: 'python3',
    tracerFile: 'c-cpp/tracer.py',
    extension: 'cpp',
    suffixArgs: ['cpp'],
  },
  rust: {
    command: 'python3',
    tracerFile: 'rust/tracer.py',
    extension: 'rs',
  },
  go: {
    command: 'python3',
    tracerFile: 'go/tracer.py',
    extension: 'go',
  },
  csharp: {
    command: 'python3',
    tracerFile: 'csharp/tracer.py',
    extension: 'cs',
  },
}

export async function executeDirect(job: ExecutionJob): Promise<ExecutionTrace> {
  const config = LANGUAGE_CONFIG[job.language]
  if (!config) {
    return createErrorTrace(job.code, job.language, `Unsupported language: ${job.language}`)
  }

  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))

  try {
    const codeFile = join(tempDir, `main.${config.extension}`)
    await writeFile(codeFile, job.code, 'utf-8')

    const stdinFile = join(tempDir, 'stdin.txt')
    const args = [join(TRACER_DIR, config.tracerFile), codeFile]

    // JS tracer expects: <code> <stdin> <language>
    // stdin slot must always be present when suffix args follow
    if (job.stdin || config.needsStdinPlaceholder) {
      await writeFile(stdinFile, job.stdin ?? '', 'utf-8')
      args.push(stdinFile)
    }

    if (config.suffixArgs) {
      args.push(...config.suffixArgs)
    }

    const output = await runProcess(config.command, args, TIMEOUT_MS)
    return parseTraceOutput(output, job.code, job.language as SupportedLanguage)
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }
}

function runProcess(command: string, args: readonly string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, [...args], {
      timeout: timeoutMs,
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    const chunks: string[] = []
    const errorChunks: string[] = []

    proc.stdout.on('data', (data) => chunks.push(data.toString()))
    proc.stderr.on('data', (data) => errorChunks.push(data.toString()))

    proc.on('close', (exitCode) => {
      const output = chunks.join('')
      if (output) {
        resolve(output)
      } else if (exitCode !== 0) {
        reject(new Error(`Process exited with code ${exitCode}: ${errorChunks.join('')}`))
      } else {
        resolve(output)
      }
    })

    proc.on('error', reject)
  })
}

function parseTraceOutput(output: string, code: string, language: SupportedLanguage): ExecutionTrace {
  const jsonStart = output.indexOf('{')
  if (jsonStart === -1) {
    return createErrorTrace(code, language, 'No trace output produced')
  }

  try {
    return JSON.parse(output.slice(jsonStart)) as ExecutionTrace
  } catch {
    return createErrorTrace(code, language, 'Failed to parse trace output')
  }
}

function createErrorTrace(code: string, language: string, message: string): ExecutionTrace {
  return {
    code,
    language: language as ExecutionTrace['language'],
    steps: [],
    status: 'error',
    error: { type: 'TracerError', message },
    metadata: {
      totalSteps: 0,
      executionTimeMs: 0,
      peakMemoryBytes: 0,
      runtimeVersion: 'unknown',
    },
  }
}
