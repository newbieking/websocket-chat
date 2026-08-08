import { promises as fs } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from '../config/index.js'

// ════════════════════════════════════════════════════════════════════════════
//  OSS / STORAGE DESIGN
//
//  Files (images, attachments) are stored through a `Storage` abstraction.
//  `local` writes to disk and serves via /files; `s3` uploads to an
//  S3-compatible bucket (MinIO in dev, real S3 in prod). The driver is
//  selected by STORAGE_DRIVER. Callers receive a public URL only — storage
//  internals never leak to routes.
//
//  Names are content-hashed + dated so identical uploads dedupe and never
//  collide. The returned key is joined with STORAGE_PUBLIC_BASE to form the
//  client-facing URL.
// ════════════════════════════════════════════════════════════════════════════

export interface StoredFile {
  key: string
  url: string
  size: number
  mimetype: string
  originalName: string
}

export interface Storage {
  save(buffer: Buffer, filename: string, mime: string, dir: string): Promise<StoredFile>
  delete(key: string): Promise<void>
}

function hashName(buffer: Buffer, filename: string): string {
  const ext = path.extname(filename) || ''
  const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16)
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `${date}/${hash}${ext}`
}

// ── Local driver ──────────────────────────────────────────────────────────
class LocalStorage implements Storage {
  constructor(private root: string, private publicBase: string) {}

  async save(buffer: Buffer, filename: string, mime: string, dir: string): Promise<StoredFile> {
    const rel = path.join(dir, hashName(buffer, filename))
    const abs = path.join(this.root, rel)
    await fs.mkdir(path.dirname(abs), { recursive: true })
    await fs.writeFile(abs, buffer)
    const key = rel.replace(/\\/g, '/')
    const url = `${this.publicBase}/${key}`
    return { key, url, size: buffer.length, mimetype: mime, originalName: filename }
  }

  async delete(key: string) {
    const abs = path.join(this.root, key)
    await fs.unlink(abs).catch(() => undefined)
  }
}

// ── S3 driver (stub) ──────────────────────────────────────────────────────
// Implement with @aws-sdk/client-s3 + @aws-sdk/lib-storage for production.
// The interface is intentionally identical so swapping is local to this file.
class S3Storage implements Storage {
  constructor() {
    if (!config.storage.s3.bucket) {
      throw new Error('S3_STORAGE misconfigured: set S3_BUCKET et al.')
    }
    throw new Error('S3 storage driver not implemented. See src/storage/index.ts')
  }
  async save(): Promise<StoredFile> { throw new Error('not impl') }
  async delete(): Promise<void> {}
}

export function createStorage(): Storage {
  switch (config.storage.driver) {
    case 's3':
      return new S3Storage()
    case 'local':
    default:
      return new LocalStorage(config.storage.localDir, config.storage.publicBase)
  }
}

export const storage = createStorage()
