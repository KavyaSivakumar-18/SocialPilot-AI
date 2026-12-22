import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { AppError } from './errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
export const IMAGES_DIR = path.join(UPLOADS_ROOT, 'images');
export const VIDEOS_DIR = path.join(UPLOADS_ROOT, 'videos');

[UPLOADS_ROOT, IMAGES_DIR, VIDEOS_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Strict MIME -> safe extension allowlist (prevents spoofed .html/.svg uploads)
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const isVideo = file.mimetype.startsWith('video/');
    cb(null, isVideo ? VIDEOS_DIR : IMAGES_DIR);
  },
  filename: (req, file, cb) => {
    const safeExt = MIME_TO_EXT[file.mimetype] || '.bin';
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${safeExt}`;
    cb(null, safeName);
  },
});

export const uploadMedia = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB (supports Reels/short MP4 videos)
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype in MIME_TO_EXT) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          'Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, MP4, MOV, WEBM.',
          400
        )
      );
    }
  },
});
