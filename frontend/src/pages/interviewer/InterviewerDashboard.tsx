import { useQuery } from '@tanstack/react-query';
import { Calendar, CheckCircle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';

export function InterviewerDashboard() {
  const { user } = useAuthStore();

  const { data, isLoading } = useQuery({
    queryKey: ['interviewer-interviews'],
    queryFn: async () => { const r = await api.get('/interviews?limit=20'); return r.data; },
  });

  const interviews: any[] = data?.data ?? [];
  const upcoming = interviews.filter(i => i.status === 'SCHEDULED' && new Date(i.scheduledAt) >= new Date());
  const past     = interviews.filter(i => i.status === 'COMPLETED');

  const stats = [
    { icon: <Calendar className="text-blue-600" size={20}/>, label: 'Upcoming', value: upcoming.length, color: 'bg-blue-50' },
    { icon: <CheckCircle className="text-green-600" size={20}/>, label: 'Completed', value: past.length, color: 'bg-green-50' },
    { icon: <Clock className="text-orange-500" size={20}/>, label: 'Total', value: interviews.length, color: 'bg-orange-50' },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome, {user?.firstName}! 👋</h1>
      <p className="text-gray-500 text-sm mb-6">Interviewer Dashboard</p>

      <div className="grid grid-cols-3 gap-4 mb-8">
        {stats.map(s => (
          <div key={s.label} className={`${s.color} border border-gray-100 rounded-xl p-5 flex items-center gap-4`}>
            <div className="p-2 bg-white rounded-lg shadow-sm">{s.icon}</div>
            <div>
              <p className="text-sm text-gray-500">{s.label}</p>
              <p className="text-2xl font-bold text-gray-800">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {isLoading ? <PageLoader /> : (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">Upcoming Interviews</h2>
            <Link to="/interviews" className="text-sm text-blue-600 hover:underline">View all</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No upcoming interviews.</p>
          ) : (
            <div className="space-y-3">
              {upcoming.map((iv: any) => (
                <div key={iv.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div>
                    <p className="font-medium text-sm text-gray-800">
                      {iv.application?.candidate?.user?.firstName} {iv.application?.candidate?.user?.lastName}
                    </p>
                    <p className="text-xs text-gray-500">{iv.application?.job?.title} · {new Date(iv.scheduledAt).toLocaleString()}</p>
                  </div>
                  <Link to={`/interviews/${iv.id}`} className="text-xs text-blue-600 hover:underline">Details →</Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
