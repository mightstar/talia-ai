# Talia AI Receptionist - Complete Documentation

> **Comprehensive guide for behavioral health clinic AI receptionist system**

**Table of Contents**
- [Project Overview](#project-overview)
- [Quick Start](#quick-start)
- [Getting Started](#getting-started)
- [System Architecture](#system-architecture)
- [Core Workflows](#core-workflows)
- [Automatic Missed Appointments](#automatic-missed-appointments)
- [Phone Integration](#phone-integration)
- [Webhook System](#webhook-system)
- [Status Tracking](#status-tracking)
- [AI Agent](#ai-agent)
- [Docker Deployment](#docker-deployment)
- [Project Summary](#project-summary)
- [Troubleshooting](#troubleshooting)

---

# Project Overview

##  Delivered Solution

A professional, full-stack AI receptionist prototype for behavioral health clinics with:

###  Core Features Implemented

1. **New Patient Intake**
   - AI collects: name, DOB, phone, email, insurance info, reason for visit
   - Validates data before storing
   - Offers available appointment slots
   - Books appointment with confirmation

2. **Existing Patient Rescheduling**
   - Identifies patients by phone or DOB
   - Looks up current appointments
   - Offers new time slots
   - Updates appointment status

3. **Missed Appointment Follow-up**
   - Detects no-show appointments automatically
   - Creates structured ticket with priority
   - Collects reason for missing (if shared)
   - Offers rescheduling options
   - Sends notification to Microsoft Teams (configurable)

###  Technical Architecture

**Technology Stack:**
```
Backend:  Node.js + Express + TypeScript + SQLite + OpenAI
Frontend: React + TypeScript + Vite + TailwindCSS + React Query
Voice AI: OpenAI GPT-4 with function calling
Phone:    Twilio Voice & SMS
```

---

# Quick Start

## Quick Setup (5 minutes)

### Step 1: Install Dependencies

Open **two terminal windows** in the project root:

**Terminal 1 (Backend)**:
```powershell
cd backend
npm install
```

**Terminal 2 (Frontend)**:
```powershell
cd frontend
npm install
```

### Step 2: Add OpenAI API Key

Edit `backend\.env` and add your OpenAI API key:
```
OPENAI_API_KEY=sk-your-key-here
```

### Step 3: Seed Demo Data (Optional)

In Terminal 1:
```powershell
npm run seed
```

This creates 5 sample patients, 4 appointments, and 3 tickets for testing.

### Step 4: Start Both Servers

**Terminal 1 (Backend)**:
```powershell
npm run dev
```
Backend running at http://localhost:3001

**Terminal 2 (Frontend)**:
```powershell
npm run dev
```
Frontend running at http://localhost:3000

### Step 5: Test the System

1. **Open Dashboard**: http://localhost:3000
   - See overview of patients, appointments, and tickets

2. **Try AI Chat**:
   - Click "AI Chat" in sidebar
   - Say: "Hi, I'd like to schedule an appointment"
   - Follow the conversation flow

3. **Test Scenarios**:
   - **New Patient**: "I'm a new patient and need to schedule"
   - **Reschedule**: "I need to reschedule my appointment. My DOB is 1985-03-15"
   - **Missed Appointment**: "I missed my appointment yesterday"

---

# Getting Started

## What You Have

A complete, professional AI receptionist system with:
- Full-stack application (React + Node.js)
- OpenAI-powered conversational AI
- Patient management system
- Appointment scheduling
- Ticket system for follow-ups
- Admin dashboard
- Production-ready code structure

## Installation (Choose One Path)
```powershell
# 1. Install all dependencies
cd backend
npm install
cd ..\frontend
npm install
cd ..

# 2. Add your OpenAI API key
# Edit backend\.env and add: OPENAI_API_KEY=sk-your-key-here

# 3. Seed demo data (optional)
cd backend
npm run seed
cd ..

# 4. Check everything is ready
npm run check
```

## Running the Application

You need TWO terminal windows:

### Terminal 1: Backend Server
```powershell
cd backend
npm run dev
```
Server will start at: http://localhost:3001

### Terminal 2: Frontend App
```powershell
cd frontend  
npm run dev
```
App will open at: http://localhost:3000

## Your First Test

1. **Open the app**: http://localhost:3000

2. **Go to "AI Chat"** in the sidebar

3. **Start a conversation**:
   ```
   You: Hi, I'd like to schedule an appointment
   AI: Welcome! Are you a new patient or existing?
   You: I'm new
   AI: Great! May I have your full name?
   ```

4. **Check the dashboard** - your test patient will appear!

---

# System Architecture

## Key File Purposes

### Backend Core Files

| File | Purpose | Key Features |
|------|---------|--------------|
| `server.ts` | Express app entry | CORS, routes, error handling |
| `ai-agent.service.ts` | AI integration | OpenAI function calling, conversation management |
| `patient.service.ts` | Patient management | CRUD operations, PHI audit logging |
| `schedule.service.ts` | Appointments | Slot generation, booking, rescheduling |
| `ticket.service.ts` | Issue tracking | Ticket creation, Teams notifications |
| `appointment-monitor.service.ts` | Auto-detection | Cron job for missed appointments |
| `logger.ts` | Logging utility | PHI redaction, audit trails |

### Frontend Core Files

| File | Purpose | Key Features |
|------|---------|--------------|
| `App.tsx` | Routing setup | React Router, route definitions |
| `Layout.tsx` | UI structure | Sidebar navigation, branding |
| `Dashboard.tsx` | Overview page | Stats, recent activity |
| `AIChat.tsx` | Conversation UI | Chat interface, message history |
| `api/index.ts` | Backend client | Typed API calls, axios config |

---

# Core Workflows

##  Current Project Workflow

### **Phase 1: Automatic Detection (Every 5 Minutes)**

```

  CRON JOB (*/5 * * * * - Every 5 minutes)      
  File: appointment-monitor.service.ts           

                    ↓
          checkAppointmentsAtCurrentTime()
                    ↓
    
      Query: Find appointments where       
      - scheduledTime within last 5 mins   
      - callAttempted = 0                  
      - status = 'scheduled'               
    
                    ↓
              Match Found?
                    ↓
                   YES
                    ↓
            initiateContact()
```

### **Phase 2: Contact Initiation**

```

  SIMULTANEOUS ACTIONS                            

                                                  
   TWILIO CALL                                  
  • Call patient phone                            
  • Timeout: 60 seconds                           
  • Voice URL: /api/voice/appointment-reminder    
  • Status webhook: /api/webhooks/call-status     
  • Store Call SID in database                    
                                                  
   TWILIO SMS                                   
  • Send SMS to patient                           
  • Message: "Hi [Name], this is Talia..."       
  • Reply webhook: /api/webhooks/sms-reply        
  • Store SMS SID in database                     
                                                  

                    ↓

  DATABASE UPDATE                                 
  • callAttempted = 1                             
  • smsAttempted = 1                              
  • callSid = CA...                               
  • smsSid = SM...                                
  • lastContactAttempt = NOW                      
  • processingStatus = 'calling'                  

```

---

# Automatic Missed Appointments

## Overview

The system automatically detects missed appointments and initiates outbound calls to patients to reschedule them, with full AI-powered conversation handling and ticket creation.

##  AI Agent Call Flow

### **Step 1: Identity Verification**
```
AI: "Hello, may I confirm I'm speaking with [Patient Name]?"
Patient: "Yes, this is John."

AI: "Can you please confirm your date of birth for security?"
Patient: "May 15, 1990"
```

### **Step 2: Confirm Missed Appointment**
```
AI: "We show you missed your appointment on Monday, November 27th 
     at 2:00 PM. Is everything okay?"
Patient: "Oh no, I completely forgot!"
```

### **Step 3: Understand Reason (Optional)**
```
AI: "That's alright, these things happen. Would you like to share 
     why you weren't able to make it?"
Patient: "I had an emergency at work."
```

### **Step 4: Offer Rescheduling**
```
AI: "I understand. I'd like to help you reschedule. Let me check 
     our available times... I have openings on:
     - Tuesday, November 28th at 10:00 AM
     - Wednesday, November 29th at 2:00 PM
     - Thursday, November 30th at 3:00 PM
     Which works best for you?"
Patient: "Wednesday at 2 PM works."
```

### **Step 5: Confirm & Create Ticket**
```
AI: "Perfect! I've rescheduled you for Wednesday, November 29th at 
     2:00 PM. You'll receive a confirmation shortly. Is there 
     anything else I can help you with?"
Patient: "No, that's all. Thank you!"

AI: "You're welcome! We'll see you on Wednesday. Have a great day!"
```

**Ticket Created:**
```json
{
  "type": "missed-appointment",
  "priority": "high",
  "status": "open",
  "patientId": "abc123",
  "appointmentId": "xyz789",
  "details": {
    "notes": "Patient rescheduled successfully",
    "outcome": "rescheduled",
    "newAppointmentTime": "2025-11-29T14:00:00.000Z",
    "contactAttempts": 1,
    "rescheduleOffered": true
  }
}
```

##  Edge Cases Handled

### **1. Patient Doesn't Answer**
- SMS sent automatically
- Ticket created with priority: `high`, status: `open`

### **2. Patient Declines to Reschedule**
- AI: *"I understand. Our team will follow up with you."*
- Ticket created with priority: `high`

### **3. Can't Verify Identity**
- AI: *"For your security, I'll have our team call you back directly."*
- Ticket created with priority: `high`

### **4. Patient in Distress**
- AI detects keywords: "crisis", "emergency", "hurt", etc.
- Creates `high` priority ticket immediately
- Provides crisis resources if configured

**Note:** ALL missed appointments generate a "Needs human follow-up" ticket regardless of outcome.

##  Configuration

### **Cron Schedule**

```typescript
// Current: Every 5 minutes
this.cronJob = cron.schedule('*/5 * * * *', async () => {
  await this.checkMissedAppointments();
});

// Alternative schedules:
// - Testing: */1 * * * * (every 1 minute)
// - High volume: */3 * * * * (every 3 minutes)
// - Low volume: */10 * * * * (every 10 minutes)
```

### **Grace Period**

```typescript
// Current: 1 minute (strict)
const gracePeriodMinutes = 1;

// Alternative:
// - Moderate: 5 minutes
// - Flexible: 10-15 minutes
```

##  Testing

### **Manual Trigger**

```bash
# Trigger immediate check
curl -X POST http://localhost:3000/api/monitor/check-now
```

### **Test Script**

```bash
cd backend
node test-missed-appointment-auto.js
```

This will:
1. Create test patient
2. Create appointment 30 minutes ago
3. Trigger monitor
4. Verify status changed to "no-show"
5. Check for ticket creation

---

# Phone Integration

##  Phone Call Integration

The system supports **actual phone calls** for patient interactions using Twilio Voice.

## Quick Setup

### 1. Get Twilio Credentials

1. Sign up at https://www.twilio.com/try-twilio
2. Get your Account SID, Auth Token, and Phone Number

### 2. Configure Environment

```bash
# Edit backend/.env
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890
APP_URL=http://localhost:3001
```

### 3. Expose Local Server (Development)

```bash
# Install and run ngrok
ngrok http 3001

# Copy the HTTPS URL
# Update APP_URL in .env
APP_URL=https://abc123.ngrok.io
```

### 4. Configure Twilio Webhooks

Go to Twilio Console → Phone Numbers → Your Number

**Voice Configuration:**
- **A Call Comes In**: `https://abc123.ngrok.io/api/voice/incoming`, HTTP POST
- **Status Callback**: `https://abc123.ngrok.io/api/webhooks/call-status`

**Messaging Configuration:**
- **A Message Comes In**: `https://abc123.ngrok.io/api/webhooks/sms-reply`, HTTP POST

### 5. Test

Call your Twilio phone number and speak with the AI!

## Voice Flow Architecture

### Inbound Call Flow

```
1. Patient calls Twilio number
   ↓
2. Twilio sends webhook to /api/voice/incoming
   ↓
3. Server responds with TwiML (gather speech)
   ↓
4. Patient speaks
   ↓
5. Twilio transcribes speech
   ↓
6. Twilio posts to /api/voice/process
   ↓
7. Server sends transcript to OpenAI GPT-4
   ↓
8. AI determines intent and calls tools
   ↓
9. Server generates TwiML with AI response
   ↓
10. Twilio speaks response to patient
    ↓
11. Loop back to step 4 (or hangup if done)
```

### Voice Endpoints

| Endpoint | Purpose |
|----------|---------|
| `POST /api/voice/incoming` | Handle incoming calls |
| `POST /api/voice/process` | Process speech and generate AI response |
| `POST /api/voice/outbound` | Initiate outbound calls |
| `POST /api/voice/outbound-handler` | Handle outbound call answers |
| `POST /api/voice/status` | Receive call status callbacks |
| `GET /api/voice/test-config` | Test Twilio configuration |

---

# Webhook System

##  Enhanced Automatic Appointment System

### Key Changes
 **Time-based Detection**: Checks appointments matching CURRENT TIME  
 **Immediate Contact**: Calls + SMS sent at appointment time  
 **Call Wait**: 1 minute for patient to answer  
 **SMS Wait**: 2 minutes for patient to respond  
 **Webhooks**: Real-time status updates from Twilio  
 **Smart Status**: `completed` if contact made, `no-show` only if no response  

## Webhook Endpoints

### **1. Call Status Webhook**
```
POST /api/webhooks/call-status
```

**What Twilio Sends:**
```json
{
  "CallSid": "CA123...",
  "CallStatus": "answered",
  "To": "+123456789",
  "Duration": "45",
  "AnsweredBy": "human"
}
```

**Configure in Twilio:**
```
Status Callback URL: https://your-url/api/webhooks/call-status
Events: initiated, ringing, answered, completed
```

### **2. SMS Reply Webhook**
```
POST /api/webhooks/sms-reply
```

**What Twilio Sends:**
```json
{
  "From": "+123456789",
  "Body": "YES",
  "MessageSid": "SM456..."
}
```

**Auto-Reply:**
- Confirmation: "Great! Your appointment is confirmed."
- Reschedule: "Our team will contact you shortly."

**Configure in Twilio:**
```
SMS Webhook URL: https://your-url/api/webhooks/sms-reply
HTTP Method: POST
```

## Contact Status Logic

| Call Answered | SMS Responded | Final Status | Ticket Created |
|--------------|---------------|--------------|----------------|
|  Yes |  Yes | `completed` | No |
|  Yes | ⏸ No | `completed` | No |
| ⏸ No |  Yes | `completed` | No |
| ⏸ No | ⏸ No | `no-show` | **Yes** |

---

# Status Tracking

##  Status Values at a Glance

### **Appointment Status**
| Value |  | Meaning |
|-------|------|---------|
| `scheduled` |  | Waiting for appointment time |
| `rescheduled` |  | Previously moved, waiting for new time |
| `no-show` |  | Patient missed - Being processed |
| `completed` |  | Patient attended successfully |
| `cancelled` |  | Cancelled by patient/clinic |

### **Processing Status**
| Value |  | Meaning | What's Happening |
|-------|------|---------|------------------|
| `idle` |  | Queued | Detected by cron, waiting to call |
| `calling` |  | Calling | Phone is ringing |
| `in_conversation` |  | Talking | AI agent actively conversing |
| `ticket_created` |  | Finalizing | Ticket made, wrapping up |
| `completed` |  | Done | Process finished |

##  How to Check Status

### **Option 1: Script (Easiest)**
```powershell
cd backend

# List all no-shows
node check-appointment-status.js

# Check specific appointment
node check-appointment-status.js <appointmentId>
```

### **Option 2: API**
```bash
# Get specific appointment
GET http://localhost:3001/api/monitor/appointment/:id

# Get all no-shows
GET http://localhost:3001/api/monitor/no-shows
```

### **Option 3: Logs**
```powershell
cd backend
npm run dev

# Watch for:
# "Checking for missed appointments"
# "Processing missed appointment"
# "Updated appointment to in_conversation"
```

---

# AI Agent

## AI Agent Capabilities

### Talia's Persona
- **Professional medical receptionist**
- **Empathetic and understanding** (behavioral health context)
- **Brief and efficient** (2-3 minute calls)
- **Natural conversation flow**

### What Talia Can Do
1.  **Confirm Appointments**: Patient says they can attend
2.  **Reschedule**: Check available slots and book new time
3.  **Collect Information**: Verify identity (name, DOB)
4.  **Understand Reasons**: Ask why appointment was missed
5.  **Create Tickets**: For human follow-up
6.  **Handle Cancellations**: Patient can't make it

### AI Tools Available

The AI agent uses OpenAI's function calling with three core tools:

1. **patient_tool**: Create, update, search patients
2. **schedule_tool**: Get slots, create, reschedule, cancel appointments
3. **ticket_tool**: Create structured tickets

### Example Conversations

#### Example 1: Simple Confirmation
```
AI: Hello, this is Talia from Behavioral Health Center. 
    I'm calling to confirm your appointment today at 2 PM.
    Are you still able to attend?

Patient: Yes, I'll be there.

AI: Perfect! We look forward to seeing you. Please arrive 
    10 minutes early. Have a great day!
```

#### Example 2: Reschedule Request
```
AI: Hello, this is Talia...

Patient: I need to reschedule, something came up.

AI: I understand. Let me check our available times. 
    I have Tuesday at 3 PM or Wednesday at 2 PM. 
    Which would you prefer?

Patient: Tuesday at 3 PM.

AI: Perfect! I've rescheduled you for Tuesday at 3 PM. 
    You'll receive a confirmation. Have a great day!
```

## System Prompt Features

- Identity Verification (name and DOB)
- Empathetic Tone
- Brief Conversations (2-3 minutes target)
- Always Create Ticket (for human follow-up)
- Crisis Handling (high priority if distressed)
- Natural Language (conversational, not robotic)

---

# Docker Deployment

##  Docker Setup

### Prerequisites

- Docker Engine 20.10+
- Docker Compose 2.0+

### Quick Start

#### Production Deployment

```bash
# 1. Copy environment template
cp .env.docker.example .env

# 2. Edit .env with your credentials
nano .env

# 3. Build and start all services
docker-compose up -d

# 4. View logs
docker-compose logs -f

# 5. Check status
docker-compose ps
```

#### Access the Application
- Frontend: http://localhost
- Backend API: http://localhost:3000
- Health check: http://localhost:3000/health

#### Development Environment

```bash
# Start development environment with hot-reload
docker-compose -f docker-compose.dev.yml up

# Or run in background
docker-compose -f docker-compose.dev.yml up -d
```

Development URLs:
- Frontend: http://localhost:5173 (Vite dev server)
- Backend: http://localhost:3000 (with nodemon)

### Architecture

#### Services

1. **Backend** (`ai-receptionist-backend`)
   - Node.js 20 Alpine
   - Express + TypeScript
   - SQLite database
   - Port: 3000

2. **Frontend** (`ai-receptionist-frontend`)
   - React 18 + Vite
   - Nginx web server
   - Port: 80

### Docker Commands

#### Basic Operations

```bash
# Start services
docker-compose up

# Start in background
docker-compose up -d

# Stop services
docker-compose down

# Restart services
docker-compose restart

# View logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend

# Check service status
docker-compose ps
```

#### Building

```bash
# Build all images
docker-compose build

# Build specific service
docker-compose build backend

# Force rebuild (no cache)
docker-compose build --no-cache
```

#### Maintenance

```bash
# Execute command in running container
docker-compose exec backend sh

# View resource usage
docker stats

# Remove stopped containers
docker-compose rm

# Clean up volumes
docker-compose down -v
```

### Data Persistence

Volumes:
- `./backend/data` - SQLite database files
- `./backend/logs` - Application logs

Data persists even when containers are stopped/removed.

### Environment Variables

Required:
- `OPENAI_API_KEY` - OpenAI API key

Optional:
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
- `APP_URL` - Public URL for callbacks
- `TEAMS_WEBHOOK_URL` - Microsoft Teams webhook
- `CLINIC_NAME`, `CLINIC_TIMEZONE` - Clinic configuration

---

# Project Summary

### What Was Delivered

A professional, full-stack AI receptionist prototype demonstrating:

1. **New Patient Intake** - Complete information collection and scheduling
2. **Existing Patient Rescheduling** - Patient lookup and appointment management
3. **Missed Appointment Follow-up** - Automatic detection, outreach, and ticket creation

### Key Design Decisions

1. **Tool-Based AI Architecture** - OpenAI function calling for reliability
2. **Service Layer Pattern** - Clean code organization
3. **PHI-Aware Logging** - HIPAA compliance considerations
4. **Ticket System** - Ensures no patient falls through cracks
5. **Config-Driven** - Easy replication for other clinics

### Replication Strategy

To deploy for a new clinic (30 minutes):

1. Update `.env` with clinic details
2. Customize AI prompts
3. Update branding
4. Configure integrations
5. Deploy

### Technologies Used

- **Backend:** Node.js, Express, TypeScript, SQLite
- **Frontend:** React, Vite, TailwindCSS
- **AI:** OpenAI GPT-4 with function calling
- **Phone:** Twilio Voice & SMS
- **Database:** SQLite (PostgreSQL-ready)

### Code Quality Highlights

- 100% TypeScript with strict mode
- Zod schemas for validation
- Comprehensive error handling
- PHI-aware audit trails
- Inline documentation

---

# Troubleshooting

## Common Issues

### Backend won't start
-  Check OpenAI API key in `backend\.env`
-  Ensure port 3001 is available
-  Check Node.js version (18+ required)

### Frontend errors
-  Make sure backend is running first
-  Ensure port 3000 is available
-  Try clearing browser cache

### Database errors
-  Delete `backend/data/clinic.db`
-  Restart backend server
-  Run `npm run seed` again

### Webhooks not firing
-  Check ngrok is running
-  Verify Twilio webhook URLs match ngrok URL
-  Visit http://127.0.0.1:4040 for ngrok inspector

### Appointment not detected
-  Cron runs every 5 minutes
-  Check appointment time is within window
-  Check logs for "Checking for appointments"

### Call not marked as answered
-  Check Status Callback URL configuration
-  Verify events include "answered"
-  Check Twilio logs for webhook delivery

### SMS not working
-  Verify phone number format: `+1XXXXXXXXXX`
-  Check Twilio account has SMS capability
-  Review Twilio console for errors

---

## Quick Commands Reference

```powershell
# Install dependencies
cd backend && npm install
cd frontend && npm install

# Add demo data
cd backend && npm run seed

# Start backend
cd backend && npm run dev

# Start frontend  
cd frontend && npm run dev

# Check setup
npm run check

# Test missed appointments
cd backend
node test-missed-appointment-auto.js

# Monitor status
node check-appointment-status.js

# Check logs
docker-compose logs -f  # If using Docker
```


