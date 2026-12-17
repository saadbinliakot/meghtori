import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { parseOrThrow } from '../utils/validate';
import { AlertPreference, SavedTrip, SosEvent } from '../models/Module3';

const router = Router();
router.use(requireAuth);

const preferenceSchema = z.object({
  webPush: z.boolean(),
  telegram: z.boolean(),
  telegramChatId: z.string().trim().max(100).optional().default(''),
  language: z.enum(['en', 'bn']),
});

const savedTripSchema = z.object({
  routeId: z.string().trim().min(1),
  fromCode: z.string().trim().min(1),
  toCode: z.string().trim().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  latestForecast: z.record(z.string(), z.unknown()).default({}),
});

const sosSchema = z.object({
  lat: z.number().finite(),
  lon: z.number().finite().min(-180).max(180),
  accuracyM: z.number().finite().min(0).default(0),
  emergencyContacts: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
});

router.get('/preferences', async (req, res, next) => {
  try {
    const preference = await AlertPreference.findOne({ userId: req.user!.userId });
    res.json(preference ?? { webPush: false, telegram: false, telegramChatId: '', language: 'en' });
  } catch (error) { next(error); }
});

router.put('/preferences', async (req, res, next) => {
  try {
    const input = parseOrThrow(preferenceSchema, req.body);
    const preference = await AlertPreference.findOneAndUpdate(
      { userId: req.user!.userId },
      { $set: { ...input, userId: req.user!.userId } },
      { upsert: true, new: true }
    );
    res.json(preference);
  } catch (error) { next(error); }
});

router.get('/trips', async (req, res, next) => {
  try {
    res.json(await SavedTrip.find({ userId: req.user!.userId }).sort({ savedAt: -1 }).limit(30));
  } catch (error) { next(error); }
});

router.post('/trips', async (req, res, next) => {
  try {
    const input = parseOrThrow(savedTripSchema, req.body);
    const trip = await SavedTrip.findOneAndUpdate(
      { userId: req.user!.userId, routeId: input.routeId, date: input.date, time: input.time },
      { $set: { ...input, userId: req.user!.userId } },
      { upsert: true, new: true }
    );
    res.status(201).json(trip);
  } catch (error) { next(error); }
});

router.delete('/trips/:id', async (req, res, next) => {
  try {
    await SavedTrip.deleteOne({ _id: req.params.id, userId: req.user!.userId });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.post('/sos', async (req, res, next) => {
  try {
    const input = parseOrThrow(sosSchema, req.body);
    const event = await SosEvent.create({ ...input, userId: req.user!.userId, status: 'queued' });
    res.status(201).json(event);
  } catch (error) { next(error); }
});

router.post('/sos/:id/sent', async (req, res, next) => {
  try {
    const event = await SosEvent.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { status: 'sent', sentAt: new Date() } },
      { new: true }
    );
    res.json(event);
  } catch (error) { next(error); }
});

export default router;
