import { Router, Request, Response } from 'express';
import { ScheduleService } from '../services/schedule.service';
import { z } from 'zod';
import logger from '../utils/logger';
import { config } from '../config';

const router = Router();

// Validation schemas
const createAppointmentSchema = z.object({
  patientId: z.string().uuid(),
  scheduledTime: z.string().datetime(),
  appointmentType: z.string().min(1),
  notes: z.string().optional(),
  duration: z.number().min(15).max(240).optional(),
});

const updateAppointmentSchema = z.object({
  scheduledTime: z.string().datetime().optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no-show', 'rescheduled']).optional(),
  notes: z.string().optional(),
});

router.get('/slots', async (req: Request, res: Response) => {
  try {
    const count = parseInt(req.query.count as string) || 5;
    const slots = ScheduleService.getAvailableSlots(count);
    res.json({
      slots: slots.map(slot => ({
        time: slot.toISOString(),
        formatted: slot.toLocaleString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZone: config.clinic.timezone,
        }),
      })),
    });
  } catch (error) {
    logger.error('Error in GET /api/appointments/slots', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const validatedData = createAppointmentSchema.parse(req.body);
    const appointment = ScheduleService.createAppointment(validatedData);
    res.status(201).json(appointment);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in POST /api/appointments', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const includeCompleted = req.query.includeCompleted === 'true';
    const appointments = ScheduleService.getPatientAppointments(patientId, includeCompleted);
    res.json(appointments);
  } catch (error) {
    logger.error('Error in GET /api/appointments/patient/:patientId', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const appointment = ScheduleService.getAppointmentById(id);
    
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    
    res.json(appointment);
  } catch (error) {
    logger.error('Error in GET /api/appointments/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const appointments = ScheduleService.getAllAppointments(limit);
    res.json(appointments);
  } catch (error) {
    logger.error('Error in GET /api/appointments', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const validatedData = updateAppointmentSchema.parse(req.body);
    const appointment = ScheduleService.updateAppointment(id, validatedData);
    res.json(appointment);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in PATCH /api/appointments/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/cancel', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const appointment = ScheduleService.cancelAppointment(id, reason);
    res.json(appointment);
  } catch (error) {
    logger.error('Error in POST /api/appointments/:id/cancel', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/no-show', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const appointment = await ScheduleService.markNoShow(id);
    res.json({
      ...appointment,
      message: 'Appointment marked as no-show. Automatic follow-up initiated.'
    });
  } catch (error) {
    logger.error('Error in POST /api/appointments/:id/no-show', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    ScheduleService.deleteAppointment(id);
    res.status(204).send();
  } catch (error) {
    logger.error('Error in DELETE /api/appointments/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
