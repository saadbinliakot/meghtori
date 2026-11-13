import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth';
import {
  openBoarding, getBoardingSummary, scanTicket, getScans,
  savePhotoCount, fixCount, confirmPenalties, getPenalties, getManifest,
} from '../services/boardingService';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function pid(req: Request): string { return req.params['id'] as string; }

// POST /trips/:id/boarding
router.post('/trips/:id/boarding', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const boarding = await openBoarding(pid(req), req.user!.userId);
    res.status(201).json(boarding);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /boardings/:id
router.get('/boardings/:id', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const summary = await getBoardingSummary(pid(req));
    res.json(summary);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /boardings/:id/scans
router.post('/boardings/:id/scans', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { qrToken } = req.body as { qrToken: string };
    if (!qrToken) { res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'qrToken required' } }); return; }
    const result = await scanTicket(pid(req), qrToken);
    res.status(result.result === 'valid' ? 200 : result.result === 'already_used' ? 409 : 422).json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /boardings/:id/scans
router.get('/boardings/:id/scans', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const scans = await getScans(pid(req));
    res.json(scans);
  } catch (err) { next(err); }
});

// POST /boardings/:id/photo-counts
router.post('/boardings/:id/photo-counts', requireAuth, requireRole('operator', 'admin'), upload.single('photo'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) { res.status(400).json({ error: { code: 'NO_FILE', message: 'photo field required' } }); return; }
    const estimatedCount = Math.floor(Math.random() * 30) + 20;
    const boxes = [{ x: 40, y: 100, w: 48, h: 70 }];
    await savePhotoCount(pid(req), estimatedCount);
    res.json({ estimatedCount, boxes });
  } catch (err) { next(err); }
});

// PATCH /boardings/:id/count
router.patch('/boardings/:id/count', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { count } = req.body as { count: number };
    if (count === undefined) { res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'count required' } }); return; }
    const result = await fixCount(pid(req), count);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /boardings/:id/penalties
router.post('/boardings/:id/penalties', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { count, fareEach, penaltyEach } = req.body as { count: number; fareEach: number; penaltyEach: number };
    if (!count || !fareEach || !penaltyEach) { res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'count, fareEach, penaltyEach required' } }); return; }
    const result = await confirmPenalties(pid(req), count, fareEach, penaltyEach);
    res.status(201).json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /boardings/:id/penalties
router.get('/boardings/:id/penalties', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const penalties = await getPenalties(pid(req));
    res.json(penalties);
  } catch (err) { next(err); }
});

// GET /boardings/:id/manifest
router.get('/boardings/:id/manifest', requireAuth, requireRole('operator', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const manifest = await getManifest(pid(req));
    res.json(manifest);
  } catch (err) { next(err); }
});

export default router;
