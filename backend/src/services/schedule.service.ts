import db from '../database';
import { Appointment } from '../types';
import { v4 as uuidv4 } from 'uuid';
import logger, { auditLogger } from '../utils/logger';
import { config } from '../config';
import twilio from 'twilio';
import { TicketService } from './ticket.service';

export class ScheduleService {
  private static createLocalDate(year: number, month: number, day: number, hour: number, minute: number = 0): Date {
    // Create date string in clinic timezone format
    // Month is 0-indexed in JS, but we pass 1-indexed
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
    
    // Parse as if it's in the clinic timezone
    // For America/New_York, offset is -05:00 (EST) or -04:00 (EDT)
    // We'll use a simple approach: assume EST offset (-05:00) for now
    const offset = '-05:00';
    return new Date(dateStr + offset);
  }

  static getAvailableSlots(count = 5): Date[] {
    const slots: Date[] = [];
    const now = new Date();
    const [startHour] = config.clinic.businessHours.start.split(':').map(Number);
    const [endHour] = config.clinic.businessHours.end.split(':').map(Number);
    
    // Generate slots for next 7 days
    for (let day = 1; day <= 7 && slots.length < count; day++) {
      const checkDate = new Date(now);
      checkDate.setDate(now.getDate() + day);
      const year = checkDate.getFullYear();
      const month = checkDate.getMonth() + 1;
      const dayOfMonth = checkDate.getDate();
      
      // Skip weekends (optional - remove for 7-day operation)
      if (checkDate.getDay() === 0 || checkDate.getDay() === 6) continue;
      
      // Generate time slots (every hour) in clinic timezone
      for (let hour = startHour; hour < endHour && slots.length < count; hour++) {
        const slotTime = this.createLocalDate(year, month, dayOfMonth, hour, 0);
        slots.push(slotTime);
      }
    }
    
    return slots;
  }
  
  static createAppointment(data: {
    patientId: string;
    scheduledTime: string | Date;
    appointmentType: string;
    notes?: string;
    duration?: number;
  }): Appointment {
    try {
      const now = new Date().toISOString();
      const appointment: Appointment = {
        id: uuidv4(),
        patientId: data.patientId,
        scheduledTime: typeof data.scheduledTime === 'string' 
          ? data.scheduledTime 
          : data.scheduledTime.toISOString(),
        duration: data.duration || 60,
        status: 'scheduled',
        appointmentType: data.appointmentType,
        notes: data.notes,
        createdAt: now,
        updatedAt: now,
      };
      
      const stmt = db.prepare(`
        INSERT INTO appointments (
          id, patientId, scheduledTime, duration, status,
          appointmentType, notes, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        appointment.id,
        appointment.patientId,
        appointment.scheduledTime,
        appointment.duration,
        appointment.status,
        appointment.appointmentType,
        appointment.notes || null,
        appointment.createdAt,
        appointment.updatedAt
      );
      
      auditLogger.info('Appointment created', {
        appointmentId: appointment.id,
        patientId: appointment.patientId,
        action: 'create',
      });
      
      logger.info('New appointment scheduled', { appointmentId: appointment.id });
      return appointment;
    } catch (error) {
      logger.error('Error creating appointment', { error, data });
      throw error;
    }
  }
  
  static getPatientAppointments(patientId: string, includeCompleted = false): Appointment[] {
    try {
      let query = `SELECT 
        appointments.*,
        patients.firstName || ' ' || patients.lastName as patientName,
        patients.phone as patientPhone,
        patients.email as patientEmail
      FROM appointments 
      LEFT JOIN patients ON appointments.patientId = patients.id
      WHERE appointments.patientId = ?`;
      const params: any[] = [patientId];
      
      if (!includeCompleted) {
        query += " AND appointments.status NOT IN ('completed', 'cancelled')";
      }
      
      query += ' ORDER BY appointments.scheduledTime DESC';
      
      const stmt = db.prepare(query);
      return stmt.all(...params) as Appointment[];
    } catch (error) {
      logger.error('Error getting patient appointments', { error, patientId });
      throw error;
    }
  }
  
  static updateAppointment(id: string, data: Partial<Appointment>): Appointment {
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
        UPDATE appointments SET ${updates.join(', ')} WHERE id = ?
      `);
      
      stmt.run(...params);
      
      auditLogger.info('Appointment updated', {
        appointmentId: id,
        action: 'update',
        fields: Object.keys(data),
      });
      
      const appointment = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as Appointment;
      return appointment;
    } catch (error) {
      logger.error('Error updating appointment', { error, id, data });
      throw error;
    }
  }
  
