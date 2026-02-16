// In-memory job storage for development
// In production, use Redis or a database

interface JobResult {
  readonly status: string
  readonly trace?: unknown
  readonly error?: string
}

const jobs = new Map<string, JobResult>()

export function getJobResult(jobId: string): JobResult | undefined {
  return jobs.get(jobId)
}

export function setJobResult(jobId: string, result: JobResult) {
  jobs.set(jobId, result)
  // Auto-cleanup after 5 minutes
  setTimeout(() => jobs.delete(jobId), 5 * 60 * 1000)
}
