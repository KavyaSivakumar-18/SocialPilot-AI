import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import * as CampaignModel from '../models/Campaign.js';

const router = express.Router();
router.use(requireAuth);

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid campaign ID.', 400);
  return id;
}

router.get('/', async (req, res, next) => {
  try {
    const campaigns = await CampaignModel.listByUser(req.user.id);
    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pause', async (req, res, next) => {
  try {
    const campaign = await CampaignModel.updateStatus(parseId(req.params.id), req.user.id, 'Paused');
    if (!campaign) throw new AppError('Campaign not found.', 404);
    res.json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/resume', async (req, res, next) => {
  try {
    const campaign = await CampaignModel.updateStatus(
      parseId(req.params.id),
      req.user.id,
      'Scheduled'
    );
    if (!campaign) throw new AppError('Campaign not found.', 404);
    res.json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    // Foreign key ON DELETE SET NULL automatically detaches campaign_id on Posts
    const deleted = await CampaignModel.deleteCampaign(parseId(req.params.id), req.user.id);
    if (!deleted) throw new AppError('Campaign not found.', 404);
    res.json({ message: 'Campaign deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