  static cancelAppointment(id: string, reason?: string): Appointment {
    return this.updateAppointment(id, {
      status: 'cancelled',
      notes: reason,
    });
  }
  
  static async markNoShow(id: string): Promise<Appointment> {
    const appointment = this.updateAppointment(id, {
      status: 'no-show',
    });
    
    // Trigger automatic follow-up (call + ticket creation)
    // This runs asynchronously to not block the response
    this.triggerMissedAppointmentFollowup(appointment).catch(error => {
      logger.error('Error triggering missed appointment follow-up', { 
        error, 
        appointmentId: id 
      });
    });
    
    return appointment;
  }
  
  private static async triggerMissedAppointmentFollowup(appointment: Appointment): Promise<void> {
    try {
      // Get patient information
      const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(appointment.patientId) as any;
      
      if (!patient) {
        logger.error('Cannot trigger follow-up: patient not found', { 
          appointmentId: appointment.id,
          patientId: appointment.patientId 
        });
        return;
      }
      
      logger.info('Triggering missed appointment follow-up', {
        appointmentId: appointment.id,
        patientId: patient.id,
        patientPhone: patient.phone,
      });
      
      // 1. Initiate outbound call (if Twilio is configured)
      if (config.twilio.accountSid && config.twilio.authToken && config.twilio.phoneNumber) {
        try {
          const twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);
          
          const call = await twilioClient.calls.create({
            from: config.twilio.phoneNumber,
            to: patient.phone,
            url: `${config.appUrl}/api/voice/outbound-handler`,
            method: 'POST',
            statusCallback: `${config.appUrl}/api/voice/status`,
            statusCallbackMethod: 'POST',
          });
          
          logger.info('Outbound call initiated for missed appointment', {
            callSid: call.sid,
            appointmentId: appointment.id,
            patientId: patient.id,
          });
        } catch (callError) {
          logger.error('Failed to initiate outbound call', { 
            error: callError,
            appointmentId: appointment.id 
          });
          // Continue to create ticket even if call fails
        }
      } else {
        logger.info('Twilio not configured, skipping outbound call', {
          appointmentId: appointment.id,
        });
      }
      
      // 2. Create ticket for care team follow-up
      const ticket = TicketService.createTicket({
        type: 'missed-appointment',
        priority: 'high',
        patientId: patient.id,
        appointmentId: appointment.id,
        details: {
          notes: `Patient ${patient.firstName} ${patient.lastName} (DOB: ${patient.dateOfBirth}) missed their appointment scheduled for ${appointment.scheduledTime}. ${config.twilio.phoneNumber ? 'Automatic outbound call has been initiated.' : 'Please contact patient to reschedule.'}`,
          contactAttempts: config.twilio.phoneNumber ? 1 : 0,
          rescheduleOffered: false,
        },
      });
      
      logger.info('Ticket created for missed appointment', {
        ticketId: ticket.id,
        appointmentId: appointment.id,
      });
      
    } catch (error) {
      logger.error('Error in missed appointment follow-up', { error, appointmentId: appointment.id });
      throw error;
    }
  }
  
  static getAppointmentById(id: string): Appointment | null {
    try {
      const stmt = db.prepare(`
        SELECT 
          appointments.*,
          patients.firstName || ' ' || patients.lastName as patientName,
          patients.phone as patientPhone,
          patients.email as patientEmail
        FROM appointments 
        LEFT JOIN patients ON appointments.patientId = patients.id
        WHERE appointments.id = ?
      `);
      return stmt.get(id) as Appointment || null;
    } catch (error) {
      logger.error('Error getting appointment by ID', { error, id });
      throw error;
    }
  }

  static getAllAppointments(limit = 100): Appointment[] {
    try {
      const stmt = db.prepare(`
        SELECT 
          appointments.*,
          patients.firstName || ' ' || patients.lastName as patientName,
          patients.phone as patientPhone,
          patients.email as patientEmail
        FROM appointments 
        LEFT JOIN patients ON appointments.patientId = patients.id
        ORDER BY appointments.scheduledTime DESC 
        LIMIT ?
      `);
      return stmt.all(limit) as Appointment[];
    } catch (error) {
      logger.error('Error getting all appointments', { error });
      throw error;
    }
  }

  static deleteAppointment(id: string): void {
    try {
      const stmt = db.prepare('DELETE FROM appointments WHERE id = ?');
      stmt.run(id);
      
      auditLogger.info('Appointment deleted', {
        appointmentId: id,
        action: 'delete',
      });
      
      logger.info('Appointment deleted', { appointmentId: id });
    } catch (error) {
      logger.error('Error deleting appointment', { error, id });
      throw error;
    }
  }
}
