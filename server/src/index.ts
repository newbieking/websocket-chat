import http from 'node:http'
import { config } from './config/index.js'
import { createApp } from './app.js'
import { createSocketServer } from './realtime/socket.js'
import { logger } from './lib/logger.js'

async function main() {
  const app = createApp()
  const server = http.createServer(app)
  const io = createSocketServer(server)
  const host = '0.0.0.0'
  server.listen(config.port, host, () => {
    logger.info(`IM server listening on http://${host}:${config.port}`)
    logger.info(`CORS origin: ${config.clientOrigin}`)
    logger.info(`Storage: ${config.storage.driver} | Cache: ${config.cache.driver}`)
    logger.info(`Socket.IO ready`)
  })

  // Graceful shutdown: stop accepting new connections, then close transports.
  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down…`)
    io.close(() => {
      server.close(() => {
        process.exit(0)
      })
    })
    setTimeout(() => process.exit(1), 10_000).unref()
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

main().catch((e) => {
  logger.error('Fatal startup error', e)
  process.exit(1)
})
