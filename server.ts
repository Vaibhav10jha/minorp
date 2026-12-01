import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env';
import { connectDatabase } from './server/config/db';
import { seedInitialBusinessData } from './server/services/seedService';
import { startReminderCron } from './server/jobs/reminderCron';
import { apiLimiter } from './server/middleware/rateLimiter';
import { errorHandler } from './server/middleware/errorHandler';

import authRoutes from './server/routes/authRoutes';
import usersRoutes from './server/routes/usersRoutes';
import customersRoutes from './server/routes/customersRoutes';
import suppliersRoutes from './server/routes/suppliersRoutes';
import productsRoutes from './server/routes/productsRoutes';
import inventoryRoutes from './server/routes/inventoryRoutes';
import salesRoutes from './server/routes/salesRoutes';
import purchasesRoutes from './server/routes/purchasesRoutes';
import paymentsRoutes from './server/routes/paymentsRoutes';
import ledgersRoutes from './server/routes/ledgersRoutes';
import expensesRoutes from './server/routes/expensesRoutes';
import deliveriesRoutes from './server/routes/deliveriesRoutes';
import sitesRoutes from './server/routes/sitesRoutes';
import reportsRoutes from './server/routes/reportsRoutes';
import notificationsRoutes from './server/routes/notificationsRoutes';
import whatsappRoutes from './server/routes/whatsappRoutes';
import remindersRoutes from './server/routes/remindersRoutes';
import settingsRoutes from './server/routes/settingsRoutes';
import labourRoutes from './server/routes/labourRoutes';

async function startServer() {
  await connectDatabase();
  await seedInitialBusinessData();
  startReminderCron();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  const allowedOrigins = env.CORS_ORIGIN
    ? env.CORS_ORIGIN.split(',').map((s) => s.trim())
    : [env.APP_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.includes(origin) ||
          origin.endsWith('.run.app') ||
          origin.startsWith('http://localhost')
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Capture raw body for Meta WhatsApp Webhook HMAC-SHA256 verification
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', apiLimiter);

  // Mount modular REST APIs
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/customers', customersRoutes);
  app.use('/api/suppliers', suppliersRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/purchases', purchasesRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/ledgers', ledgersRoutes);
  app.use('/api/expenses', expensesRoutes);
  app.use('/api/deliveries', deliveriesRoutes);
  app.use('/api/sites', sitesRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/whatsapp', whatsappRoutes);
  app.use('/api/reminders', remindersRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/labour', labourRoutes);

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, service: 'MaterialX API', status: 'healthy' });
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ success: false, message: 'API route not found' });
  });

  // Frontend middleware / static serving
  if (env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[MaterialX Server] Running on http://0.0.0.0:${env.PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[MaterialX Fatal] Failed to start server:', err);
  process.exit(1);
});
