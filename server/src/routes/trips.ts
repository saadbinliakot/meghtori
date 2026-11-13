import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import {
  listTrips, getTripById, getSeatMap, holdSeats, releaseHold,
} from '../services/tripService';
import {
  quoteBooking, createBooking, getMyBookings, getBookingById,
  rescheduleBooking, refundBooking,
} from '../services/bookingService';

const router = Router();

function pid(req: Request): string { return req.params['id'] as string; }

// GET /trips?routeId=&date=&seats=
router.get('/trips', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { routeId, date, seats } = req.query as Record<string, string>;
    if (!routeId || !date) { res.status(400).json({ error: { code: 'MISSING_PARAMS', message: 'routeId and date required' } }); return; }
    const trips = await listTrips(routeId, date, parseInt(seats ?? '1'));
    res.json(trips);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /trips/:id
router.get('/trips/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trip = await getTripById(pid(req));
    res.json(trip);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /trips/:id/seats
router.get('/trips/:id/seats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const map = await getSeatMap(pid(req));
    res.json(map);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /trips/:id/seat-holds
router.post('/trips/:id/seat-holds', requireAuth, requireRole('traveller', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { seats } = req.body as { seats: string[] };
    if (!seats || !Array.isArray(seats) || seats.length === 0) {
      res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'seats array required' } }); return;
    }
    const hold = await holdSeats(pid(req), req.user!.userId, seats);
    res.status(201).json({ holdId: hold.holdId, seats: hold.seats, expiresAt: hold.expiresAt });
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// DELETE /seat-holds/:id
router.delete('/seat-holds/:id', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await releaseHold(pid(req), req.user!.userId);
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /bookings/quote
router.post('/bookings/quote', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { holdId, guarantee } = req.body as { holdId: string; guarantee: boolean };
    const quote = await quoteBooking(holdId, req.user!.userId, guarantee ?? false);
    res.json(quote);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /bookings
router.post('/bookings', requireAuth, requireRole('traveller', 'admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { holdId, guarantee } = req.body as { holdId: string; guarantee: boolean };
    const result = await createBooking(holdId, req.user!.userId, guarantee ?? false);
    res.status(201).json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// GET /bookings/me
router.get('/bookings/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const bookings = await getMyBookings(req.user!.userId);
    res.json(bookings);
  } catch (err) { next(err); }
});

// GET /bookings/:id
router.get('/bookings/:id', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await getBookingById(pid(req), req.user!.userId, req.user!.role);
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /bookings/:id/reschedule
router.post('/bookings/:id/reschedule', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { newTripId } = req.body as { newTripId: string };
    const result = await rescheduleBooking(pid(req), req.user!.userId, newTripId);
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /bookings/:id/refund
router.post('/bookings/:id/refund', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await refundBooking(pid(req), req.user!.userId);
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

export default router;
