import { spawn } from 'child_process'
import { writeFile, unlink, mkdtemp, rmdir } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import type { ExecutionTrace, SupportedLanguage } from '@code-flow/trace-format'
import { getFileExtension } from '@code-flow/trace-format'

const TIMEOUT_MS = 30_000
const TRACER_PATH = join(process.cwd(), '..', '..', 'packages', 'tracers')

/**
 * Execute code locally without Docker.
 * For development only - not secure for production use.
 */
export async function executeLocally(
  code: string,
  language: string,
  stdin?: string,
): Promise<ExecutionTrace> {
  switch (language) {
    case 'python':
      return executePython(code, stdin)
    case 'javascript':
    case 'typescript':
      return executeJavaScript(code, language, stdin)
    case 'c':
    case 'cpp':
      return executeCCpp(code, language, stdin)
    case 'rust':
      return executeRust(code, stdin)
    case 'go':
      return executeGo(code, stdin)
    case 'csharp':
      return executeCSharp(code, stdin)
    default:
      return createUnsupportedTrace(code, language as SupportedLanguage)
  }
}

async function executePython(code: string, stdin?: string): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const codeFile = join(tempDir, 'main.py')
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'python', 'tracer.py')
    const args = [tracerScript, codeFile]
    if (stdinFile) {
      args.push(stdinFile)
    }

    const output = await runProcess('python3', args, TIMEOUT_MS)
    return parseTraceOutput(output, code, 'python')
  } finally {
    // Clean up temp files
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await unlink(tempDir).catch(() => {})
  }
}

async function executeJavaScript(
  code: string,
  language: string,
  stdin?: string,
): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const ext = language === 'typescript' ? 'ts' : 'js'
  const codeFile = join(tempDir, `main.${ext}`)
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'javascript', 'tracer.mjs')
    const args = [tracerScript, codeFile]
    if (stdinFile) args.push(stdinFile)
    args.push(language)

    const output = await runProcess('node', args, TIMEOUT_MS)
    return parseTraceOutput(output, code, language as SupportedLanguage)
  } finally {
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await rmdir(tempDir).catch(() => {})
  }
}

async function executeCCpp(
  code: string,
  language: string,
  stdin?: string,
): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const ext = language === 'cpp' ? 'cpp' : 'c'
  const codeFile = join(tempDir, `main.${ext}`)
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'c-cpp', 'tracer.py')
    const args = ['python3', tracerScript, codeFile]
    if (stdinFile) args.push(stdinFile)
    args.push(language)

    const output = await runProcess(args[0]!, args.slice(1), TIMEOUT_MS)
    return parseTraceOutput(output, code, language as SupportedLanguage)
  } finally {
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await rmdir(tempDir).catch(() => {})
  }
}

async function executeRust(code: string, stdin?: string): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const codeFile = join(tempDir, 'main.rs')
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'rust', 'tracer.py')
    const args = [tracerScript, codeFile]
    if (stdinFile) args.push(stdinFile)

    const output = await runProcess('python3', args, TIMEOUT_MS)
    return parseTraceOutput(output, code, 'rust')
  } finally {
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await rmdir(tempDir).catch(() => {})
  }
}

async function executeGo(code: string, stdin?: string): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const codeFile = join(tempDir, 'main.go')
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'go', 'tracer.py')
    const args = [tracerScript, codeFile]
    if (stdinFile) args.push(stdinFile)

    const output = await runProcess('python3', args, TIMEOUT_MS)
    return parseTraceOutput(output, code, 'go')
  } finally {
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await rmdir(tempDir).catch(() => {})
  }
}

async function executeCSharp(code: string, stdin?: string): Promise<ExecutionTrace> {
  const tempDir = await mkdtemp(join(tmpdir(), 'codeflow-'))
  const codeFile = join(tempDir, 'main.cs')
  const stdinFile = stdin ? join(tempDir, 'stdin.txt') : undefined

  try {
    await writeFile(codeFile, code, 'utf-8')
    if (stdinFile && stdin) {
      await writeFile(stdinFile, stdin, 'utf-8')
    }

    const tracerScript = join(TRACER_PATH, 'csharp', 'tracer.py')
    const args = [tracerScript, codeFile]
    if (stdinFile) args.push(stdinFile)

    const output = await runProcess('python3', args, TIMEOUT_MS)
    return parseTraceOutput(output, code, 'csharp')
  } finally {
    await unlink(codeFile).catch(() => {})
    if (stdinFile) await unlink(stdinFile).catch(() => {})
    await rmdir(tempDir).catch(() => {})
  }
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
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
    return {
      code,
      language,
      steps: [],
      status: 'error',
      error: { type: 'TracerError', message: 'No trace output produced' },
      metadata: {
        totalSteps: 0,
        executionTimeMs: 0,
        peakMemoryBytes: 0,
        runtimeVersion: 'unknown',
      },
    }
  }

  try {
    return JSON.parse(output.slice(jsonStart)) as ExecutionTrace
  } catch {
    return {
      code,
      language,
      steps: [],
      status: 'error',
      error: { type: 'TracerError', message: 'Failed to parse trace output' },
      metadata: {
        totalSteps: 0,
        executionTimeMs: 0,
        peakMemoryBytes: 0,
        runtimeVersion: 'unknown',
      },
    }
  }
}

function createUnsupportedTrace(code: string, language: SupportedLanguage): ExecutionTrace {
  return {
    code,
    language,
    steps: [],
    status: 'error',
    error: {
      type: 'UnsupportedLanguage',
      message: `${language} is not yet supported in local development mode. Docker is required for this language.`,
    },
    metadata: {
      totalSteps: 0,
      executionTimeMs: 0,
      peakMemoryBytes: 0,
      runtimeVersion: 'unknown',
    },
  }
}
