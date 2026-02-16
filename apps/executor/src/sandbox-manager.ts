import Docker from 'dockerode'
import { Readable } from 'stream'
import type { ExecutionTrace } from '@code-flow/trace-format'
import { CONFIG } from './config.js'

interface ExecutionJob {
  readonly code: string
  readonly language: string
  readonly stdin?: string
}

const docker = new Docker({ socketPath: CONFIG.dockerSocket })

export class SandboxManager {
  async executeCode(job: ExecutionJob): Promise<ExecutionTrace> {
    const image = CONFIG.images[job.language]
    if (!image) {
      throw new Error(`Unsupported language: ${job.language}`)
    }

    // Check if image exists
    try {
      await docker.getImage(image).inspect()
    } catch {
      throw new Error(
        `Docker image ${image} not found. Build it first with: docker build -t ${image} -f docker/${job.language}/Dockerfile .`,
      )
    }

    const container = await this.createContainer(job, image)

    try {
      // Copy user code into the container
      await this.copyToContainer(container, job.code, job.language)

      // Copy stdin if provided
      if (job.stdin) {
        await this.copyStdinToContainer(container, job.stdin)
      }

      // Start container
      await container.start()

      // Wait for completion with timeout
      const output = await this.waitWithTimeout(container, CONFIG.container.timeoutMs)

      // Parse trace output
      return this.parseOutput(output, job)
    } finally {
      // Always clean up
      try {
        await container.stop({ t: 1 }).catch(() => {})
        await container.remove({ force: true })
      } catch {
        // Container may already be removed
      }
    }
  }

  private async createContainer(job: ExecutionJob, image: string) {
    const cmd = ['/code/main.' + getExtension(job.language)]
    if (job.stdin) {
      cmd.push('/code/stdin.txt')
    }

    return docker.createContainer({
      Image: image,
      Cmd: cmd,
      HostConfig: {
        Memory: CONFIG.container.memoryBytes,
        NanoCpus: CONFIG.container.nanoCpus,
        PidsLimit: CONFIG.container.pidsLimit,
        NetworkMode: 'none',
        ReadonlyRootfs: true,
        SecurityOpt: ['no-new-privileges'],
        CapDrop: ['ALL'],
        Tmpfs: {
          '/tmp': `rw,noexec,nosuid,size=${CONFIG.container.tmpfsSizeMb}m`,
        },
      },
      User: '1000',
      WorkingDir: '/code',
    })
  }

  private async copyToContainer(
    container: Docker.Container,
    code: string,
    language: string,
  ) {
    const fileName = `main.${getExtension(language)}`
    const tarBuffer = createTarBuffer(fileName, code)
    await container.putArchive(tarBuffer, { path: '/code' })
  }

  private async copyStdinToContainer(container: Docker.Container, stdin: string) {
    const tarBuffer = createTarBuffer('stdin.txt', stdin)
    await container.putArchive(tarBuffer, { path: '/code' })
  }

  private async waitWithTimeout(
    container: Docker.Container,
    timeoutMs: number,
  ): Promise<string> {
    return new Promise<string>(async (resolve, reject) => {
      const timer = setTimeout(async () => {
        try {
          await container.stop({ t: 1 })
        } catch {
          // ignore
        }
        reject(new Error('Execution timed out'))
      }, timeoutMs)

      try {
        const stream = await container.logs({
          follow: true,
          stdout: true,
          stderr: true,
        })

        const chunks: Buffer[] = []
        stream.on('data', (chunk: Buffer) => chunks.push(chunk))
        stream.on('end', () => {
          clearTimeout(timer)
          resolve(Buffer.concat(chunks).toString('utf-8'))
        })
        stream.on('error', (err: Error) => {
          clearTimeout(timer)
          reject(err)
        })

        // Also wait for the container to exit
        await container.wait()
        // Give a moment for logs to flush
        await new Promise((r) => setTimeout(r, 100))
      } catch (err) {
        clearTimeout(timer)
        reject(err)
      }
    })
  }

