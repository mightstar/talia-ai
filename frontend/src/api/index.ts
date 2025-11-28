import axios from 'axios';
import type { Patient, Appointment, Ticket, ChatResponse } from '../types';

declare global {
  interface ImportMetaEnv {
    readonly VITE_API_URL?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Patients API
export const patientsApi = {
  getAll: () => api.get<Patient[]>('/patients'),
  search: (phone?: string, dateOfBirth?: string) => 
    api.get<Patient>('/patients/search', { params: { phone, dateOfBirth } }),
  create: (data: Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>) => 
    api.post<Patient>('/patients', data),
  update: (id: string, data: Partial<Patient>) => 
    api.patch<Patient>(`/patients/${id}`, data),
  delete: (id: string) => 
    api.delete(`/patients/${id}`),
};

// Appointments API
export const appointmentsApi = {
  getAll: () => api.get<Appointment[]>('/appointments'),
  getSlots: (count?: number) => 
    api.get<{ slots: { time: string; formatted: string }[] }>('/appointments/slots', { params: { count } }),
  getByPatient: (patientId: string) => 
    api.get<Appointment[]>(`/appointments/patient/${patientId}`),
  create: (data: {
    patientId: string;
    scheduledTime: string;
    appointmentType: string;
    notes?: string;
    duration?: number;
  }) => api.post<Appointment>('/appointments', data),
  update: (id: string, data: Partial<Appointment>) => 
    api.patch<Appointment>(`/appointments/${id}`, data),
  cancel: (id: string, reason?: string) => 
    api.post<Appointment>(`/appointments/${id}/cancel`, { reason }),
  markNoShow: (id: string) => 
    api.post<Appointment>(`/appointments/${id}/no-show`),
  delete: (id: string) => 
    api.delete(`/appointments/${id}`),
};

// Tickets API
export const ticketsApi = {
  getAll: (status?: string) => 
    api.get<Ticket[]>('/tickets', { params: { status } }),
  getByPatient: (patientId: string) => 
    api.get<Ticket[]>(`/tickets/patient/${patientId}`),
  create: (data: {
    patientId: string;
    appointmentId?: string;
    type: Ticket['type'];
    priority?: Ticket['priority'];
    details: Ticket['details'];
  }) => api.post<Ticket>('/tickets', data),
  update: (id: string, data: Partial<Ticket>) => 
    api.patch<Ticket>(`/tickets/${id}`, data),
  delete: (id: string) => 
    api.delete(`/tickets/${id}`),
};

// AI Chat API
export const aiApi = {
  chat: (message: string, sessionId?: string, systemPrompt?: string) => 
    api.post<ChatResponse>('/ai/chat', { message, sessionId, systemPrompt }),
  getSession: (sessionId: string) => 
    api.get(`/ai/session/${sessionId}`),
  clearSession: (sessionId: string) => 
    api.delete(`/ai/session/${sessionId}`),
};

export default api;
