import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, FileText, Users, Bell, TrendingUp, Clock } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import api from '../../services/api';
import { PageLoader } from '../../components/common/Spinner';
import { Badge } from '../../components/common/Badge';

interface Stats {
  jobs?: number;
  applications?: number;
  notifications?: number;
  candidates?: number;
}

export function DashboardPage() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<Stats>({});
  const [recentApps, setRecentApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [notifsRes, appsRes] = await Promise.allSettled([
          api.get('/notifications?limit=5&unreadOnly=false'),
          api.get('/applications?limit=5'),
        ]);

        if (notifsRes.status === 'fulfilled') {
          setStats(s => ({ ...s, notifications: notifsRes.value.data.data.unreadCount ?? 0 }));
        }
        if (appsRes.status === 'fulfilled') {
          const data = appsRes.value.data;
          setRecentApps(data.data ?? []);
          setStats(s => ({ ...s, applications: data.meta?.total ?? 0 }));
        }
      } catch { /* ignore */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  const isRecruiter  = user?.role === 'RECRUITER' || user?.role === 'COMPANY_ADMIN';
  const isCandidate  = user?.role === 'CANDIDATE';
  const isPlatAdmin  = user?.role === 'PLATFORM_ADMIN';

  const cards = [
    ...(isRecruiter ? [
      { icon: <Briefcase className="text-blue-600" size={22} />,   label: 'Jobs',         value: stats.jobs ?? '—',         to: '/jobs',        color: 'bg-blue-50' },
      { icon: <FileText className="text-purple-600" size={22} />,  label: 'Applications', value: stats.applications ?? '—', to: '/applications', color: 'bg-purple-50' },
      { icon: <Users className="text-green-600" size={22} />,      label: 'Candidates',   value: stats.candidates ?? '—',   to: '/candidates',   color: 'bg-green-50' },
    ] : []),
    ...(isCandidate ? [
      { icon: <FileText className="text-purple-600" size={22} />,  label: 'My Applications', value: stats.applications ?? '—', to: '/applications', color: 'bg-purple-50' },
      { icon: <Briefcase className="text-blue-600" size={22} />,   label: 'Browse Jobs',     value: 'Search',                   to: '/jobs',         color: 'bg-blue-50' },
    ] : []),
    { icon: <Bell className="text-orange-500" size={22} />, label: 'Notifications', value: stats.notifications ?? '—', to: '/notifications', color: 'bg-orange-50' },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.firstName}! 👋
        </h1>
        <p className="text-gray-500 mt-1 flex items-center gap-2">
          <Badge label={user?.role ?? ''} />
          {user?.role !== 'PLATFORM_ADMIN' && user?.role !== 'CANDIDATE' && (
            <span className="text-sm">· {user?.tenantId ? 'Company account' : ''}</span>
          )}
        </p>
      </div>

      {/* Stat cards */}
      {loading ? <PageLoader /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-8">
          {cards.map(c => (
            <Link key={c.label} to={c.to}
              className={`${c.color} border border-gray-100 rounded-xl p-5 flex items-center gap-4 hover:shadow-md transition-shadow`}>
              <div className="p-2 bg-white rounded-lg shadow-sm">{c.icon}</div>
              <div>
                <p className="text-sm text-gray-500">{c.label}</p>
                <p className="text-2xl font-bold text-gray-800">{c.value}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Recent activity */}
      {recentApps.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800 flex items-center gap-2">
              <Clock size={16} className="text-gray-400" /> Recent Applications
            </h2>
            <Link to="/applications" className="text-sm text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {recentApps.map((app: any) => (
              <div key={app.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                <div>
                  <p className="font-medium text-gray-800 text-sm">
                    {app.job?.title ?? 'Job'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {app.candidate?.user
                      ? `${app.candidate.user.firstName} ${app.candidate.user.lastName}`
                      : app.job?.tenant?.name ?? ''}
                  </p>
                </div>
                <Badge label={app.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions for empty state */}
      {!loading && recentApps.length === 0 && (
        <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center">
          <TrendingUp size={36} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500 font-medium">No activity yet</p>
          <p className="text-sm text-gray-400 mt-1">
            {isCandidate ? 'Browse jobs and apply to get started.' : 'Create a job posting to start receiving applications.'}
          </p>
          <Link to={isCandidate ? '/jobs' : '/jobs'}
            className="mt-4 inline-block px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition">
            {isCandidate ? 'Browse Jobs' : 'Create Job'}
          </Link>
        </div>
      )}
    </div>
  );
}
