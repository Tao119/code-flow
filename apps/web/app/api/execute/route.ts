import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { executeRequestSchema } from '@code-flow/trace-format'
import { executeLocally } from './local-executor'
import { checkRateLimit } from './rate-limit'

export async function POST(request: Request) {
  try {
    const headersList = await headers()
    const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
    const { allowed, remaining } = checkRateLimit(ip)

    if (!allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': '60', 'X-RateLimit-Remaining': '0' },
        },
      )
    }

    const body = await request.json()
    const parsed = executeRequestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues },
        { status: 400 },
      )
    }

    const { code, language, stdin } = parsed.data

    // In development, try local execution first (no Docker required)
    // In production, forward to the executor service
    const executorUrl = process.env['EXECUTOR_URL']

    if (executorUrl) {
      // Production: forward to executor service
      const res = await fetch(`${executorUrl}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language, stdin }),
      })

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Executor error' }))
        return NextResponse.json(error, { status: res.status })
      }

      const data = await res.json()
      return NextResponse.json(data)
    }

    // Development: execute locally (Python only for now)
    const trace = await executeLocally(code, language, stdin)
    return NextResponse.json({ trace })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
