import { config } from '../config/index.js'

type Level = 'info' | 'warn' | 'error' | 'debug'

function stamp(): string {
  return new Date().toISOString()
}

function log(level: Level, msg: string, meta?: unknown) {
  const line = `[${stamp()}] ${level.toUpperCase()} ${msg}`
  if (meta !== undefined) {
    // eslint-disable-next-line no-console
    console.log(line, meta)
  } else {
    // eslint-disable-next-line no-console
    console.log(line)
  }
}

export const logger = {
  info: (m: string, meta?: unknown) => log('info', m, meta),
  warn: (m: string, meta?: unknown) => log('warn', m, meta),
  error: (m: string, meta?: unknown) => log('error', m, meta),
  debug: (m: string, meta?: unknown) => {
    if (config.nodeEnv === 'development') log('debug', m, meta)
  },
}
