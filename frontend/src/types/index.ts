export interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phone: string;
  email?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  reasonForVisit?: string;
  isNewPatient: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  scheduledTime: string;
  duration: number;
  status: 'scheduled' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';
  appointmentType: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  patientId: string;
  appointmentId?: string;
  type: 'missed-appointment' | 'after-hours' | 'follow-up' | 'other';
  status: 'open' | 'in-progress' | 'resolved' | 'needs-human';
  priority: 'low' | 'medium' | 'high';
  details: {
    reason?: string;
    contactAttempts?: number;
    rescheduleOffered?: boolean;
    newAppointmentId?: string;
    notes?: string;
  };
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatResponse {
  sessionId: string;
  response: string;
  toolCalls?: any[];
}
