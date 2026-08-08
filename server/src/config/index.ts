import dotenv from 'dotenv'
dotenv.config()

function required(key: string, fallback?: string): string {
  const v = process.env[key] ?? fallback
  if (v === undefined) throw new Error(`Missing env var: ${key}`)
  return v
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',

  databaseUrl: required('DATABASE_URL', 'file:./dev.db'),

  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret'),
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  },

  storage: {
    driver: (process.env.STORAGE_DRIVER ?? 'local') as 'local' | 's3',
    localDir: process.env.STORAGE_LOCAL_DIR ?? './uploads',
    // Relative path so the browser hits the same origin (or the Vite proxy in
    // dev) — no CORS dance for <img>/fetch. For S3, set STORAGE_PUBLIC_BASE
    // to the bucket URL (which should itself send permissive CORS headers).
    publicBase: process.env.STORAGE_PUBLIC_BASE ?? '/files',
    s3: {
      endpoint: process.env.S3_ENDPOINT ?? '',
      bucket: process.env.S3_BUCKET ?? '',
      region: process.env.S3_REGION ?? 'us-east-1',
      accessKey: process.env.S3_ACCESS_KEY ?? '',
      secretKey: process.env.S3_SECRET_KEY ?? '',
    },
  },

  cache: {
    driver: (process.env.CACHE_DRIVER ?? 'memory') as 'memory' | 'redis',
    redisUrl: process.env.REDIS_URL ?? '',
  },

  upload: {
    maxFileMb: Number(process.env.UPLOAD_MAX_FILE_MB ?? 20),
  },
} as const

export type Config = typeof config
