import { defineConfig } from 'vitest/config'
import { execSync } from 'node:child_process'

// Use an isolated test database so we never touch dev.db. Setting env here
// (before tests/workers load) ensures the Prisma client picks it up.
process.env.DATABASE_URL = 'file:./test.db'
process.env.NODE_ENV = 'test'
process.env.JWT_ACCESS_SECRET = 'test-access-secret'
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'
process.env.JWT_ACCESS_TTL = '15m'
process.env.JWT_REFRESH_TTL = '7d'
process.env.CACHE_DRIVER = 'memory'
process.env.STORAGE_DRIVER = 'local'
process.env.STORAGE_LOCAL_DIR = './test-uploads'
process.env.STORAGE_PUBLIC_BASE = 'http://localhost:4000/files'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    globalSetup: './tests/global-setup.ts',
    // SQLite is single-writer; running test files in parallel against the same
    // test.db causes lock contention (SQLITE_BUSY → intermittent 500s). Force
    // sequential execution.
    fileParallelism: false,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
})
