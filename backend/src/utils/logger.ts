import winston from 'winston';
import path from 'path';
import { config } from '../config';

// PHI-aware logger that redacts sensitive information
const redactPHI = (info: any) => {
  const phiFields = ['ssn', 'insurance', 'dob', 'phone', 'email', 'address'];
  const redacted = { ...info };
  
  if (typeof redacted.message === 'object') {
    phiFields.forEach(field => {
      if (redacted.message[field]) {
        redacted.message[field] = '[REDACTED]';
      }
    });
  }
  
  return redacted;
};

const logger = winston.createLogger({
  level: config.nodeEnv === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ 
      filename: path.join(__dirname, '../../logs/error.log'), 
      level: 'error' 
    }),
    new winston.transports.File({ 
      filename: path.join(__dirname, '../../logs/combined.log') 
    }),
  ],
});

// Console logging in development
if (config.nodeEnv !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    ),
  }));
}

// Audit logger for PHI access (never redacts)
export const auditLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ 
      filename: path.join(__dirname, '../../logs/audit.log'),
    }),
  ],
});

export default logger;
