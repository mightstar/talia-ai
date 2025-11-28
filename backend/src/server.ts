import express from 'express';
import cors from 'cors';
import { config } from './config';
import db, { initDatabase } from './database';
import logger from './utils/logger';
import { AppointmentMonitorService } from './services/appointment-monitor.service';

import patientsRouter from './routes/patients.routes';
import appointmentsRouter from './routes/appointments.routes';
import ticketsRouter from './routes/tickets.routes';
import aiRouter from './routes/ai.routes';
import voiceRouter from './routes/voice.routes';
import webhooksRouter from './routes/webhooks.routes';

initDatabase();

AppointmentMonitorService.start();
logger.info('Appointment monitoring service started');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  logger.info('Incoming request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
  });
  next();
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    clinic: config.clinic.name,
  });
});

app.use('/api/patients', patientsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/voice', voiceRouter);
app.use('/api/webhooks', webhooksRouter);

app.post('/api/monitor/check-now', async (req, res) => {
  try {
    logger.info('Manual appointment check triggered');
    const result = await AppointmentMonitorService.checkNow();
    res.json({
      success: true,
      ...result,
      message: `Checked appointments: contacted ${result.contacted} appointments`,
    });
  } catch (error) {
    logger.error('Error in manual appointment check', { error });
    res.status(500).json({ error: 'Failed to check appointments' });
  }
});

app.get('/api/monitor/appointment/:id', (req, res) => {
  try {
    const status = AppointmentMonitorService.getAppointmentStatus(req.params.id);
    
    if (!status) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    
    res.json(status);
  } catch (error) {
    logger.error('Error getting appointment status', { error });
    res.status(500).json({ error: 'Failed to get appointment status' });
  }
});

app.get('/api/monitor/no-shows', (req, res) => {
  try {
    const appointments = db.prepare(`
      SELECT 
        a.*,
        p.firstName,
        p.lastName,
        p.phone
      FROM appointments a
      LEFT JOIN patients p ON a.patientId = p.id
      WHERE a.status = 'no-show'
      ORDER BY a.scheduledTime DESC
    `).all();
    
    res.json(appointments);
  } catch (error) {
    logger.error('Error getting no-show appointments', { error });
    res.status(500).json({ error: 'Failed to get no-show appointments' });
  }
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err, path: req.path });
  res.status(500).json({
    error: 'Internal server error',
    message: config.nodeEnv === 'development' ? err.message : undefined,
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.listen(config.port, () => {
  logger.info(`Server running on port ${config.port}`);
  logger.info(`Clinic: ${config.clinic.name}`);
  logger.info(`Environment: ${config.nodeEnv}`);
});

export default app;
