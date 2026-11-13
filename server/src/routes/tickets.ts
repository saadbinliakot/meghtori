import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { getTicket, getTicketQR, getTicketPDF, getCalendarICS } from '../services/ticketService';

const router = Router();

function pid(req: Request): string { return req.params['id'] as string; }

router.get('/tickets/:id', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await getTicket(pid(req), req.user!.userId, req.user!.role);
    res.json(data);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

router.get('/tickets/:id/qr', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await getTicketQR(pid(req), req.user!.userId, req.user!.role, res);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

router.get('/tickets/:id/pdf', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await getTicketPDF(pid(req), req.user!.userId, req.user!.role, res);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

router.get('/bookings/:id/calendar.ics', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await getCalendarICS(pid(req), req.user!.userId, req.user!.role, res);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

export default router;
