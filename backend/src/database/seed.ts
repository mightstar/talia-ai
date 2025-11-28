import { initDatabase } from './index';
import { PatientService } from '../services/patient.service';
import { ScheduleService } from '../services/schedule.service';
import { TicketService } from '../services/ticket.service';
import logger from '../utils/logger';

// Initialize database
initDatabase();

// Mock data
const mockPatients = [
  {
    firstName: 'Sarah',
    lastName: 'Johnson',
    dateOfBirth: '1985-03-15',
    phone: '+1-555-0101',
    email: 'sarah.johnson@email.com',
    insuranceProvider: 'Blue Cross Blue Shield',
    insurancePolicyNumber: 'BCBS-12345',
    reasonForVisit: 'Initial consultation for anxiety',
    isNewPatient: true,
  },
  {
    firstName: 'Michael',
    lastName: 'Chen',
    dateOfBirth: '1990-07-22',
    phone: '+1-555-0102',
    email: 'michael.chen@email.com',
    insuranceProvider: 'Aetna',
    insurancePolicyNumber: 'AET-67890',
    reasonForVisit: 'Follow-up therapy session',
    isNewPatient: false,
  },
  {
    firstName: 'Emily',
    lastName: 'Rodriguez',
    dateOfBirth: '1978-11-30',
    phone: '+1-555-0103',
    email: 'emily.r@email.com',
    insuranceProvider: 'United Healthcare',
    insurancePolicyNumber: 'UHC-11223',
    reasonForVisit: 'Depression treatment',
    isNewPatient: true,
  },
  {
    firstName: 'David',
    lastName: 'Williams',
    dateOfBirth: '1995-05-18',
    phone: '+1-555-0104',
    reasonForVisit: 'ADHD assessment',
    isNewPatient: true,
  },
  {
    firstName: 'Jessica',
    lastName: 'Martinez',
    dateOfBirth: '1982-09-25',
    phone: '+1-555-0105',
    email: 'jessica.m@email.com',
    insuranceProvider: 'Cigna',
    insurancePolicyNumber: 'CIG-44556',
    reasonForVisit: 'Couples therapy',
    isNewPatient: false,
  },
];

async function seed() {
  try {
    logger.info('Starting database seeding...');

    // Create patients
    const createdPatients = mockPatients.map(patient => 
      PatientService.createPatient(patient)
    );
    logger.info(`Created ${createdPatients.length} patients`);

    // Create appointments for patients
    const now = new Date();
    const appointments = [];

    // Scheduled appointments (next week)
    for (let i = 0; i < 3; i++) {
      const patient = createdPatients[i];
      const appointmentDate = new Date(now);
      appointmentDate.setDate(now.getDate() + i + 1);
      appointmentDate.setHours(10 + i, 0, 0, 0);

      const appointment = ScheduleService.createAppointment({
        patientId: patient.id,
        scheduledTime: appointmentDate,
        appointmentType: patient.isNewPatient ? 'Initial Consultation' : 'Follow-up Session',
        notes: `${patient.isNewPatient ? 'New' : 'Existing'} patient appointment`,
      });
      appointments.push(appointment);
    }

    // Past appointment (missed)
    const pastDate = new Date(now);
    pastDate.setDate(now.getDate() - 2);
    pastDate.setHours(14, 0, 0, 0);
    
    const missedAppointment = ScheduleService.createAppointment({
      patientId: createdPatients[3].id,
      scheduledTime: pastDate,
      appointmentType: 'Initial Consultation',
    });
    ScheduleService.markNoShow(missedAppointment.id);
    appointments.push(missedAppointment);

    logger.info(`Created ${appointments.length} appointments`);

    // Create tickets
    const tickets = [];

    // Missed appointment ticket
    tickets.push(
      TicketService.createTicket({
        patientId: createdPatients[3].id,
        appointmentId: missedAppointment.id,
        type: 'missed-appointment',
        priority: 'high',
        details: {
          reason: 'Patient did not show up for scheduled appointment',
          contactAttempts: 1,
          rescheduleOffered: false,
          notes: 'Attempted to call patient - no answer. Left voicemail.',
        },
      })
    );

    // After-hours inquiry ticket
    tickets.push(
      TicketService.createTicket({
        patientId: createdPatients[1].id,
        type: 'after-hours',
        priority: 'medium',
        details: {
          reason: 'Patient called after business hours requesting medication refill',
          contactAttempts: 0,
          notes: 'Call received at 6:30 PM. Patient needs prescription refill urgently.',
        },
      })
    );

    // Follow-up ticket
    tickets.push(
      TicketService.createTicket({
        patientId: createdPatients[2].id,
        type: 'follow-up',
        priority: 'low',
        details: {
          reason: 'Patient requested information about group therapy sessions',
          notes: 'Send group therapy schedule and registration information.',
        },
      })
    );

    logger.info(`Created ${tickets.length} tickets`);

    logger.info('Database seeding completed successfully');
    logger.info(`
Summary:
  - ${createdPatients.length} patients
  - ${appointments.length} appointments
  - ${tickets.length} tickets
    `);

  } catch (error) {
    logger.error('Error seeding database', { error });
    throw error;
  }
}

// Run seed
seed()
  .then(() => process.exit(0))
  .catch((error) => {
    logger.error('Seed script failed', { error });
    process.exit(1);
  });
