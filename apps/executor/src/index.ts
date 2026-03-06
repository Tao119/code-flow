import http from 'node:http'
import { CONFIG } from './config.js'
import { executeDirect } from './direct-executor.js'

const USE_DOCKER = process.env['EXECUTOR_MODE'] === 'docker'

const server = http.createServer(async (req, res) => {
  // CORS headers
  const allowedOrigins = process.env['ALLOWED_ORIGINS'] ?? '*'
  res.setHeader('Access-Control-Allow-Origin', allowedOrigins)
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: 'ok', mode: USE_DOCKER ? 'docker' : 'direct' }))
    return
  }

  if (req.method === 'POST' && req.url === '/execute') {
    try {
      const body = await readBody(req)
      const { code, language, stdin } = JSON.parse(body)

      if (!code || !language) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'code and language are required' }))
        return
      }

      let trace
      if (USE_DOCKER) {
        const { sandboxManager } = await import('./sandbox-manager.js')
        trace = await sandboxManager.executeCode({ code, language, stdin })
      } else {
        trace = await executeDirect({ code, language, stdin })
      }

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ trace }))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal error'
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: message }))
    }
    return
  }

  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: 'Not found' }))
})

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = []
    req.on('data', (chunk) => chunks.push(chunk.toString()))
    req.on('end', () => resolve(chunks.join('')))
    req.on('error', reject)
  })
}

server.listen(CONFIG.port, () => {
  console.log(`Executor service running on port ${CONFIG.port}`)
})
