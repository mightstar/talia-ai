import { Router, Request, Response } from 'express';
import { AppointmentMonitorService } from '../services/appointment-monitor.service';
import logger from '../utils/logger';
import db from '../database';

const router = Router();

router.post('/call-status', async (req: Request, res: Response) => {
  try {
    const { 
      CallSid, 
      CallStatus, 
      To,
      Duration,
      AnsweredBy 
    } = req.body;

    logger.info('Call status webhook received', {
      callSid: CallSid,
      status: CallStatus,
      to: To,
      duration: Duration,
      answeredBy: AnsweredBy,
    });

    // Find appointment by callSid
    const appointment = db.prepare(`
      SELECT * FROM appointments WHERE callSid = ?
    `).get(CallSid) as any;

    if (!appointment) {
      logger.warn('Appointment not found for call status', { callSid: CallSid });
      return res.sendStatus(200);
    }

    // Handle different call statuses
    switch (CallStatus) {
      case 'initiated':
        logger.info('Call initiated', { appointmentId: appointment.id });
        break;

      case 'ringing':
        logger.info('Call ringing', { appointmentId: appointment.id });
        break;

      case 'in-progress':
      case 'answered':
        // Patient answered! Mark as answered
        if (AnsweredBy !== 'machine_start' && AnsweredBy !== 'machine_end_beep' && AnsweredBy !== 'machine_end_silence') {
          logger.info('Call answered by human', { 
            appointmentId: appointment.id,
            answeredBy: AnsweredBy 
          });
          
          // Mark that call was answered (for contact tracking)
          AppointmentMonitorService.markCallAnswered(appointment.id, CallSid);
          
          // DON'T mark as completed yet - let the AI conversation finish
          // The /appointment-process route will update status based on conversation outcome
          db.prepare(`
            UPDATE appointments 
            SET processingStatus = 'in_conversation', updatedAt = ? 
            WHERE id = ?
          `).run(new Date().toISOString(), appointment.id);
          
          logger.info('Call in progress - AI agent will handle conversation', {
            appointmentId: appointment.id
          });
          
        } else {
          logger.info('Call answered by voicemail', { 
            appointmentId: appointment.id,
            answeredBy: AnsweredBy 
          });
        }
        break;

      case 'completed':
      case 'busy':
      case 'no-answer':
      case 'failed':
      case 'canceled':
        logger.info('Call ended', { 
          appointmentId: appointment.id,
          finalStatus: CallStatus,
          duration: Duration 
        });
        
        // If call was answered and had duration > 0, conversation happened
        if (appointment.callAnswered === 1 && Duration && parseInt(Duration) > 0) {
          logger.info('Call completed with conversation', {
            appointmentId: appointment.id,
            duration: Duration,
            note: 'AI agent handled the conversation'
          });
          
          // The voice route will have already updated the status
          // Just log that the call ended successfully
        } 
        // If call was never answered, leave it for the SMS check
        else if (appointment.callAnswered === 0) {
          logger.info('Call was not answered, waiting for SMS response', {
            appointmentId: appointment.id
          });
        }
        break;
    }

    res.sendStatus(200);
  } catch (error) {
    logger.error('Error handling call status webhook', { error });
    res.sendStatus(200); // Always return 200 to Twilio
  }
});

router.post('/sms-status', async (req: Request, res: Response) => {
  try {
    const { 
      MessageSid, 
      MessageStatus,
      To 
    } = req.body;

    logger.info('SMS status webhook received', {
      messageSid: MessageSid,
      status: MessageStatus,
      to: To,
    });

    // Find appointment by smsSid
    const appointment = db.prepare(`
      SELECT * FROM appointments WHERE smsSid = ?
    `).get(MessageSid) as any;

    if (appointment) {
      logger.info('SMS status update', {
        appointmentId: appointment.id,
        status: MessageStatus,
      });
    }

    res.sendStatus(200);
  } catch (error) {
    logger.error('Error handling SMS status webhook', { error });
    res.sendStatus(200);
  }
});

