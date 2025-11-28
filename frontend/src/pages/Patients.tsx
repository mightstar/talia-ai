import { useQuery } from '@tanstack/react-query';
import { patientsApi } from '../api';
import { format } from 'date-fns';
import { User, Phone, Mail, Calendar, Users } from 'lucide-react';

export default function Patients() {
  const { data: patients, isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => patientsApi.getAll().then(res => res.data),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients Directory</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage and view all patient records
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white rounded-xl px-4 py-2 shadow-md border border-slate-200">
          <Users className="h-5 w-5 text-primary-600" />
          <span className="text-lg font-bold text-slate-900">{patients?.length || 0}</span>
          <span className="text-sm text-slate-500">Total</span>
        </div>
      </div>



      <div className="bg-white shadow-xl rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Patient
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Contact
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Date of Birth
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Insurance
                </th>
                <th className="px-6 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {patients?.map((patient) => (
                <tr key={patient.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center">
                      <div className="flex-shrink-0 h-12 w-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-lg">
                        <User className="h-6 w-6 text-white" />
                      </div>
                      <div className="ml-4">
                        <div className="text-sm font-semibold text-slate-900">
                          {patient.firstName} {patient.lastName}
                        </div>
                        {patient.reasonForVisit && (
                          <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {patient.reasonForVisit}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center text-sm text-slate-900">
                        <Phone className="h-3.5 w-3.5 mr-2 text-slate-400" />
                        {patient.phone}
                      </div>
                      {patient.email && (
                        <div className="flex items-center text-sm text-slate-500">
                          <Mail className="h-3.5 w-3.5 mr-2 text-slate-400" />
                          {patient.email}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center text-sm text-slate-700">
                      <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                      {format(new Date(patient.dateOfBirth), 'MMM dd, yyyy')}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm font-medium text-slate-900">
                      {patient.insuranceProvider || 'Not provided'}
                    </div>
                    {patient.insurancePolicyNumber && (
                      <div className="text-xs text-slate-500 mt-1 font-mono">
                        #{patient.insurancePolicyNumber}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        patient.isNewPatient
                          ? 'bg-blue-100 text-blue-700 border border-blue-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <div className={`h-1.5 w-1.5 rounded-full ${
                        patient.isNewPatient ? 'bg-blue-500' : 'bg-slate-500'
                      }`} />
                      {patient.isNewPatient ? 'New' : 'Existing'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {(!patients || patients.length === 0) && (
            <div className="text-center py-12 text-slate-500">
              No patients found
            </div>
          )}
        </div>
      </div>


    </div>
  );
}
