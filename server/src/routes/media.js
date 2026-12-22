import express from 'express';
import fs from 'fs';
import path from 'path';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia, UPLOADS_ROOT } from '../middleware/upload.js';
import { AppError } from '../middleware/errorHandler.js';
import * as MediaAssetModel from '../models/MediaAsset.js';
import * as PostModel from '../models/Post.js';

const router = express.Router();
router.use(requireAuth);

function parseId(raw, label = 'ID') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(`Invalid ${label}.`, 400);
  return id;
}

router.get('/', async (req, res, next) => {
  try {
    const assets = await MediaAssetModel.listByUser(req.user.id, req.query.type || null);
    res.json({ assets });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', uploadMedia.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError('No media file uploaded.', 400);
    const isVideo = req.file.mimetype.startsWith('video/');
    const type = isVideo ? 'video' : 'image';
    const relativeUrl = `/uploads/${isVideo ? 'videos' : 'images'}/${req.file.filename}`;

    const asset = await MediaAssetModel.createMediaAsset({
      userId: req.user.id,
      type,
      url: relativeUrl,
      filename: req.file.originalname || req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      aspectRatio: req.body.aspectRatio || (isVideo ? '9:16' : '1:1'),
      source: 'uploaded',
      provider: 'user-upload',
    });

    res.status(201).json({ asset });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/assign', async (req, res, next) => {
  try {
    const assetId = parseId(req.params.id, 'media asset ID');
    const postId = parseId(req.body.postId, 'postId');

    const [asset, post] = await Promise.all([
      MediaAssetModel.findByIdAndUser(assetId, req.user.id),
      PostModel.findByIdAndUser(postId, req.user.id),
    ]);
    if (!asset) throw new AppError('Media asset not found.', 404);
    if (!post) throw new AppError('Post not found.', 404);

    const [updatedPost, updatedAsset] = await Promise.all([
      PostModel.updatePost(post.id, req.user.id, {
        mediaUrl: asset.url,
        mediaType: asset.type,
      }),
      MediaAssetModel.assignToPost(asset.id, req.user.id, post.id),
    ]);

    res.json({ post: updatedPost, asset: updatedAsset });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const asset = await MediaAssetModel.deleteMediaAsset(
      parseId(req.params.id, 'media asset ID'),
      req.user.id
    );
    if (!asset) throw new AppError('Media asset not found.', 404);

    if (asset.url?.startsWith('/uploads/')) {
      const diskPath = path.resolve(UPLOADS_ROOT, asset.url.replace(/^\/uploads\//, ''));
      if (diskPath.startsWith(UPLOADS_ROOT) && fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
    }
    res.json({ message: 'Media asset deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
