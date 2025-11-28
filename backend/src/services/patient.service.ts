import db from '../database';
import { Patient } from '../types';
import { v4 as uuidv4 } from 'uuid';
import logger, { auditLogger } from '../utils/logger';

export class PatientService {
  static findPatient(phone?: string, dateOfBirth?: string): Patient | null {
    try {
      let query = 'SELECT * FROM patients WHERE ';
      const params: any[] = [];
      
      if (phone) {
        query += 'phone = ?';
        params.push(phone);
      } else if (dateOfBirth) {
        query += 'dateOfBirth = ?';
        params.push(dateOfBirth);
      } else {
        return null;
      }
      
      const stmt = db.prepare(query);
      const patient = stmt.get(...params) as Patient | undefined;
      
      if (patient) {
        auditLogger.info('Patient record accessed', {
          patientId: patient.id,
          action: 'read',
        });
      }
      
      return patient || null;
    } catch (error) {
      logger.error('Error finding patient', { error, phone, dateOfBirth });
      throw error;
    }
  }
  
  static createPatient(data: Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>): Patient {
    try {
      // Check if patient already exists
      const existing = this.findPatient(data.phone, data.dateOfBirth);
      if (existing) {
        logger.warn('Attempted to create duplicate patient', { 
          phone: data.phone, 
          dateOfBirth: data.dateOfBirth 
        });
        return existing; // Return existing patient instead of creating duplicate
      }
      
      const now = new Date().toISOString();
      const patient: Patient = {
        id: uuidv4(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      
      const stmt = db.prepare(`
        INSERT INTO patients (
          id, firstName, lastName, dateOfBirth, phone, email,
          insuranceProvider, insurancePolicyNumber, reasonForVisit,
          isNewPatient, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        patient.id,
        patient.firstName,
        patient.lastName,
        patient.dateOfBirth,
        patient.phone,
        patient.email || null,
        patient.insuranceProvider || null,
        patient.insurancePolicyNumber || null,
        patient.reasonForVisit || null,
        patient.isNewPatient ? 1 : 0,
        patient.createdAt,
        patient.updatedAt
      );
      
      auditLogger.info('Patient record created', {
        patientId: patient.id,
        action: 'create',
      });
      
      logger.info('New patient created', { patientId: patient.id });
      return patient;
    } catch (error: any) {
      // Handle duplicate phone number (UNIQUE constraint violation)
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        logger.warn('Duplicate patient detected via constraint', { phone: data.phone });
        const existing = this.findPatient(data.phone, data.dateOfBirth);
        if (existing) {
          return existing;
        }
      }
      logger.error('Error creating patient', { error, data });
      throw error;
    }
  }
  
  static updatePatient(id: string, data: Partial<Patient>): Patient {
    try {
      const updates: string[] = [];
      const params: any[] = [];
      
      Object.entries(data).forEach(([key, value]) => {
        if (key !== 'id' && key !== 'createdAt' && value !== undefined) {
          updates.push(`${key} = ?`);
          params.push(value);
        }
      });
      
      updates.push('updatedAt = ?');
      params.push(new Date().toISOString());
      params.push(id);
      
      const stmt = db.prepare(`
        UPDATE patients SET ${updates.join(', ')} WHERE id = ?
      `);
      
      stmt.run(...params);
      
      auditLogger.info('Patient record updated', {
        patientId: id,
        action: 'update',
        fields: Object.keys(data),
      });
      
      const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(id) as Patient;
      return patient;
    } catch (error) {
      logger.error('Error updating patient', { error, id, data });
      throw error;
    }
  }
  
  static getAllPatients(limit = 100): Patient[] {
    try {
      const stmt = db.prepare('SELECT * FROM patients ORDER BY createdAt DESC LIMIT ?');
      return stmt.all(limit) as Patient[];
    } catch (error) {
      logger.error('Error getting all patients', { error });
      throw error;
    }
  }

  static deletePatient(id: string): void {
    try {
      const stmt = db.prepare('DELETE FROM patients WHERE id = ?');
      stmt.run(id);
      
      auditLogger.info('Patient record deleted', {
        patientId: id,
        action: 'delete',
      });
      
      logger.info('Patient deleted', { patientId: id });
    } catch (error) {
      logger.error('Error deleting patient', { error, id });
      throw error;
    }
  }
}
