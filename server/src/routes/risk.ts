import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  listPorts, getRoute, getAllRoutes, riskScore, riskDepartures, riskOutlook,
  advice, marineGrid, stormCells, vessels,
} from '../controllers/riskController';

const router = Router();
const adviceLimiter = rateLimit({ windowMs: 60_000, max: 10 });

router.get('/ports', listPorts);
router.get('/routes/all', getAllRoutes);
router.get('/routes', getRoute);
router.get('/risk/score', riskScore);
router.get('/risk/departures', riskDepartures);
router.get('/risk/outlook', riskOutlook);
router.post('/advice', adviceLimiter, advice);
router.get('/map/marine-grid', marineGrid);
router.get('/map/storm-cells', stormCells);
router.get('/map/vessels', vessels);

export default router;
