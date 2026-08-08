import { Router } from 'express'
import multer from 'multer'
import path from 'node:path'
import { ok, asyncHandler, HttpError } from '../lib/http.js'
import { authenticate } from '../auth/middleware.js'
import { storage } from '../storage/index.js'
import { config } from '../config/index.js'

export const uploadRouter = Router()
uploadRouter.use(authenticate)

// Busboy (used by multer@1.x) decodes multipart field values — including
// the `filename` parameter — as latin1 by default, so non-ASCII names
// (中文, emoji, …) arrive mojibake. Re-interpret the bytes as UTF-8 to
// recover the original name. (multer@1.x does not forward Busboy's
// `defParamCharset: 'utf8'`, so this manual fix is the reliable path.)
function decodeFilename(name: string): string {
  // If the string already contains chars outside latin1, Busboy decoded it
  // as UTF-8 already (or the client sent pre-encoded UTF-8) — leave it.
  if (/[\u0100-\uFFFF]/.test(name)) return name
  try {
    return Buffer.from(name, 'latin1').toString('utf8')
  } catch {
    return name
  }
}

// ── Multer: buffer into memory, then hand off to the storage driver. ─────
//  Memory storage keeps the OSS abstraction clean (single write path) and
//  works for both local and S3. Size cap enforced here and by Express body
//  limit; the driver content-hashes the filename.
const MAX_BYTES = config.upload.maxFileMb * 1024 * 1024

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    // Allow common media + documents. Reject anything else explicitly.
    const allowed = /^image\/|^video\/|^audio\/|application\/pdf|application\/zip|application\/msword|application\/vnd\.openxmlformats|text\/plain/
    if (allowed.test(file.mimetype)) cb(null, true)
    else cb(new HttpError(415, `Unsupported file type: ${file.mimetype}`))
  },
})

// ── POST /upload/image ───────────────────────────────────────────────────
uploadRouter.post(
  '/image',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'No file provided')
    if (!req.file.mimetype.startsWith('image/')) throw new HttpError(415, 'Not an image')

    const stored = await storage.save(
      req.file.buffer,
      decodeFilename(req.file.originalname),
      req.file.mimetype,
      'images',
    )
    ok(res, stored, 201)
  }),
)

// ── POST /upload/file ───────────────────────────────────────────────────
uploadRouter.post(
  '/file',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'No file provided')

    const stored = await storage.save(
      req.file.buffer,
      decodeFilename(req.file.originalname),
      req.file.mimetype,
      'files',
    )
    ok(res, stored, 201)
  }),
)

// ── POST /upload/voice ──────────────────────────────────────────────────
//  Voice messages: recorded audio (webm/ogg/mp4) from the browser's
//  MediaRecorder. Stored under a dedicated prefix for easy cleanup/quota.
uploadRouter.post(
  '/voice',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'No file provided')
    if (!req.file.mimetype.startsWith('audio/')) throw new HttpError(415, 'Not an audio file')

    const stored = await storage.save(
      req.file.buffer,
      decodeFilename(req.file.originalname),
      req.file.mimetype,
      'voice',
    )
    ok(res, stored, 201)
  }),
)

// Helper: reject unexpected extension at runtime (belt & suspenders).
export function safeExt(name: string): string {
  const ext = path.extname(name).toLowerCase()
  const allow = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    '.zip', '.rar', '.7z', '.txt', '.md', '.csv', '.json', '.mp4', '.mp3',
  ])
  return allow.has(ext) ? ext : ''
}