  private parseOutput(output: string, job: ExecutionJob): ExecutionTrace {
    // Docker log output may have header bytes (8 bytes per frame)
    // Strip them if present
    const cleanOutput = stripDockerLogHeaders(output)

    // Find JSON in the output
    const jsonStart = cleanOutput.indexOf('{')
    if (jsonStart === -1) {
      return createErrorTrace(job.code, job.language, 'No trace output produced')
    }

    const jsonStr = cleanOutput.slice(jsonStart).trim()
    try {
      return JSON.parse(jsonStr) as ExecutionTrace
    } catch {
      return createErrorTrace(job.code, job.language, 'Failed to parse trace output')
    }
  }
}

function getExtension(language: string): string {
  const extensions: Record<string, string> = {
    python: 'py',
    javascript: 'js',
    typescript: 'ts',
    c: 'c',
    cpp: 'cpp',
    csharp: 'cs',
    rust: 'rs',
    go: 'go',
  }
  return extensions[language] ?? 'txt'
}

function stripDockerLogHeaders(output: string): string {
  // Docker multiplexed stream has 8-byte headers
  // Try to detect and strip them
  const lines = output.split('\n')
  return lines
    .map((line) => {
      // Docker header: first byte is stream type (1=stdout, 2=stderr)
      // Bytes 5-8 are payload size in big-endian
      if (line.length > 8 && (line.charCodeAt(0) === 1 || line.charCodeAt(0) === 2)) {
        return line.slice(8)
      }
      return line
    })
    .join('\n')
}

function createErrorTrace(code: string, language: string, message: string): ExecutionTrace {
  return {
    code,
    language: language as ExecutionTrace['language'],
    steps: [],
    status: 'error',
    error: {
      type: 'TracerError',
      message,
    },
    metadata: {
      totalSteps: 0,
      executionTimeMs: 0,
      peakMemoryBytes: 0,
      runtimeVersion: 'unknown',
    },
  }
}

/**
 * Create a minimal tar archive buffer containing a single file.
 * Using a simple tar implementation to avoid extra dependencies.
 */
function createTarBuffer(fileName: string, content: string): Readable {
  const contentBuffer = Buffer.from(content, 'utf-8')
  const headerSize = 512
  const contentSize = contentBuffer.length
  const padding = (512 - (contentSize % 512)) % 512

  const header = Buffer.alloc(headerSize, 0)

  // File name (0-99)
  header.write(fileName, 0, Math.min(fileName.length, 100), 'utf-8')

  // File mode (100-107)
  header.write('0000644\0', 100, 8, 'utf-8')

  // Owner ID (108-115)
  header.write('0001000\0', 108, 8, 'utf-8')

  // Group ID (116-123)
  header.write('0001000\0', 116, 8, 'utf-8')

  // File size in octal (124-135)
  header.write(contentSize.toString(8).padStart(11, '0') + '\0', 124, 12, 'utf-8')

  // Modification time (136-147)
  const mtime = Math.floor(Date.now() / 1000)
  header.write(mtime.toString(8).padStart(11, '0') + '\0', 136, 12, 'utf-8')

  // Checksum placeholder (148-155) - spaces
  header.write('        ', 148, 8, 'utf-8')

  // Type flag (156) - '0' for regular file
  header.write('0', 156, 1, 'utf-8')

  // Calculate checksum
  let checksum = 0
  for (let i = 0; i < headerSize; i++) {
    checksum += header[i]!
  }
  header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'utf-8')

  // Build complete tar
  const endBlock = Buffer.alloc(1024, 0) // Two 512-byte blocks of zeros
  const paddingBuffer = Buffer.alloc(padding, 0)

  const tar = Buffer.concat([header, contentBuffer, paddingBuffer, endBlock])

  const readable = new Readable()
  readable.push(tar)
  readable.push(null)
  return readable
}

export const sandboxManager = new SandboxManager()
