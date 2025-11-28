import * as cron from 'node-cron';
import db, { updateAppointmentProcessingStatus } from '../database';
import logger from '../utils/logger';
import { config } from '../config';
import twilio from 'twilio';
import { Appointment } from '../types';

/**
 * Appointment Monitor Service
 * Automatically detects and handles missed appointments
 */
export class AppointmentMonitorService {
  private static cronJob: cron.ScheduledTask | null = null;
  private static isRunning = false;
  private static pendingChecks = new Map<string, NodeJS.Timeout>(); // appointmentId → timeout

  static start(): void {
    if (this.cronJob) {
      logger.warn('Appointment monitor already running');
      return;
    }

    // Run every 5 minutes
    this.cronJob = cron.schedule('*/5 * * * *', async () => {
      await this.checkAppointmentsAtCurrentTime();
    });

    logger.info('Enhanced appointment monitor started - checking every 5 minutes for time-matched appointments');
  }

  static stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
      logger.info('Appointment monitor stopped');
    }
    
    // Clear any pending timeout checks
    for (const [appointmentId, timeout] of this.pendingChecks.entries()) {
      clearTimeout(timeout);
      this.pendingChecks.delete(appointmentId);
    }
  }

  static async checkAppointmentsAtCurrentTime(): Promise<void> {
    if (this.isRunning) {
      logger.info('Previous check still running, skipping...');
      return;
    }

    this.isRunning = true;

    try {
      const now = new Date();
      
      const checkTimeStart = new Date(now.getTime() - 5 * 60 * 1000);
      const checkTimeEnd = now;

      logger.info('Checking for appointments at current time', {
        currentTime: now.toISOString(),
        checkingBetween: `${checkTimeStart.toISOString()} - ${checkTimeEnd.toISOString()}`,
      });

      // Find appointments scheduled for this time window
      const appointments = db.prepare(`
        SELECT * FROM appointments 
        WHERE status IN ('scheduled', 'rescheduled')
        AND scheduledTime >= ?
        AND scheduledTime <= ?
        AND callAttempted = 0
        ORDER BY scheduledTime ASC
      `).all(checkTimeStart.toISOString(), checkTimeEnd.toISOString()) as Appointment[];

      if (appointments.length === 0) {
        logger.info('No appointments found for current time');
        this.isRunning = false;
        return;
      }

      logger.info(`Found ${appointments.length} appointment(s) at current time`, {
        appointmentIds: appointments.map(a => a.id),
      });

      // Process each appointment
      for (const appointment of appointments) {
        await this.initiateContact(appointment);
      }

    } catch (error) {
      logger.error('Error checking appointments at current time', { error });
    } finally {
      this.isRunning = false;
    }
  }

  private static async initiateContact(appointment: Appointment): Promise<void> {
    try {
      logger.info('Initiating contact for appointment', {
        appointmentId: appointment.id,
        scheduledTime: appointment.scheduledTime,
      });

      // Get patient information
      const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(appointment.patientId) as any;

      if (!patient) {
        logger.error('Patient not found for appointment', {
          appointmentId: appointment.id,
          patientId: appointment.patientId,
        });
        return;
      }

      updateAppointmentProcessingStatus(appointment.id, 'calling');
      db.prepare(`
        UPDATE appointments 
        SET lastContactAttempt = ?, updatedAt = ? 
        WHERE id = ?
      `).run(new Date().toISOString(), new Date().toISOString(), appointment.id);

      if (!config.twilio.accountSid || !config.twilio.authToken || !config.twilio.phoneNumber) {
        logger.warn('Twilio not configured, cannot initiate contact');
        return;
      }

      const twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);

      global.missedAppointmentContext = global.missedAppointmentContext || {};
      global.missedAppointmentContext[patient.phone] = {
        appointmentId: appointment.id,
        patientId: patient.id,
        patientName: `${patient.firstName} ${patient.lastName}`,
        patientDOB: patient.dateOfBirth,
        scheduledTime: appointment.scheduledTime,
        appointmentType: appointment.appointmentType,
      };

      try {
        const call = await twilioClient.calls.create({
          from: config.twilio.phoneNumber,
          to: patient.phone,
          url: `${config.appUrl}/api/voice/appointment-reminder`,
          method: 'POST',
          statusCallback: `${config.appUrl}/api/voice/call-status`,
          statusCallbackMethod: 'POST',
          statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
          timeout: 60,
          machineDetection: 'DetectMessageEnd',
        });

        logger.info('Call initiated', {
          callSid: call.sid,
          appointmentId: appointment.id,
          patientPhone: patient.phone,
        });

        db.prepare(`
          UPDATE appointments 
          SET callAttempted = 1, callSid = ?, updatedAt = ? 
          WHERE id = ?
        `).run(call.sid, new Date().toISOString(), appointment.id);

      } catch (callError: any) {
        logger.error('Failed to initiate call', {
          error: callError.message,
          appointmentId: appointment.id,
        });
      }

      try {
        const scheduledTime = new Date(appointment.scheduledTime);
        const formattedTime = scheduledTime.toLocaleString('en-US', {
          timeZone: config.clinic.timezone,
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });

        const sms = await twilioClient.messages.create({
          from: config.twilio.phoneNumber,
          to: patient.phone,
          body: `Hi ${patient.firstName}, you have an appointment at ${config.clinic.name} scheduled for ${formattedTime}. Reply YES to confirm, or call us to reschedule at ${config.twilio.phoneNumber}. Thank you!`,
          statusCallback: `${config.appUrl}/api/sms/status`,
        });

        logger.info('SMS sent', {
          messageSid: sms.sid,
          appointmentId: appointment.id,
          patientPhone: patient.phone,
        });

        db.prepare(`
          UPDATE appointments 
          SET smsAttempted = 1, smsSid = ?, updatedAt = ? 
          WHERE id = ?
        `).run(sms.sid, new Date().toISOString(), appointment.id);

      } catch (smsError: any) {
        logger.error('Failed to send SMS', {
          error: smsError.message,
          appointmentId: appointment.id,
        });
      }

      const checkTimeout = setTimeout(async () => {
        await this.checkContactResult(appointment.id);
        this.pendingChecks.delete(appointment.id);
      }, 2 * 60 * 1000);

      this.pendingChecks.set(appointment.id, checkTimeout);

      logger.info('Scheduled contact result check', {
        appointmentId: appointment.id,
        checkInMinutes: 2,
      });

    } catch (error) {
      logger.error('Error initiating contact', {
        error,
        appointmentId: appointment.id,
      });
    }
  }

  private static async checkContactResult(appointmentId: string): Promise<void> {
    try {
      logger.info('Checking contact result', { appointmentId });

      const appointment = db.prepare(`
        SELECT * FROM appointments WHERE id = ?
      `).get(appointmentId) as any;

      if (!appointment) {
        logger.error('Appointment not found for contact check', { appointmentId });
        return;
      }

      const hasContact = appointment.callAnswered === 1 || appointment.smsResponded === 1;

      if (hasContact) {
        logger.info('Patient made contact - marking as completed', {
          appointmentId,
          callAnswered: appointment.callAnswered === 1,
          smsResponded: appointment.smsResponded === 1,
        });

        db.prepare(`
          UPDATE appointments 
          SET status = 'completed', processingStatus = 'completed', updatedAt = ? 
          WHERE id = ?
        `).run(new Date().toISOString(), appointmentId);

        updateAppointmentProcessingStatus(appointmentId, 'completed');

      } else {
        logger.info('No contact from patient - marking as no-show', {
          appointmentId,
          callAttempted: appointment.callAttempted === 1,
          smsAttempted: appointment.smsAttempted === 1,
        });

        db.prepare(`
          UPDATE appointments 
          SET status = 'no-show', processingStatus = 'completed', updatedAt = ? 
          WHERE id = ?
        `).run(new Date().toISOString(), appointmentId);

        // Create ticket for human follow-up
        await this.createNoShowTicket(appointment);
      }

    } catch (error) {
      logger.error('Error checking contact result', { error, appointmentId });
    }
  }

  private static async createNoShowTicket(appointment: any): Promise<void> {
    try {
      const ticketId = `tkt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(appointment.patientId) as any;

      const ticketDetails = {
        notes: 'Needs human follow-up - Patient did not respond to call or SMS',
        outcome: 'no_contact',
        callAttempted: appointment.callAttempted === 1,
        callAnswered: appointment.callAnswered === 1,
        smsAttempted: appointment.smsAttempted === 1,
        smsResponded: appointment.smsResponded === 1,
        lastContactAttempt: appointment.lastContactAttempt,
        patientName: patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown',
        patientPhone: patient?.phone,
        scheduledTime: appointment.scheduledTime,
        appointmentType: appointment.appointmentType,
      };

      db.prepare(`
        INSERT INTO tickets (id, patientId, appointmentId, type, priority, status, details, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        ticketId,
        appointment.patientId,
        appointment.id,
        'missed-appointment',
        'high',
        'open',
        JSON.stringify(ticketDetails),
        new Date().toISOString(),
        new Date().toISOString()
      );

      logger.info('Created no-show ticket', {
        ticketId,
        appointmentId: appointment.id,
      });

      if (config.teams?.webhookUrl) {
        // Send notification to Teams
      }

    } catch (error) {
      logger.error('Error creating no-show ticket', { error, appointmentId: appointment.id });
    }
  }

  static markCallAnswered(appointmentId: string, callSid: string): void {
    try {
      db.prepare(`
        UPDATE appointments 
        SET callAnswered = 1, updatedAt = ? 
        WHERE id = ?
      `).run(new Date().toISOString(), appointmentId);

      logger.info('Marked call as answered', { appointmentId, callSid });
    } catch (error) {
      logger.error('Error marking call as answered', { error, appointmentId });
    }
  }

  static markSmsResponded(appointmentId: string, messageSid: string): void {
    try {
      db.prepare(`
        UPDATE appointments 
        SET smsResponded = 1, updatedAt = ? 
        WHERE id = ?
      `).run(new Date().toISOString(), appointmentId);

      logger.info('Marked SMS as responded', { appointmentId, messageSid });
    } catch (error) {
      logger.error('Error marking SMS as responded', { error, appointmentId });
    }
  }

  static getAppointmentStatus(appointmentId: string): any {
    const appointment = db.prepare(`
      SELECT 
        a.*,
        p.firstName,
        p.lastName,
        p.phone,
        p.dateOfBirth
      FROM appointments a
      LEFT JOIN patients p ON a.patientId = p.id
      WHERE a.id = ?
    `).get(appointmentId) as any;

    if (!appointment) {
      return null;
    }

    // Check if there's a ticket for this appointment
    const ticket = db.prepare(`
      SELECT * FROM tickets
      WHERE appointmentId = ?
      ORDER BY createdAt DESC
      LIMIT 1
    `).get(appointmentId);

    return {
      appointment,
      ticket,
      contactStatus: {
        callAttempted: appointment.callAttempted === 1,
        callAnswered: appointment.callAnswered === 1,
        smsAttempted: appointment.smsAttempted === 1,
        smsResponded: appointment.smsResponded === 1,
        lastContactAttempt: appointment.lastContactAttempt,
      },
      statusExplanation: this.getStatusExplanation(appointment),
    };
  }

  private static getStatusExplanation(appointment: any): string {
    if (appointment.status === 'scheduled' || appointment.status === 'rescheduled') {
      return 'Waiting for appointment time';
    }
    
    if (appointment.status === 'completed') {
      if (appointment.callAnswered === 1) {
        return 'Patient answered call - Appointment confirmed';
      } else if (appointment.smsResponded === 1) {
        return 'Patient responded to SMS - Appointment confirmed';
      }
      return 'Appointment completed successfully';
    }

    if (appointment.status === 'no-show') {
      if (appointment.callAttempted === 0 && appointment.smsAttempted === 0) {
        return 'No contact attempted yet';
      }
      if (appointment.callAttempted === 1 && appointment.callAnswered === 0 &&
          appointment.smsAttempted === 1 && appointment.smsResponded === 0) {
        return 'No response to call or SMS - Ticket created for follow-up';
      }
      return 'Patient did not show - Needs follow-up';
    }

    if (appointment.status === 'cancelled') {
      return 'Appointment cancelled';
    }

    return `Status: ${appointment.status}`;
  }

  static async checkNow(): Promise<{ checked: number; contacted: number }> {
    const now = new Date();
    const checkTimeStart = new Date(now.getTime() - 5 * 60 * 1000);
    const checkTimeEnd = now;

    const appointments = db.prepare(`
      SELECT * FROM appointments 
      WHERE status IN ('scheduled', 'rescheduled')
      AND scheduledTime >= ?
      AND scheduledTime <= ?
      AND callAttempted = 0
    `).all(checkTimeStart.toISOString(), checkTimeEnd.toISOString()) as Appointment[];

    for (const appointment of appointments) {
      await this.initiateContact(appointment);
    }

    return {
      checked: appointments.length,
      contacted: appointments.length,
    };
  }
}

// Type augmentation for global context
declare global {
  var missedAppointmentContext: {
    [phoneNumber: string]: {
      appointmentId: string;
      patientId: string;
      patientName: string;
      patientDOB: string;
      scheduledTime: string;
      appointmentType: string;
    };
  };
}
