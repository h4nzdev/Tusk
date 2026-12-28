import http from 'node:http';
import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { connectDb } from './config/db.js';
import { initSocket } from './utils/socket.js';
import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import updateRoutes from './routes/updateRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import clientRoutes from './routes/clientRoutes.js';
import bugRoutes from './routes/bugRoutes.js';
import githubRoutes from './routes/githubRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import autopilotRoutes from './routes/autopilotRoutes.js';
import workflowRoutes from './routes/workflowRoutes.js';
import dataRoutes from './routes/dataRoutes.js';
import toolRoutes from './routes/toolRoutes.js';
import { startScheduler, stopScheduler } from './services/schedulerService.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();
const port = Number(process.env.PORT || 5000);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  }),
);
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tusk-backend' });
});

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/updates', updateRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/client', clientRoutes);
app.use('/api/bugs', bugRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/autopilot', autopilotRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/data', dataRoutes);
app.use('/api/tools', toolRoutes);

app.use(notFound);
app.use(errorHandler);

const httpServer = http.createServer(app);
initSocket(httpServer, clientOrigin);

async function start() {
  try {
    await connectDb();
    await startScheduler();
    httpServer.listen(port, () => {
      console.log(`Tusk backend running on http://localhost:${port}`);
    });

    const shutdown = async () => {
      await stopScheduler().catch(() => {});
      process.exit(0);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

start();
