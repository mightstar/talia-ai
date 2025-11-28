export interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string; // ISO date string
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
  scheduledTime: string; // ISO datetime string
  duration: number; // minutes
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

export interface CallLog {
  id: string;
  patientId?: string;
  phoneNumber: string;
  direction: 'inbound' | 'outbound';
  duration: number; // seconds
  status: 'completed' | 'no-answer' | 'busy' | 'failed';
  transcript?: string;
  intent: 'new-patient' | 'reschedule' | 'missed-appointment' | 'general';
  outcome?: string;
  createdAt: string;
}
