import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import staticPlugin from '@fastify/static';

import { authRoutes } from './routes/auth';
import { organizationRoutes } from './routes/organizations';
import { buildingRoutes } from './routes/buildings';
import { staffRoutes } from './routes/staff';
import { contractRoutes } from './routes/contracts';
import { invoiceRoutes } from './routes/invoices';
import { meterReadingRoutes } from './routes/meterReadings';
import { paymentRoutes } from './routes/payments';
import { maintenanceRoutes } from './routes/maintenance';
import { chatRoutes } from './routes/chat';
import { announcementRoutes } from './routes/announcements';
import { parcelRoutes } from './routes/parcels';
import { settlementRoutes } from './routes/settlements';
import { reportRoutes } from './routes/reports';
import { startJobs } from './jobs';

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const app = Fastify({ logger: true });

app.register(cors, {
  origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  credentials: true,
});
app.register(cookie);
app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } }); // 10 MB
app.register(staticPlugin, { root: uploadsDir, prefix: '/uploads' });

app.register(authRoutes);
app.register(organizationRoutes);
app.register(buildingRoutes);
app.register(staffRoutes);
app.register(contractRoutes);
app.register(invoiceRoutes);
app.register(meterReadingRoutes);
app.register(paymentRoutes);
app.register(maintenanceRoutes);
app.register(chatRoutes);
app.register(announcementRoutes);
app.register(parcelRoutes);
app.register(settlementRoutes);
app.register(reportRoutes);

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  reply.code(error.statusCode ?? 500).send({ error: error.message ?? 'Internal server error' });
});

startJobs();

const port = parseInt(process.env.PORT ?? '3000', 10);
app.listen({ port, host: '0.0.0.0' }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});
