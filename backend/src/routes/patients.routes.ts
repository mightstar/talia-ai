import { Router, Request, Response } from 'express';
import { PatientService } from '../services/patient.service';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();

// Validation schemas
const createPatientSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  phone: z.string().min(10),
  email: z.string().email().optional(),
  insuranceProvider: z.string().optional(),
  insurancePolicyNumber: z.string().optional(),
  reasonForVisit: z.string().optional(),
  isNewPatient: z.boolean().default(true),
});

const updatePatientSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  phone: z.string().min(10).optional(),
  email: z.string().email().optional(),
  insuranceProvider: z.string().optional(),
  insurancePolicyNumber: z.string().optional(),
  reasonForVisit: z.string().optional(),
  isNewPatient: z.boolean().optional(),
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const validatedData = createPatientSchema.parse(req.body);
    
    // Check if patient already exists
    const existing = PatientService.findPatient(validatedData.phone);
    if (existing) {
      return res.status(409).json({
        error: 'Patient already exists',
        patient: existing,
      });
    }
    
    const patient = PatientService.createPatient(validatedData);
    res.status(201).json(patient);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in POST /api/patients', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/search', async (req: Request, res: Response) => {
  try {
    const { phone, dateOfBirth } = req.query;
    
    if (!phone && !dateOfBirth) {
      return res.status(400).json({ error: 'Either phone or dateOfBirth is required' });
    }
    
    const patient = PatientService.findPatient(
      phone as string,
      dateOfBirth as string
    );
    
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }
    
    res.json(patient);
  } catch (error) {
    logger.error('Error in GET /api/patients/search', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const patients = PatientService.getAllPatients(limit);
    res.json(patients);
  } catch (error) {
    logger.error('Error in GET /api/patients', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const validatedData = updatePatientSchema.parse(req.body);
    
    const patient = PatientService.updatePatient(id, validatedData);
    res.json(patient);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in PATCH /api/patients/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    PatientService.deletePatient(id);
    res.status(204).send();
  } catch (error) {
    logger.error('Error in DELETE /api/patients/:id', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
