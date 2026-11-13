import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { getPaymentById, handleSuccess, handleFail, handleCancel, handleIPN } from '../services/paymentService';

const router = Router();

function pid(req: Request): string { return req.params['id'] as string; }

router.post('/payments/sslcommerz/success', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await handleSuccess(req.body as Record<string, string>);
    res.redirect(`${process.env['CLIENT_URL'] ?? 'http://localhost:5173'}/payment/success`);
  } catch (err) { next(err); }
});

router.get('/payments/sslcommerz/success', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await handleSuccess(req.query as Record<string, string>);
    res.redirect(`${process.env['CLIENT_URL'] ?? 'http://localhost:5173'}/payment/success`);
  } catch (err) { next(err); }
});

router.post('/payments/sslcommerz/fail', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await handleFail(req.body as Record<string, string>);
    res.redirect(`${process.env['CLIENT_URL'] ?? 'http://localhost:5173'}/payment/fail`);
  } catch (err) { next(err); }
});

router.post('/payments/sslcommerz/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await handleCancel(req.body as Record<string, string>);
    res.redirect(`${process.env['CLIENT_URL'] ?? 'http://localhost:5173'}/payment/cancel`);
  } catch (err) { next(err); }
});

router.post('/payments/sslcommerz/ipn', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await handleIPN(req.body as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/payments/:id', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payment = await getPaymentById(pid(req), req.user!.userId, req.user!.role);
    res.json(payment);
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

export default router;
