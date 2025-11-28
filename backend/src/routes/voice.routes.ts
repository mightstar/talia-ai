import { Router, Request, Response } from 'express';
import twilio from 'twilio';
import { config } from '../config';
import { AIAgentService } from '../services/ai-agent.service';
import { updateAppointmentProcessingStatus } from '../database';
import logger from '../utils/logger';

const router = Router();

const twilioClient = config.twilio.accountSid && config.twilio.authToken
  ? twilio(config.twilio.accountSid, config.twilio.authToken)
  : null;

const callSessions = new Map<string, {
  messages: any[];
  patientPhone: string;
  startTime: Date;
  context?: {
    intent?: string;
    isOutboundCall?: boolean;
    patientId?: string;
    appointmentId?: string;
    patientName?: string;
    patientDOB?: string;
    scheduledTime?: string;
    appointmentType?: string;
  };
}>();

router.post('/appointment-reminder', (req: Request, res: Response) => {
  try {
    const { CallSid: callSid, To: patientPhone } = req.body;
    
    logger.info('Appointment reminder call connected', { callSid, patientPhone });
    
    const appointmentContext = global.missedAppointmentContext?.[patientPhone];
    if (!callSessions.has(callSid)) {
      callSessions.set(callSid, {
        messages: [],
        patientPhone: patientPhone,
        startTime: new Date(),
        context: {
          intent: 'appointment-reminder',
          isOutboundCall: true,
          patientId: appointmentContext?.patientId,
          appointmentId: appointmentContext?.appointmentId,
          patientName: appointmentContext?.patientName,
          patientDOB: appointmentContext?.patientDOB,
          scheduledTime: appointmentContext?.scheduledTime,
          appointmentType: appointmentContext?.appointmentType,
        },
      });
    }
    
    const twiml = new twilio.twiml.VoiceResponse();
    
    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/voice/appointment-process',
      method: 'POST',
      speechTimeout: 'auto',
      speechModel: 'phone_call',
      timeout: 5,
    });
    
    const scheduledTime = appointmentContext?.scheduledTime 
      ? new Date(appointmentContext.scheduledTime).toLocaleString('en-US', {
          timeZone: config.clinic.timezone,
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      : 'your scheduled time';
    
    gather.say(
      { voice: 'Polly.Joanna' },
      `Hello, this is Talia calling from ${config.clinic.name}. ` +
      `I'm calling to confirm your appointment scheduled for ${scheduledTime}. ` +
      'Are you still able to attend, or would you like to reschedule?'
    );
    
    twiml.say(
      { voice: 'Polly.Joanna' },
      'If you need to reschedule, please call us back at your convenience. Thank you, goodbye.'
    );
    twiml.hangup();
    
    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error in appointment reminder handler', { error });
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say(
      { voice: 'Polly.Joanna' },
      'We\'re experiencing technical difficulties. Please call us back. Goodbye.'
    );
    twiml.hangup();
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

router.post('/appointment-process', async (req: Request, res: Response) => {
  try {
    const { 
      SpeechResult: spokenText, 
      CallSid: callSid,
      To: patientPhone 
    } = req.body;
    
    logger.info('Processing appointment speech', { callSid, spokenText });
    
    let session = callSessions.get(callSid);
    if (!session) {
      const appointmentContext = global.missedAppointmentContext?.[patientPhone];
      session = {
        messages: [],
        patientPhone: patientPhone,
        startTime: new Date(),
        context: {
          intent: 'appointment-reminder',
          isOutboundCall: true,
          ...appointmentContext,
        },
      };
      callSessions.set(callSid, session);
    }
    
    if (session.messages.length === 0 && session.context?.appointmentId) {
      updateAppointmentProcessingStatus(session.context.appointmentId, 'in_conversation');
    }
    
    session.messages.push({
      role: 'user',
      content: spokenText,
    });
    const aiResponse = await AIAgentService.processMissedAppointmentCall(
      session.messages,
      session.context
    );
    
    session.messages = aiResponse.updatedMessages;
    const conversationText = session.messages.map(m => m.content).join(' ').toLowerCase();
    const wantsReschedule = conversationText.includes('reschedule') || 
                           conversationText.includes('change') ||
                           conversationText.includes('different time');
    
    if (aiResponse.ticketCreated && session.context?.appointmentId) {
      updateAppointmentProcessingStatus(session.context.appointmentId, 'ticket_created');
    }
    
    const twiml = new twilio.twiml.VoiceResponse();
    const shouldEnd = aiResponse.shouldEndCall || 
                     aiResponse.response.toLowerCase().includes('goodbye') ||
                     aiResponse.response.toLowerCase().includes('have a great day');
    
    if (!shouldEnd) {
      const gather = twiml.gather({
        input: ['speech'],
        action: '/api/voice/appointment-process',
        method: 'POST',
        speechTimeout: 'auto',
        speechModel: 'phone_call',
        timeout: 5,
      });
      
      gather.say(
        { voice: 'Polly.Joanna' },
        aiResponse.response
      );
      
      twiml.say(
        { voice: 'Polly.Joanna' },
        'Thank you for your time. Goodbye.'
      );
      twiml.hangup();
    } else {
      twiml.say(
        { voice: 'Polly.Joanna' },
        aiResponse.response
      );
      twiml.pause({ length: 1 });
      twiml.hangup();
      
      if (session.context?.appointmentId) {
        const db = require('../database').default;
        
        db.prepare(`
          UPDATE appointments 
          SET status = 'completed', processingStatus = 'completed', updatedAt = ? 
          WHERE id = ?
        `).run(new Date().toISOString(), session.context.appointmentId);
        
        logger.info('AI conversation completed - appointment marked as completed', {
          appointmentId: session.context.appointmentId,
          conversationDuration: Date.now() - session.startTime.getTime(),
        });
      }
      
      setTimeout(() => {
        callSessions.delete(callSid);
        if (global.missedAppointmentContext && patientPhone) {
          delete global.missedAppointmentContext[patientPhone];
        }
      }, 5000);
    }
    
    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error processing appointment speech', { error });
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say(
      { voice: 'Polly.Joanna' },
      'Thank you for your time. Please call us if you need to reschedule. Goodbye.'
    );
    twiml.hangup();
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

router.post('/incoming', (req: Request, res: Response) => {
  try {
    const { From: callerPhone, CallSid: callSid } = req.body;
    
    logger.info('Incoming call', { callerPhone, callSid });
    
    callSessions.set(callSid, {
      messages: [],
      patientPhone: callerPhone,
      startTime: new Date(),
    });
    
    const twiml = new twilio.twiml.VoiceResponse();
    
    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/voice/process',
      method: 'POST',
      speechTimeout: 'auto',
      speechModel: 'phone_call',
    });
    
    gather.say(
      { voice: 'Polly.Joanna' },
      `Hello, thank you for calling ${config.clinic.name}. ` +
      'I\'m Talia, your AI receptionist. How can I help you today?'
    );
    
    twiml.say(
      { voice: 'Polly.Joanna' },
      'I didn\'t hear anything. Please let me know how I can help you.'
    );
    twiml.redirect('/api/voice/incoming');
    
    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error handling incoming call', { error });
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say(
      { voice: 'Polly.Joanna' },
      'I\'m sorry, we\'re experiencing technical difficulties. Please try again later.'
    );
    twiml.hangup();
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

router.post('/process', async (req: Request, res: Response) => {
  try {
    const { 
      SpeechResult: spokenText, 
      CallSid: callSid,
      From: callerPhone 
    } = req.body;
    
    logger.info('Processing speech', { callSid, spokenText });
    
    let session = callSessions.get(callSid);
    if (!session) {
      session = {
        messages: [],
        patientPhone: callerPhone,
        startTime: new Date(),
      };
      callSessions.set(callSid, session);
    }
    
    session.messages.push({
      role: 'user',
      content: spokenText,
    });
    
    const aiResponse = await AIAgentService.processConversation(
      session.messages
    );
    
    session.messages = aiResponse.updatedMessages;
    
    const twiml = new twilio.twiml.VoiceResponse();
    
    const shouldContinue = !aiResponse.response.toLowerCase().includes('goodbye') &&
                          !aiResponse.response.toLowerCase().includes('have a great day');
    
    if (shouldContinue) {
      const gather = twiml.gather({
        input: ['speech'],
        action: '/api/voice/process',
        method: 'POST',
        speechTimeout: 'auto',
        speechModel: 'phone_call',
      });
      
      gather.say(
        { voice: 'Polly.Joanna' },
        aiResponse.response
      );
      
      twiml.say(
        { voice: 'Polly.Joanna' },
        'Are you still there? Please let me know if you need anything else.'
      );
      twiml.redirect('/api/voice/process');
    } else {
      twiml.say(
        { voice: 'Polly.Joanna' },
        aiResponse.response
      );
      twiml.pause({ length: 1 });
      twiml.say(
        { voice: 'Polly.Joanna' },
        'Thank you for calling. Goodbye!'
      );
      twiml.hangup();
      
      setTimeout(() => {
        callSessions.delete(callSid);
      }, 5000);
    }
    
    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error processing speech', { error });
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say(
      { voice: 'Polly.Joanna' },
      'I\'m sorry, I didn\'t quite catch that. Could you please repeat?'
    );
    twiml.redirect('/api/voice/process');
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

router.get('/test-config', (req: Request, res: Response) => {
  const isConfigured = !!(
    config.twilio.accountSid &&
    config.twilio.authToken &&
    config.twilio.phoneNumber
  );
  
  res.json({
    configured: isConfigured,
    hasAccountSid: !!config.twilio.accountSid,
    hasAuthToken: !!config.twilio.authToken,
    hasPhoneNumber: !!config.twilio.phoneNumber,
  });
});

export default router;
