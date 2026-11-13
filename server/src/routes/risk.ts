import { Router, Request, Response, NextFunction } from 'express';
import { searchPorts, findRoute } from '../services/portService';
import {
  getRiskScore, getRiskDepartures, getRiskOutlook,
  getMarineGrid, getStormCells, getVessels,
} from '../services/riskService';
import { getAdvice } from '../services/adviceService';
import rateLimit from 'express-rate-limit';

const router = Router();

const adviceLimiter = rateLimit({ windowMs: 60_000, max: 10 });

// GET /ports?q=
router.get('/ports', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = (req.query['q'] as string) ?? '';
    const ports = await searchPorts(q);
    res.json(ports);
  } catch (err) { next(err); }
});

// GET /routes?from=&to=
router.get('/routes', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const from = req.query['from'] as string;
    const to = req.query['to'] as string;
    if (!from || !to) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'from and to required' } }); return; }
    const route = await findRoute(from, to);
    res.json(route);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /risk/score?routeId=&date=&time=
router.get('/risk/score', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, date, time } = req.query as Record<string, string>;
    if (!routeId || !date || !time) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId, date and time required' } }); return; }
    const result = await getRiskScore(routeId, date, time);
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /risk/departures?routeId=&date=
router.get('/risk/departures', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, date } = req.query as Record<string, string>;
    if (!routeId || !date) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId and date required' } }); return; }
    const result = await getRiskDepartures(routeId, date);
    res.json(result);
  } catch (err) { next(err); }
});

// GET /risk/outlook?routeId=&days=7
router.get('/risk/outlook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, days } = req.query as Record<string, string>;
    if (!routeId) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId required' } }); return; }
    const result = await getRiskOutlook(routeId, days ? parseInt(days) : 7);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /advice
router.post('/advice', adviceLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, date, time, lang } = req.body as { routeId: string; date: string; time: string; lang: 'en' | 'bn' };
    if (!routeId || !date || !time) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId, date and time required' } }); return; }

    const riskData = await getRiskScore(routeId, date, time);
    const r = riskData as { score: number; level: string; reasons: { waveHeightM: number; windKmh: number; rainPct: number } };
    const advice = await getAdvice({ routeId, date, time, lang: lang ?? 'en', score: r.score, level: r.level, reasons: r.reasons });
    res.json(advice);
  } catch (err) { next(err); }
});

// GET /map/marine-grid?bbox=&time=
router.get('/map/marine-grid', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { bbox, time } = req.query as Record<string, string>;
    if (!bbox) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'bbox required' } }); return; }
    const result = await getMarineGrid(bbox, time ?? new Date().toISOString());
    res.json(result);
  } catch (err) { next(err); }
});

// GET /map/storm-cells?bbox=
router.get('/map/storm-cells', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { bbox } = req.query as Record<string, string>;
    if (!bbox) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'bbox required' } }); return; }
    const result = await getStormCells(bbox);
    res.json(result);
  } catch (err) { next(err); }
});

// GET /map/vessels?routeId=&date=
router.get('/map/vessels', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, date } = req.query as Record<string, string>;
    if (!routeId || !date) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId and date required' } }); return; }
    const result = await getVessels(routeId, date);
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
