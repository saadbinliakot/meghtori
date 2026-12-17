import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { errorHandler } from './middleware/errorHandler';

// Routes
import authRoutes from './routes/auth';
import riskRoutes from './routes/risk';
import tripRoutes from './routes/trips';
import paymentRoutes from './routes/payments';
import ticketRoutes from './routes/tickets';
import boardingRoutes from './routes/boarding';
import module3Routes from './routes/module3';
import { teamModulesRouter } from './teamModules';

const app = express();
app.set('trust proxy', 1);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: process.env['CLIENT_URL'] ?? 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // for SSLCommerz form-posts
app.use(cookieParser());

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/v1', authRoutes);
app.use('/api/v1', riskRoutes);
app.use('/api/v1', tripRoutes);
app.use('/api/v1', paymentRoutes);
app.use('/api/v1', ticketRoutes);
app.use('/api/v1', boardingRoutes);
app.use('/api/v1/module3', module3Routes);
app.use('/api/v1/team-modules', teamModulesRouter);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

// ── Error handler (must be last) ──────────────────────────────────────────────
app.use(errorHandler);

export default app;
