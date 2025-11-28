import Database from 'better-sqlite3';
import { config } from '../config';
import path from 'path';
import fs from 'fs';
import logger from '../utils/logger';

// Ensure data directory exists
const dataDir = path.dirname(config.database.path);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialize database
const db = new Database(config.database.path);
db.pragma('journal_mode = WAL');

// Create tables
export function initDatabase() {
  logger.info('Initializing database...');
  
  // Patients table
  db.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      firstName TEXT NOT NULL,
      lastName TEXT NOT NULL,
      dateOfBirth TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      email TEXT,
      insuranceProvider TEXT,
      insurancePolicyNumber TEXT,
      reasonForVisit TEXT,
      isNewPatient INTEGER DEFAULT 1,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    )
  `);
  
  // Appointments table
  db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      patientId TEXT NOT NULL,
      scheduledTime TEXT NOT NULL,
      duration INTEGER DEFAULT 60,
      status TEXT DEFAULT 'scheduled',
      appointmentType TEXT NOT NULL,
      notes TEXT,
      processingStatus TEXT DEFAULT 'idle',
      callAttempted INTEGER DEFAULT 0,
      callAnswered INTEGER DEFAULT 0,
      callSid TEXT,
      smsAttempted INTEGER DEFAULT 0,
      smsResponded INTEGER DEFAULT 0,
      smsSid TEXT,
      lastContactAttempt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (patientId) REFERENCES patients(id)
    )
  `);
  
  // Tickets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      patientId TEXT NOT NULL,
      appointmentId TEXT,
      type TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      priority TEXT DEFAULT 'medium',
      details TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      resolvedAt TEXT,
      FOREIGN KEY (patientId) REFERENCES patients(id),
      FOREIGN KEY (appointmentId) REFERENCES appointments(id)
    )
  `);
  
  // Call logs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS call_logs (
      id TEXT PRIMARY KEY,
      patientId TEXT,
      phoneNumber TEXT NOT NULL,
      direction TEXT NOT NULL,
      duration INTEGER DEFAULT 0,
      status TEXT NOT NULL,
      transcript TEXT,
      intent TEXT NOT NULL,
      outcome TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (patientId) REFERENCES patients(id)
    )
  `);
  
  // Create indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patientId);
    CREATE INDEX IF NOT EXISTS idx_appointments_time ON appointments(scheduledTime);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_call_logs_patient ON call_logs(patientId);
  `);
  
  // Add processingStatus column if it doesn't exist (migration)
  try {
    db.exec(`ALTER TABLE appointments ADD COLUMN processingStatus TEXT DEFAULT 'idle'`);
    logger.info('Added processingStatus column to appointments table');
  } catch (error: any) {
    // Column might already exist, ignore error
    if (!error.message.includes('duplicate column')) {
      logger.debug('processingStatus column already exists or migration not needed');
    }
  }

  // Add contact tracking columns if they don't exist (migration)
  const contactColumns = [
    { name: 'callAttempted', type: 'INTEGER DEFAULT 0' },
    { name: 'callAnswered', type: 'INTEGER DEFAULT 0' },
    { name: 'callSid', type: 'TEXT' },
    { name: 'smsAttempted', type: 'INTEGER DEFAULT 0' },
    { name: 'smsResponded', type: 'INTEGER DEFAULT 0' },
    { name: 'smsSid', type: 'TEXT' },
    { name: 'lastContactAttempt', type: 'TEXT' },
  ];

  for (const col of contactColumns) {
    try {
      db.exec(`ALTER TABLE appointments ADD COLUMN ${col.name} ${col.type}`);
      logger.info(`Added ${col.name} column to appointments table`);
    } catch (error: any) {
      if (!error.message.includes('duplicate column')) {
        logger.debug(`${col.name} column already exists or migration not needed`);
      }
    }
  }

  logger.info('Database initialized successfully');
}

export function updateAppointmentProcessingStatus(
  appointmentId: string,
  processingStatus: 'idle' | 'calling' | 'in_conversation' | 'ticket_created' | 'completed'
): void {
  const stmt = db.prepare(`
    UPDATE appointments 
    SET processingStatus = ?, updatedAt = ? 
    WHERE id = ?
  `);
  stmt.run(processingStatus, new Date().toISOString(), appointmentId);
  logger.info('Updated appointment processing status', { appointmentId, processingStatus });
}

export default db;
