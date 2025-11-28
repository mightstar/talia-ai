import { useQuery } from '@tanstack/react-query';
import { patientsApi, appointmentsApi, ticketsApi } from '../api';
import { Users, Calendar, AlertCircle, Clock, TrendingUp, Phone } from 'lucide-react';

export default function Dashboard() {
  const { data: patients } = useQuery({
    queryKey: ['patients'],
    queryFn: () => patientsApi.getAll().then(res => res.data),
  });

  const { data: appointments } = useQuery({
    queryKey: ['appointments'],
    queryFn: () => appointmentsApi.getAll().then(res => res.data),
  });

  const { data: tickets } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => ticketsApi.getAll().then(res => res.data),
  });

  const stats = [
    {
      name: 'Total Patients',
      value: patients?.length || 0,
      icon: Users,
      change: '+12%',
      trend: 'up',
      gradient: 'from-blue-500 to-blue-600',
      bgGradient: 'from-blue-50 to-blue-100',
    },
    {
      name: 'Scheduled',
      value: appointments?.filter(a => a.status === 'scheduled').length || 0,
      icon: Calendar,
      change: '+8%',
      trend: 'up',
      gradient: 'from-green-500 to-emerald-600',
      bgGradient: 'from-green-50 to-green-100',
    },
    {
      name: 'Open Tickets',
      value: tickets?.filter(t => t.status === 'open' || t.status === 'in-progress').length || 0,
      icon: AlertCircle,
      change: '-3%',
      trend: 'down',
      gradient: 'from-amber-500 to-orange-600',
      bgGradient: 'from-amber-50 to-amber-100',
    },
    {
      name: 'No-Shows',
      value: appointments?.filter(a => a.status === 'no-show').length || 0,
      icon: Clock,
      change: '-15%',
      trend: 'down',
      gradient: 'from-rose-500 to-red-600',
      bgGradient: 'from-rose-50 to-rose-100',
    },
  ];

  const recentAppointments = appointments?.slice(0, 5) || [];
  const openTickets = tickets?.filter(t => t.status !== 'resolved').slice(0, 5) || [];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-primary-600 to-primary-700 rounded-2xl shadow-xl">
        <div className="absolute inset-0 bg-grid-white/10" />
        <div className="relative px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Welcome back! 👋</h1>
              <p className="text-primary-100 text-sm">
                Here's what's happening with your clinic today
              </p>
            </div>
            <div className="hidden md:flex items-center gap-3">
              <div className="bg-white/20 backdrop-blur-sm rounded-xl px-4 py-3 border border-white/30">
                <div className="flex items-center gap-2 text-white">
                  <Phone className="h-5 w-5" />
                  <div>
                    <p className="text-xs opacity-90">AI Status</p>
                    <p className="text-sm font-semibold">Active & Ready</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, idx) => (
          <div
            key={stat.name}
            className="group relative bg-white overflow-hidden rounded-2xl shadow-lg border border-slate-200 hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
            style={{ animationDelay: `${idx * 100}ms` }}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${stat.bgGradient} opacity-50`} />
            <div className="relative p-6">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-600 mb-1">
                    {stat.name}
                  </p>
                  <p className="text-3xl font-bold text-slate-900 mb-2">
                    {stat.value}
                  </p>
                  <div className="flex items-center gap-1">
                    <TrendingUp className={`h-4 w-4 ${stat.trend === 'up' ? 'text-green-600' : 'text-red-600 rotate-180'}`} />
                    <span className={`text-sm font-semibold ${stat.trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>
                      {stat.change}
                    </span>
                    <span className="text-xs text-slate-500 ml-1">vs last week</span>
                  </div>
                </div>
                <div className={`flex-shrink-0 rounded-xl bg-gradient-to-br ${stat.gradient} p-3 shadow-lg`}>
                  <stat.icon className="h-6 w-6 text-white" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Appointments */}
        <div className="bg-white shadow-xl rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary-600" />
                Recent Appointments
              </h2>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
                Last 5
              </span>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAppointments.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Calendar className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">No appointments yet</p>
              </div>
            ) : (
              recentAppointments.map((appointment) => (
                <div key={appointment.id} className="px-6 py-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {new Date(appointment.scheduledTime).toLocaleDateString('en-US', { 
                          month: 'short', 
                          day: 'numeric' 
                        })} at{' '}
                        {new Date(appointment.scheduledTime).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {appointment.appointmentType}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        appointment.status === 'scheduled'
                          ? 'bg-green-100 text-green-700 border border-green-200'
                          : appointment.status === 'no-show'
                          ? 'bg-red-100 text-red-700 border border-red-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <div className={`h-1.5 w-1.5 rounded-full ${
                        appointment.status === 'scheduled' ? 'bg-green-500' :
                        appointment.status === 'no-show' ? 'bg-red-500' : 'bg-slate-500'
                      }`} />
                      {appointment.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Open Tickets */}
        <div className="bg-white shadow-xl rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" />
                Open Tickets
              </h2>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
                Active
              </span>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {openTickets.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <AlertCircle className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">No open tickets</p>
              </div>
            ) : (
              openTickets.map((ticket) => (
                <div key={ticket.id} className="px-6 py-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-sm font-semibold text-slate-900 capitalize">
                          {ticket.type.replace('-', ' ')}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                            ticket.priority === 'high'
                              ? 'bg-red-100 text-red-700'
                              : ticket.priority === 'medium'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          <div className={`h-1 w-1 rounded-full ${
                            ticket.priority === 'high' ? 'bg-red-500' :
                            ticket.priority === 'medium' ? 'bg-amber-500' : 'bg-blue-500'
                          }`} />
                          {ticket.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-1">
                        {ticket.details.notes || 'No details'}
                      </p>
                    </div>
                    <div className="flex-shrink-0 flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          ticket.priority === 'high'
                            ? 'bg-red-100 text-red-800'
                            : ticket.priority === 'medium'
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {ticket.priority}
                      </span>
                      <span className="text-xs text-gray-500">{ticket.status}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
