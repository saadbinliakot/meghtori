import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { searchPorts, findRoute, listAllRoutes } from '../services/portService';
import {
  getRiskScore, getRiskDepartures, getRiskOutlook,
  getMarineGrid, getStormCells, getVessels,
} from '../services/riskService';
import { getAdvice } from '../services/adviceService';
import { parseOrThrow } from '../utils/validate';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const timeStr = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');
const bboxStr = z.string().regex(
  /^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/,
  'Use minLat,minLon,maxLat,maxLon'
);

const portsQuerySchema = z.object({
  q: z.string().trim().max(60).default(''),
  from: z.string().trim().max(20).optional(),
});
const routesQuerySchema = z.object({ from: z.string().trim().min(2), to: z.string().trim().min(2) });
const riskScoreSchema = z.object({ routeId: z.string().trim().min(1), date: dateStr, time: timeStr });
const riskDeparturesSchema = z.object({ routeId: z.string().trim().min(1), date: dateStr });
const riskOutlookSchema = z.object({ routeId: z.string().trim().min(1), days: z.coerce.number().int().min(1).max(14).default(7) });
const adviceSchema = z.object({ routeId: z.string().trim().min(1), date: dateStr, time: timeStr, lang: z.enum(['en', 'bn']).default('en') });
const marineGridSchema = z.object({ bbox: bboxStr, time: z.string().optional() });
const stormCellsSchema = z.object({ bbox: bboxStr });
const vesselsSchema = z.object({ routeId: z.string().trim().min(1), date: dateStr });

export async function listPorts(req: Request, res: Response, next: NextFunction) {
  try {
    const { q, from } = parseOrThrow(portsQuerySchema, req.query);
    res.json(await searchPorts(q, from));
  } catch (err) {
    next(err);
  }
}

export async function getRoute(req: Request, res: Response, next: NextFunction) {
  try {
    const { from, to } = parseOrThrow(routesQuerySchema, req.query);
    res.json(await findRoute(from, to));
  } catch (err) {
    next(err);
  }
}

export async function getAllRoutes(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await listAllRoutes());
  } catch (err) {
    next(err);
  }
}

export async function riskScore(req: Request, res: Response, next: NextFunction) {
  try {
    const { routeId, date, time } = parseOrThrow(riskScoreSchema, req.query);
    res.json(await getRiskScore(routeId, date, time));
  } catch (err) {
    next(err);
  }
}

export async function riskDepartures(req: Request, res: Response, next: NextFunction) {
  try {
    const { routeId, date } = parseOrThrow(riskDeparturesSchema, req.query);
    res.json(await getRiskDepartures(routeId, date));
  } catch (err) {
    next(err);
  }
}

export async function riskOutlook(req: Request, res: Response, next: NextFunction) {
  try {
    const { routeId, days } = parseOrThrow(riskOutlookSchema, req.query);
    res.json(await getRiskOutlook(routeId, days));
  } catch (err) {
    next(err);
  }
}

export async function advice(req: Request, res: Response, next: NextFunction) {
  try {
    const { routeId, date, time, lang } = parseOrThrow(adviceSchema, req.body);
    const riskData = await getRiskScore(routeId, date, time) as {
      score: number;
      level: string;
      reasons: { waveHeightM: number; windKmh: number; rainPct: number };
    };
    res.json(await getAdvice({
      routeId, date, time, lang,
      score: riskData.score, level: riskData.level, reasons: riskData.reasons,
    }));
  } catch (err) {
    next(err);
  }
}

export async function marineGrid(req: Request, res: Response, next: NextFunction) {
  try {
    const { bbox, time } = parseOrThrow(marineGridSchema, req.query);
    res.json(await getMarineGrid(bbox, time ?? new Date().toISOString()));
  } catch (err) {
    next(err);
  }
}

export async function stormCells(req: Request, res: Response, next: NextFunction) {
  try {
    const { bbox } = parseOrThrow(stormCellsSchema, req.query);
    res.json(await getStormCells(bbox));
  } catch (err) {
    next(err);
  }
}

export async function vessels(req: Request, res: Response, next: NextFunction) {
  try {
    const { routeId, date } = parseOrThrow(vesselsSchema, req.query);
    res.json(await getVessels(routeId, date));
  } catch (err) {
    next(err);
  }
}
