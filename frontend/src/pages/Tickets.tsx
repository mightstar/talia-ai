import { useQuery } from '@tanstack/react-query';
import { ticketsApi } from '../api';
import { format } from 'date-fns';
import { AlertCircle, Clock, CheckCircle2 } from 'lucide-react';

export default function Tickets() {
  const { data: tickets, isLoading } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => ticketsApi.getAll().then(res => res.data),
  });

  if (isLoading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  const priorityColors = {
    low: 'bg-green-100 text-green-800',
    medium: 'bg-yellow-100 text-yellow-800',
    high: 'bg-red-100 text-red-800',
  };

  const statusIcons = {
    open: AlertCircle,
    'in-progress': Clock,
    resolved: CheckCircle2,
    'needs-human': AlertCircle,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tickets</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track issues and follow-ups that need attention
        </p>
      </div>

      <div className="bg-white shadow-xl rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            All Tickets ({tickets?.length || 0})
          </h2>
        </div>
        
        <div className="divide-y divide-gray-200">
          {tickets && tickets.length > 0 ? (
            tickets.map((ticket) => {
              const StatusIcon = statusIcons[ticket.status];
              return (
                <div key={ticket.id} className="px-6 py-4 hover:bg-gray-50">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3 flex-1">
                      <div className={`mt-1 p-2 rounded-lg ${
                        ticket.priority === 'high' 
                          ? 'bg-red-100' 
                          : ticket.priority === 'medium'
                          ? 'bg-yellow-100'
                          : 'bg-green-100'
                      }`}>
                        <StatusIcon className={`h-5 w-5 ${
                          ticket.priority === 'high' 
                            ? 'text-red-600' 
                            : ticket.priority === 'medium'
                            ? 'text-yellow-600'
                            : 'text-green-600'
                        }`} />
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-sm font-semibold text-gray-900">
                            {ticket.type.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                          </h3>
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${priorityColors[ticket.priority]}`}>
                            {ticket.priority}
                          </span>
                        </div>
                        
                        {ticket.details.reason && (
                          <p className="text-sm text-gray-600 mb-2">
                            <span className="font-medium">Reason:</span> {ticket.details.reason}
                          </p>
                        )}
                        
                        {ticket.details.notes && (
                          <p className="text-sm text-gray-600 mb-2">
                            {ticket.details.notes}
                          </p>
                        )}
                        
                        <div className="flex items-center gap-4 text-xs text-gray-500 mt-2">
                          <span>Patient ID: {ticket.patientId.slice(0, 8)}...</span>
                          <span>•</span>
                          <span>{format(new Date(ticket.createdAt), 'MMM dd, yyyy h:mm a')}</span>
                          {ticket.details.contactAttempts && (
                            <>
                              <span>•</span>
                              <span>{ticket.details.contactAttempts} contact attempts</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="ml-4 flex-shrink-0">
                      <span className={`text-xs font-medium rounded-lg px-3 py-1.5 border-2 ${
                        ticket.status === 'resolved'
                          ? 'bg-green-50 text-green-700 border-green-200'
                          : ticket.status === 'in-progress'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : ticket.status === 'needs-human'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                      }`}>
                        {ticket.status === 'needs-human' ? 'Needs Human' : ticket.status === 'in-progress' ? 'In Progress' : ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="text-center py-12 text-slate-500">
              No tickets found
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
