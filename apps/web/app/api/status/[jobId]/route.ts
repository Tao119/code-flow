import { NextResponse } from 'next/server'
import { getJobResult } from '@/lib/job-store'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params

  const job = getJobResult(jobId)
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  return NextResponse.json({
    jobId,
    ...job,
  })
}
