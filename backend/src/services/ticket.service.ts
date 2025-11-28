import db from '../database';
import { Ticket } from '../types';
import { v4 as uuidv4 } from 'uuid';
import logger, { auditLogger } from '../utils/logger';

export class TicketService {
  static createTicket(data: {
    patientId: string;
    appointmentId?: string;
    type: Ticket['type'];
    priority?: Ticket['priority'];
    details: Ticket['details'];
  }): Ticket {
    try {
      const now = new Date().toISOString();
      const ticket: Ticket = {
        id: uuidv4(),
        patientId: data.patientId,
        appointmentId: data.appointmentId,
        type: data.type,
        status: 'open',
        priority: data.priority || 'medium',
        details: data.details,
        createdAt: now,
        updatedAt: now,
      };
      
      const stmt = db.prepare(`
        INSERT INTO tickets (
          id, patientId, appointmentId, type, status, priority,
          details, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        ticket.id,
        ticket.patientId,
        ticket.appointmentId || null,
        ticket.type,
        ticket.status,
        ticket.priority,
        JSON.stringify(ticket.details),
        ticket.createdAt,
        ticket.updatedAt
      );
      
      auditLogger.info('Ticket created', {
        ticketId: ticket.id,
        patientId: ticket.patientId,
        type: ticket.type,
        action: 'create',
      });
      
      logger.info('New ticket created', { ticketId: ticket.id, type: ticket.type });
      
      // Send to Teams webhook if configured
      this.notifyTeams(ticket).catch(err => 
        logger.error('Failed to send Teams notification', { error: err })
      );
      
      return ticket;
    } catch (error) {
      logger.error('Error creating ticket', { error, data });
      throw error;
    }
  }
  
  static updateTicket(id: string, data: Partial<Ticket>): Ticket {
    try {
      const updates: string[] = [];
      const params: any[] = [];
      
      Object.entries(data).forEach(([key, value]) => {
        if (key !== 'id' && key !== 'createdAt' && value !== undefined) {
          if (key === 'details') {
            updates.push('details = ?');
            params.push(JSON.stringify(value));
          } else {
            updates.push(`${key} = ?`);
            params.push(value);
          }
        }
      });
      
      updates.push('updatedAt = ?');
      params.push(new Date().toISOString());
      
      if (data.status === 'resolved') {
        updates.push('resolvedAt = ?');
        params.push(new Date().toISOString());
      }
      
      params.push(id);
      
      const stmt = db.prepare(`
        UPDATE tickets SET ${updates.join(', ')} WHERE id = ?
      `);
      
      stmt.run(...params);
      
      auditLogger.info('Ticket updated', {
        ticketId: id,
        action: 'update',
        fields: Object.keys(data),
      });
      
      const result = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
      const ticket: Ticket = {
        ...result,
        details: JSON.parse(result.details),
      };
      
      return ticket;
    } catch (error) {
      logger.error('Error updating ticket', { error, id, data });
      throw error;
    }
  }
  
  static getAllTickets(status?: string, limit = 100): Ticket[] {
    try {
      let query = 'SELECT * FROM tickets';
      const params: any[] = [];
      
      if (status) {
        query += ' WHERE status = ?';
        params.push(status);
      }
      
      query += ' ORDER BY createdAt DESC LIMIT ?';
      params.push(limit);
      
      const stmt = db.prepare(query);
      const results = stmt.all(...params) as any[];
      
      return results.map(row => ({
        ...row,
        details: JSON.parse(row.details),
      }));
    } catch (error) {
      logger.error('Error getting tickets', { error });
      throw error;
    }
  }
  
  static getPatientTickets(patientId: string): Ticket[] {
    try {
      const stmt = db.prepare('SELECT * FROM tickets WHERE patientId = ? ORDER BY createdAt DESC');
      const results = stmt.all(patientId) as any[];
      
      return results.map(row => ({
        ...row,
        details: JSON.parse(row.details),
      }));
    } catch (error) {
      logger.error('Error getting patient tickets', { error, patientId });
      throw error;
    }
  }
  
  private static async notifyTeams(ticket: Ticket): Promise<void> {
    const { config } = await import('../config');
    
    if (!config.teams.webhookUrl) {
      return;
    }
    
    const message = {
      '@type': 'MessageCard',
      '@context': 'https://schema.org/extensions',
      summary: `New Ticket: ${ticket.type}`,
      themeColor: ticket.priority === 'high' ? 'FF0000' : '0078D7',
      title: `New ${ticket.type} Ticket`,
      sections: [
        {
          facts: [
            { name: 'Ticket ID:', value: ticket.id },
            { name: 'Patient ID:', value: ticket.patientId },
            { name: 'Priority:', value: ticket.priority.toUpperCase() },
            { name: 'Status:', value: ticket.status },
            { name: 'Details:', value: JSON.stringify(ticket.details, null, 2) },
          ],
        },
      ],
    };
    
    try {
      const response = await fetch(config.teams.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });
      
      if (!response.ok) {
        throw new Error(`Teams webhook failed: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Error sending Teams notification', { error });
    }
  }

  static deleteTicket(id: string): void {
    try {
      const stmt = db.prepare('DELETE FROM tickets WHERE id = ?');
      stmt.run(id);
      
      auditLogger.info('Ticket deleted', {
        ticketId: id,
        action: 'delete',
      });
      
      logger.info('Ticket deleted', { ticketId: id });
    } catch (error) {
      logger.error('Error deleting ticket', { error, id });
      throw error;
    }
  }
}
