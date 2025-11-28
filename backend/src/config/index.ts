import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:3001',
  
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
  },
  
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    phoneNumber: process.env.TWILIO_PHONE_NUMBER || '',
  },
  
  database: {
    path: process.env.DATABASE_PATH || path.join(__dirname, '../../data/clinic.db'),
  },
  
  clinic: {
    name: process.env.CLINIC_NAME || 'Behavioral Health Center',
    timezone: process.env.CLINIC_TIMEZONE || 'America/New_York',
    businessHours: {
      start: process.env.BUSINESS_HOURS_START || '09:00',
      end: process.env.BUSINESS_HOURS_END || '17:00',
    },
  },
  
  teams: {
    webhookUrl: process.env.TEAMS_WEBHOOK_URL || '',
  },
};
