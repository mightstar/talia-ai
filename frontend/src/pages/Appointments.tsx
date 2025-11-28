import { useQuery } from '@tanstack/react-query';
import { appointmentsApi } from '../api';
import { format } from 'date-fns';
import { Calendar, Clock, FileText } from 'lucide-react';

export default function Appointments() {
  const { data: appointments, isLoading } = useQuery({
    queryKey: ['appointments'],
    queryFn: () => appointmentsApi.getAll().then(res => res.data),
  });

  if (isLoading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  const statusColors = {
    scheduled: 'bg-green-100 text-green-800',
    completed: 'bg-blue-100 text-blue-800',
    cancelled: 'bg-gray-100 text-gray-800',
    'no-show': 'bg-red-100 text-red-800',
    rescheduled: 'bg-yellow-100 text-yellow-800',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
        <p className="mt-1 text-sm text-slate-500">
          View patient appointments
        </p>
      </div>

      <div className="bg-white shadow-xl rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            All Appointments ({appointments?.length || 0})
          </h2>
        </div>
        
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Date & Time
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Duration
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {appointments?.map((appointment) => (
                <tr key={appointment.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center text-sm font-medium text-slate-900">
                        <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                        {format(new Date(appointment.scheduledTime), 'MMM dd, yyyy')}
                      </div>
                      <div className="flex items-center text-sm text-slate-500">
                        <Clock className="h-4 w-4 mr-2 text-slate-400" />
                        {format(new Date(appointment.scheduledTime), 'h:mm a')}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-slate-900 capitalize">
                      {appointment.appointmentType}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-slate-700">
                      {appointment.duration} min
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        statusColors[appointment.status]
                      }`}
                    >
                      {appointment.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {appointment.notes ? (
                      <div className="flex items-start text-sm text-slate-500">
                        <FileText className="h-4 w-4 mr-2 text-slate-400 flex-shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{appointment.notes}</span>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-400">No notes</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {(!appointments || appointments.length === 0) && (
            <div className="text-center py-12 text-slate-500">
              No appointments found
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
