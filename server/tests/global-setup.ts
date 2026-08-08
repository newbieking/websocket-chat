import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

// Run migrations against the test database once before the suite.
export default function setup() {
  rmSync('test.db', { force: true })
  execSync('npx prisma migrate deploy', { stdio: 'inherit' })
}
