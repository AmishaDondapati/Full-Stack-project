import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, Users, Briefcase, FileText, Calendar } from 'lucide-react';
import api from '../../../services/api';
import { useAuthStore } from '../../../store/authStore';
import { PageLoader } from '../../../components/common/Spinner';

export function CompanyPage() {
  const { user } = useAuthStore();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['company-stats'],
    queryFn: async () => { const r = await api.get('/users/stats'); return r.data.data; },
  });

  const { data: recentApps } = useQuery({
    queryKey: ['recent-apps'],
    queryFn: async () => { const r = await api.get('/applications?limit=5'); return r.data.data ?? []; },
  });

  const cards = stats ? [
    { icon: <Briefcase className="text-blue-600" size={20}/>,  label: 'Total Jobs',       value: stats.jobs?.total ?? 0,       sub: `${stats.jobs?.published ?? 0} published`, color: 'bg-blue-50',   to: '/jobs' },
    { icon: <FileText  className="text-purple-600" size={20}/>, label: 'Applications',     value: stats.applications?.total ?? 0, sub: `${stats.applications?.shortlisted ?? 0} shortlisted`, color: 'bg-purple-50', to: '/applications' },
    { icon: <Users     className="text-green-600" size={20}/>,  label: 'Team',             value: (stats.team?.recruiters ?? 0) + (stats.team?.interviewers ?? 0), sub: `${stats.team?.recruiters ?? 0} recruiters`, color: 'bg-green-50', to: '/company/users' },
    { icon: <Calendar  className="text-orange-500" size={20}/>, label: 'Upcoming Interviews', value: stats.interviews?.upcoming ?? 0, sub: 'scheduled', color: 'bg-orange-50', to: '/interviews' },
  ] : [];

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <Building2 className="text-blue-600" size={28}/>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Company Dashboard</h1>
          <p className="text-sm text-gray-500">Manage your company's recruitment pipeline</p>
        </div>
      </div>

      {isLoading ? <PageLoader /> : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {cards.map(c => (
            <Link key={c.label} to={c.to} className={`${c.color} border border-gray-100 rounded-xl p-5 flex items-center gap-3 hover:shadow-md transition`}>
              <div className="p-2 bg-white rounded-lg shadow-sm">{c.icon}</div>
              <div>
                <p className="text-xs text-gray-500">{c.label}</p>
                <p className="text-2xl font-bold text-gray-800">{c.value}</p>
                <p className="text-xs text-gray-400">{c.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Application pipeline */}
      {stats && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
          <h2 className="font-semibold text-gray-800 mb-4">Application Pipeline</h2>
          <div className="flex gap-2 flex-wrap">
            {[
              { label: 'Applied',    value: stats.applications?.applied ?? 0,    color: 'bg-blue-100 text-blue-700' },
              { label: 'Reviewing',  value: stats.applications?.underReview ?? 0, color: 'bg-yellow-100 text-yellow-700' },
              { label: 'Shortlisted',value: stats.applications?.shortlisted ?? 0, color: 'bg-purple-100 text-purple-700' },
              { label: 'Interview',  value: stats.applications?.interview ?? 0,  color: 'bg-indigo-100 text-indigo-700' },
              { label: 'Selected',   value: stats.applications?.selected ?? 0,   color: 'bg-green-100 text-green-700' },
              { label: 'Rejected',   value: stats.applications?.rejected ?? 0,   color: 'bg-red-100 text-red-700' },
            ].map(s => (
              <div key={s.label} className={`${s.color} rounded-lg px-3 py-2 text-center min-w-[80px]`}>
                <p className="text-xl font-bold">{s.value}</p>
                <p className="text-xs">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent applications */}
      {(recentApps ?? []).length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">Recent Applications</h2>
            <Link to="/applications" className="text-sm text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-2">
            {recentApps.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                <div>
                  <p className="text-sm font-medium text-gray-800">{a.candidate?.user?.firstName} {a.candidate?.user?.lastName}</p>
                  <p className="text-xs text-gray-500">{a.job?.title}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${a.status === 'SELECTED' ? 'bg-green-100 text-green-700' : a.status === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                  {a.status.replace('_',' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

