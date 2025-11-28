import { Router, Request, Response } from 'express';
import { TicketService } from '../services/ticket.service';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();

// Validation schemas
const createTicketSchema = z.object({
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
  type: z.enum(['missed-appointment', 'after-hours', 'follow-up', 'other']),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  details: z.object({
    reason: z.string().optional(),
    contactAttempts: z.number().optional(),
    rescheduleOffered: z.boolean().optional(),
    newAppointmentId: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const updateTicketSchema = z.object({
  status: z.enum(['open', 'in-progress', 'resolved', 'needs-human']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  details: z.object({
    reason: z.string().optional(),
    contactAttempts: z.number().optional(),
    rescheduleOffered: z.boolean().optional(),
    newAppointmentId: z.string().optional(),
    notes: z.string().optional(),
  }).optional(),
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const validatedData = createTicketSchema.parse(req.body);
    const ticket = TicketService.createTicket(validatedData);
    res.status(201).json(ticket);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in POST /api/tickets', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string | undefined;
    const limit = parseInt(req.query.limit as string) || 100;
    const tickets = TicketService.getAllTickets(status, limit);
    res.json(tickets);
  } catch (error) {
    logger.error('Error in GET /api/tickets', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const tickets = TicketService.getPatientTickets(patientId);
    res.json(tickets);
  } catch (error) {
    logger.error('Error in GET /api/tickets/patient/:patientId', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const validatedData = updateTicketSchema.parse(req.body);
    const ticket = TicketService.updateTicket(id, validatedData);
    res.json(ticket);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in PATCH /api/tickets/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    TicketService.deleteTicket(id);
    res.status(204).send();
  } catch (error) {
    logger.error('Error in DELETE /api/tickets/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
