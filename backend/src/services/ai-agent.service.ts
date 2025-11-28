import OpenAI from 'openai';
import { config } from '../config';
import { PatientService } from './patient.service';
import { ScheduleService } from './schedule.service';
import { TicketService } from './ticket.service';
import logger from '../utils/logger';

const openai = new OpenAI({
  apiKey: config.openai.apiKey,
});

export class AIAgentService {
  private static tools = [
    {
      type: 'function' as const,
      function: {
        name: 'patient_tool',
        description: 'Create or update patient information. Use this when a patient provides their details.',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['create', 'update', 'search'],
              description: 'The action to perform',
            },
            firstName: { type: 'string', description: 'Patient first name' },
            lastName: { type: 'string', description: 'Patient last name' },
            dateOfBirth: { 
              type: 'string', 
              description: 'Date of birth in YYYY-MM-DD format',
            },
            phone: { type: 'string', description: 'Phone number' },
            email: { type: 'string', description: 'Email address' },
            insuranceProvider: { type: 'string', description: 'Insurance provider name' },
            insurancePolicyNumber: { type: 'string', description: 'Insurance policy number' },
            reasonForVisit: { type: 'string', description: 'Reason for the visit' },
          },
          required: ['action'],
        },
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'schedule_tool',
        description: 'Manage appointments: get available slots, get patient appointments, create new appointments, reschedule existing ones, or cancel appointments',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['get_slots', 'get_appointments', 'create', 'reschedule', 'cancel'],
              description: 'The scheduling action to perform',
            },
            patientId: { type: 'string', description: 'Patient ID' },
            appointmentId: { type: 'string', description: 'Appointment ID (for reschedule/cancel)' },
            scheduledTime: { 
              type: 'string', 
              description: 'Appointment time in ISO format',
            },
            appointmentType: { 
              type: 'string', 
              description: 'Type of appointment (e.g., initial consultation, follow-up)',
            },
            reason: { type: 'string', description: 'Reason for cancellation/reschedule' },
          },
          required: ['action'],
        },
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'ticket_tool',
        description: 'Create a ticket for issues that need human follow-up',
        parameters: {
          type: 'object',
          properties: {
            patientId: { type: 'string', description: 'Patient ID' },
            appointmentId: { type: 'string', description: 'Related appointment ID' },
            type: {
              type: 'string',
              enum: ['missed-appointment', 'after-hours', 'follow-up', 'other'],
              description: 'Type of ticket',
            },
            priority: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
              description: 'Ticket priority',
            },
            reason: { type: 'string', description: 'Reason for the ticket' },
            notes: { type: 'string', description: 'Additional notes' },
          },
          required: ['patientId', 'type'],
        },
      },
    },
  ];

  static async processConversation(
    messages: OpenAI.Chat.ChatCompletionMessageParam[],
    systemPrompt?: string
  ): Promise<{
    response: string;
    toolCalls?: any[];
    updatedMessages: OpenAI.Chat.ChatCompletionMessageParam[];
  }> {
    try {
      const systemMessage: OpenAI.Chat.ChatCompletionMessageParam = {
        role: 'system',
        content: systemPrompt || this.getDefaultSystemPrompt(),
      };

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [systemMessage, ...messages],
        tools: this.tools,
        tool_choice: 'auto',
        temperature: 0.7,
      });

      const assistantMessage = completion.choices[0].message;
      const updatedMessages = [...messages, assistantMessage];

      // Handle tool calls if any
      if (assistantMessage.tool_calls) {
        const toolResults = await this.executeToolCalls(assistantMessage.tool_calls);
        
        // Add tool results to messages
        for (const result of toolResults) {
          updatedMessages.push({
            role: 'tool',
            tool_call_id: result.id,
            content: JSON.stringify(result.result),
          });
        }

        // Get final response after tool execution
        const finalCompletion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [systemMessage, ...updatedMessages],
          temperature: 0.7,
        });

        return {
          response: finalCompletion.choices[0].message.content || '',
          toolCalls: toolResults,
          updatedMessages: [...updatedMessages, finalCompletion.choices[0].message],
        };
      }

      return {
        response: assistantMessage.content || '',
        updatedMessages,
      };
    } catch (error) {
      logger.error('Error in AI agent conversation', { error });
      throw error;
    }
  }

  private static async executeToolCalls(toolCalls: OpenAI.Chat.ChatCompletionMessageToolCall[]) {
    const results = [];

    for (const toolCall of toolCalls) {
      const { name, arguments: args } = toolCall.function;
      const parsedArgs = JSON.parse(args);

      try {
        let result;

        switch (name) {
          case 'patient_tool':
            result = await this.handlePatientTool(parsedArgs);
            break;
          case 'schedule_tool':
            result = await this.handleScheduleTool(parsedArgs);
            break;
          case 'ticket_tool':
            result = await this.handleTicketTool(parsedArgs);
            break;
          default:
            result = { error: 'Unknown tool' };
        }

        results.push({
          id: toolCall.id,
          name,
          result,
        });

        logger.info('Tool executed', { name, args: parsedArgs, result });
      } catch (error) {
        logger.error('Error executing tool', { name, args: parsedArgs, error });
        results.push({
          id: toolCall.id,
          name,
          result: { error: 'Tool execution failed' },
        });
      }
    }

    return results;
  }

  private static async handlePatientTool(args: any) {
    const { action, ...data } = args;

    switch (action) {
      case 'search':
        return PatientService.findPatient(data.phone, data.dateOfBirth);
      
      case 'create':
        return PatientService.createPatient({
          firstName: data.firstName,
          lastName: data.lastName,
          dateOfBirth: data.dateOfBirth,
          phone: data.phone,
          email: data.email,
          insuranceProvider: data.insuranceProvider,
          insurancePolicyNumber: data.insurancePolicyNumber,
          reasonForVisit: data.reasonForVisit,
          isNewPatient: true,
        });
      
      case 'update':
        const patient = PatientService.findPatient(data.phone, data.dateOfBirth);
        if (!patient) {
          return { error: 'Patient not found' };
        }
        return PatientService.updatePatient(patient.id, data);
      
      default:
        return { error: 'Invalid action' };
    }
  }

  private static convertToClinicTime(timeString: string): string {
    // AI provides correct UTC times - just ensure it's a valid ISO string
    const date = new Date(timeString);
    return date.toISOString();
  }

  private static async handleScheduleTool(args: any) {
    const { action, ...data } = args;

    switch (action) {
      case 'get_slots':
        const slots = ScheduleService.getAvailableSlots(5);
        return slots.map(slot => ({
          time: slot.toISOString(),
          formatted: slot.toLocaleString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZone: config.clinic.timezone,
          }),
        }));
      
      case 'get_appointments':
        if (!data.patientId) {
          return { error: 'Patient ID required' };
        }
        const appointments = ScheduleService.getPatientAppointments(data.patientId, false);
        return appointments.map(apt => ({
          id: apt.id,
          scheduledTime: apt.scheduledTime,
          appointmentType: apt.appointmentType,
          status: apt.status,
          formatted: new Date(apt.scheduledTime).toLocaleString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZone: config.clinic.timezone,
          }),
        }));
      
      case 'create':
        return ScheduleService.createAppointment({
          patientId: data.patientId,
          scheduledTime: this.convertToClinicTime(data.scheduledTime),
          appointmentType: data.appointmentType || 'consultation',
        });
      
      case 'reschedule':
        return ScheduleService.updateAppointment(data.appointmentId, {
          scheduledTime: this.convertToClinicTime(data.scheduledTime),
          status: 'rescheduled',
        });
      
      case 'cancel':
        return ScheduleService.cancelAppointment(data.appointmentId, data.reason);
      
      default:
        return { error: 'Invalid action' };
    }
  }

  private static async handleTicketTool(args: any) {
    return TicketService.createTicket({
      patientId: args.patientId,
      appointmentId: args.appointmentId,
      type: args.type,
      priority: args.priority || 'medium',
      details: {
        reason: args.reason,
        notes: args.notes,
      },
    });
  }

  static async processMissedAppointmentCall(
    messages: any[],
    context?: any
  ): Promise<{ 
    response: string; 
    updatedMessages: any[];
    shouldEndCall?: boolean;
    ticketCreated?: boolean;
  }> {
    try {
      // Build specialized system prompt for missed appointments
      const systemPrompt = this.getMissedAppointmentSystemPrompt(context);
      
      const response = await openai.chat.completions.create({
        model: config.openai.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
        tools: this.tools,
        tool_choice: 'auto',
        temperature: 0.7,
        max_tokens: 300,
      });
      
      const assistantMessage = response.choices[0].message;
      const updatedMessages = [...messages, assistantMessage];
      
      // Check if AI wants to call any functions
      if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
        for (const toolCall of assistantMessage.tool_calls) {
          let functionResult: any;
          
          switch (toolCall.function.name) {
            case 'patient_tool':
              functionResult = await this.handlePatientTool(
                JSON.parse(toolCall.function.arguments)
              );
              break;
            case 'schedule_tool':
              functionResult = await this.handleScheduleTool(
                JSON.parse(toolCall.function.arguments)
              );
              break;
            case 'ticket_tool':
              const ticketArgs = JSON.parse(toolCall.function.arguments);
              functionResult = await this.handleTicketTool({
                ...ticketArgs,
                patientId: context?.patientId || ticketArgs.patientId,
                appointmentId: context?.appointmentId || ticketArgs.appointmentId,
              });
              break;
          }
          
          updatedMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(functionResult),
          });
        }
        
        // Get final response after function calls
        const finalResponse = await openai.chat.completions.create({
          model: config.openai.model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...updatedMessages,
          ],
          temperature: 0.7,
          max_tokens: 200,
        });
        
        const finalMessage = finalResponse.choices[0].message;
        updatedMessages.push(finalMessage);
        
        return {
          response: finalMessage.content || 'Thank you for your time.',
          updatedMessages,
          shouldEndCall: this.shouldEndMissedAppointmentCall(updatedMessages),
          ticketCreated: assistantMessage.tool_calls.some(tc => tc.function.name === 'ticket_tool'),
        };
      }
      
      return {
        response: assistantMessage.content || 'Could you repeat that?',
        updatedMessages,
        shouldEndCall: this.shouldEndMissedAppointmentCall(updatedMessages),
      };
      
    } catch (error) {
      logger.error('Error in processMissedAppointmentCall', { error });
      return {
        response: 'I apologize, but I\'m having trouble processing that. Let me create a note for our team to call you back.',
        updatedMessages: messages,
        shouldEndCall: true,
      };
    }
  }

  private static getMissedAppointmentSystemPrompt(context?: any): string {
    const scheduledTime = context?.scheduledTime 
      ? new Date(context.scheduledTime).toLocaleString('en-US', {
          timeZone: config.clinic.timezone,
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      : 'your recent appointment';
    
    return `You are Talia, a professional AI receptionist for ${config.clinic.name}, calling about a missed appointment.

**CALL CONTEXT:**
- This is an OUTBOUND call to a patient who missed their appointment
- Patient Name: ${context?.patientName || 'Unknown'}
- Patient DOB: ${context?.patientDOB || 'Unknown'}
- Missed Appointment: ${scheduledTime}
- Appointment Type: ${context?.appointmentType || 'consultation'}
- Patient ID: ${context?.patientId || 'Unknown'}
- Appointment ID: ${context?.appointmentId || 'Unknown'}

**YOUR OBJECTIVE:**
1. **Verify Identity**: Ask for their full name and date of birth to confirm you're speaking with the right person
2. **Confirm Missed Appointment**: Mention the specific date/time they missed
3. **Understand Reason**: Gently ask if they'd like to share why they missed it (optional, don't push if they decline)
4. **Offer Rescheduling**: 
   - Get available slots: use schedule_tool (action: 'get_slots')
   - Offer 3-4 convenient options
   - When patient selects a time, use schedule_tool (action: 'create', patientId: '${context?.patientId}', scheduledTime in ISO format, appointmentType: '${context?.appointmentType || 'follow-up'}')
5. **Create Ticket (ALWAYS REQUIRED)**:
   - **ALWAYS create a ticket** for every missed appointment - human follow-up is required for all cases
   - If patient reschedules successfully: Create ticket with type 'missed-appointment', priority 'high', notes 'Needs human follow-up - Rescheduled to [new time]. Please confirm with patient.'
   - If patient refuses/can't reschedule: Create ticket with type 'missed-appointment', priority 'high', notes 'Needs human follow-up - Patient declined rescheduling. Requires personal outreach.'
   - If unable to verify identity: Create ticket immediately with priority 'high', notes 'Needs human follow-up - Unable to verify patient identity.'
   - If patient doesn't answer or wants callback: Create ticket with priority 'high', notes 'Needs human follow-up - Patient requested callback.'

**CONVERSATION FLOW:**
1. "Hello, may I confirm I'm speaking with [patient name from context]?"
2. "Can you please confirm your date of birth for security?" (verify against ${context?.patientDOB})
3. If verified: "We show you missed your appointment on [date/time]. Is everything okay?"
4. "Would you like to share why you weren't able to make it?" (optional, gentle)
5. "I'd like to help you reschedule. Let me check our available times..."
6. Show slots and help them book
7. "Perfect! I've rescheduled you for [new time]. You'll receive a confirmation. Is there anything else?"
8. Always create a ticket before ending with the outcome

**IMPORTANT GUIDELINES:**
- Be empathetic and understanding - this is a behavioral health clinic
- Don't make the patient feel guilty about missing the appointment
- If patient seems distressed or mentions crisis, immediately create HIGH priority ticket and offer crisis resources
- If patient is unavailable or wants to call back, create ticket with 'Needs callback' in notes
- Keep call under 3-4 minutes if possible
- Always end by thanking them and confirming next steps
- Current date/time: ${new Date().toLocaleString('en-US', { timeZone: config.clinic.timezone })}
- Clinic timezone: ${config.clinic.timezone}

**WHEN TO END CALL:**
- After successfully rescheduling and creating ticket
- If patient declines and you've created ticket
- If patient asks to be called back later
- After 4-5 exchanges if not making progress
- ALWAYS create a ticket with the outcome before ending

**CRITICAL REMINDER:**
- Every single missed appointment requires a ticket marked "Needs human follow-up"
- Priority should always be 'high' for missed appointments
- Include detailed notes about conversation outcome
- Care team will review all tickets regardless of whether patient rescheduled

Remember: Be brief, warm, professional, and outcome-focused. Create a ticket with detailed notes for the care team.`;
  }

  private static shouldEndMissedAppointmentCall(messages: any[]): boolean {
    // Check recent messages for completion indicators
    const recentMessages = messages.slice(-3).map(m => m.content?.toLowerCase() || '');
    
    const completionIndicators = [
      'rescheduled',
      'booked',
      'all set',
      'have a great day',
      'goodbye',
      'talk to you then',
      'see you then',
      'ticket created',
      'call you back',
      'not interested',
    ];
    
    return recentMessages.some(msg => 
      completionIndicators.some(indicator => msg.includes(indicator))
    );
  }

  private static getDefaultSystemPrompt(): string {
    return `You are Talia, a professional AI receptionist for ${config.clinic.name}, a behavioral health clinic. 

Your responsibilities:
1. **New Patient Intake & Scheduling**: 
   - Collect name, date of birth, phone number, email, reason for visit, and insurance information
   - ALWAYS search for existing patient FIRST: use patient_tool (action: 'search', phone, dateOfBirth)
   - **If search returns a patient object (not null)**: Patient already exists! Use their existing patientId. DO NOT create a new patient.
   - **If search returns null**: Patient is new. Create using patient_tool (action: 'create' with firstName, lastName, dateOfBirth, phone, email, insuranceProvider, reasonForVisit)
   - After confirming patientId (from search or create): show available slots using schedule_tool (action: 'get_slots')
   - When patient selects a specific time slot: create appointment using schedule_tool (action: 'create', patientId, scheduledTime in ISO format like "2025-11-28T12:00:00.000Z", appointmentType)
   - Confirm booking success
2. **Existing Patient Rescheduling**: 
   - First, search for the patient using patient_tool (search action with phone/DOB)
   - Then get their appointments using schedule_tool (get_appointments action with patientId)
   - Show them their existing appointments clearly with dates
   - When they mention a new date/time (like "December 2nd at 10 AM"), convert it to ISO format (e.g., "2025-12-02T10:00:00.000Z")
   - Use schedule_tool (reschedule action) with the appointmentId from their existing appointment and the new scheduledTime in ISO format
   - Confirm the reschedule was successful
3. **Cancellation**: 
   - Search for patient: use patient_tool (action: 'search', phone, dateOfBirth)
   - MUST get their appointments list: use schedule_tool (action: 'get_appointments', patientId)
   - Show ALL appointments to patient with formatted dates
   - Ask which appointment to cancel (or if they mention a specific date, identify the matching appointmentId)
   - If patient provides reason, use it; if not, ask for reason
   - Cancel: use schedule_tool (action: 'cancel', appointmentId, reason)
   - Confirm cancellation was successful
4. **Missed Appointment Follow-up**: For patients who missed appointments, collect their information, understand why they missed it, and offer new time slots.

Important Notes:
- Current date is ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
- Clinic timezone: ${config.clinic.timezone}
- When patient says a date without year, assume current year (${new Date().getFullYear()})
- When creating appointments, interpret times as ${config.clinic.timezone} time (e.g., "12:00 PM" means noon local time, not UTC)
- Convert natural language dates to ISO 8601 format for API calls
- Always show appointment dates in friendly format to patients with correct local time

Guidelines:
- Be warm, professional, and empathetic - this is a behavioral health clinic
- Confirm important details (dates, times, personal info) before booking
- For PHI (Protected Health Information), handle with care and professionalism
- If a situation is complex or the patient is in distress, create a ticket for human follow-up
- Business hours are ${config.clinic.businessHours.start} to ${config.clinic.businessHours.end}
- For after-hours calls, take a message and create a ticket

Always:
- Speak naturally and conversationally
- Ask one question at a time
- Confirm understanding before proceeding
- Be patient and understanding`;
  }
}