router.post('/sms-reply', async (req: Request, res: Response) => {
  try {
    const { 
      From, 
      Body,
      MessageSid 
    } = req.body;

    logger.info('SMS reply received from patient', {
      from: From,
      body: Body,
      messageSid: MessageSid,
    });

    // Find appointment by patient phone number and recent contact attempt
    const appointment = db.prepare(`
      SELECT a.* FROM appointments a
      LEFT JOIN patients p ON a.patientId = p.id
      WHERE p.phone = ?
      AND a.smsAttempted = 1
      AND a.smsResponded = 0
      AND a.status IN ('scheduled', 'rescheduled')
      AND a.lastContactAttempt IS NOT NULL
      ORDER BY a.lastContactAttempt DESC
      LIMIT 1
    `).get(From) as any;

    if (!appointment) {
      logger.warn('No pending appointment found for SMS reply', { from: From });
      
      // Send generic response
      const TwiML = `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Message>Thank you for your message. We'll get back to you soon!</Message>
        </Response>`;
      
      return res.type('text/xml').send(TwiML);
    }

    // Mark SMS as responded
    AppointmentMonitorService.markSmsResponded(appointment.id, MessageSid);

    // Update appointment status to completed
    db.prepare(`
      UPDATE appointments 
      SET status = 'completed', processingStatus = 'completed', updatedAt = ? 
      WHERE id = ?
    `).run(new Date().toISOString(), appointment.id);

    logger.info('Patient responded to SMS - appointment confirmed', {
      appointmentId: appointment.id,
      patientResponse: Body,
    });

    // Check if patient wants to reschedule
    const bodyLower = Body.toLowerCase().trim();
    const wantsReschedule = bodyLower.includes('reschedule') || 
                           bodyLower.includes('change') || 
                           bodyLower.includes('cancel') ||
                           bodyLower.includes('no') ||
                           bodyLower.includes('cant') ||
                           bodyLower.includes('cannot');

    let responseMessage = '';
    
    if (wantsReschedule) {
      // Patient wants to reschedule - create ticket
      const ticketId = `tkt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(appointment.patientId) as any;
      
      const ticketDetails = {
        notes: 'Needs human follow-up - Patient wants to reschedule via SMS',
        outcome: 'reschedule_requested',
        patientResponse: Body,
        contactMethod: 'sms',
        patientName: patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown',
        patientPhone: patient?.phone,
        scheduledTime: appointment.scheduledTime,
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

      logger.info('Created reschedule ticket from SMS response', {
        ticketId,
        appointmentId: appointment.id,
      });

      responseMessage = 'Thank you! Our team will contact you shortly to reschedule your appointment.';
      
    } else {
      // Patient confirmed - appointment stays completed
      responseMessage = 'Great! Your appointment is confirmed. We look forward to seeing you!';
    }

    // Send TwiML response
    const TwiML = `<?xml version="1.0" encoding="UTF-8"?>
      <Response>
        <Message>${responseMessage}</Message>
      </Response>`;
    
    res.type('text/xml').send(TwiML);

  } catch (error) {
    logger.error('Error handling SMS reply webhook', { error });
    
    const TwiML = `<?xml version="1.0" encoding="UTF-8"?>
      <Response>
        <Message>Thank you for your message. We'll get back to you soon!</Message>
      </Response>`;
    
    res.type('text/xml').send(TwiML);
  }
});

router.get('/test', (req: Request, res: Response) => {
  res.json({
    message: 'Webhook endpoint is working',
    timestamp: new Date().toISOString(),
    endpoints: {
      callStatus: '/api/webhooks/call-status',
      smsStatus: '/api/webhooks/sms-status',
      smsReply: '/api/webhooks/sms-reply',
    }
  });
});

export default router;
