import { PrismaClient } from '@prisma/client'
import { config } from '../config/index.js'

// Single shared Prisma client. In dev, reuse across HMR reloads to avoid
// exhausting connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: config.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  })

if (config.nodeEnv !== 'production') globalForPrisma.prisma = prisma
