import http from 'node:http'
import { sandboxManager } from './sandbox-manager.js'
import { CONFIG } from './config.js'

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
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

      const trace = await sandboxManager.executeCode({ code, language, stdin })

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
