import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3, Building2, Users, Activity, Search,
  ToggleLeft, ToggleRight, Plus, X, Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../../services/api';
import { PageLoader } from '../../../components/common/Spinner';
import { EmptyState } from '../../../components/common/EmptyState';
import { Badge } from '../../../components/common/Badge';

type Tab = 'overview' | 'companies' | 'users' | 'activity';

export function PlatformPage() {
  const qc = useQueryClient();
  const [tab, setTab]         = useState<Tab>('overview');
  const [search, setSearch]   = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newCo, setNewCo]     = useState({ name: '', industry: '', website: '', description: '' });

  // Full stats
  const { data: stats } = useQuery({
    queryKey: ['platform-stats-full'],
    queryFn: async () => { const r = await api.get('/tenants/stats/full'); return r.data.data; },
    refetchInterval: 30_000,
  });

  // Health
  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const r = await api.get('/health/live', { baseURL: '' });
      return r.data;
    },
    refetchInterval: 30_000,
  });

  // Tenants
  const { data: tenantsData, isLoading: loadingTenants } = useQuery({
    queryKey: ['tenants', search],
    queryFn: async () => {
      const p = new URLSearchParams({ limit: '50' });
      if (search) p.set('search', search);
      const r = await api.get(`/tenants?${p}`);
      return r.data;
    },
    enabled: tab === 'companies',
  });

  // Users
  const { data: usersData, isLoading: loadingUsers } = useQuery({
    queryKey: ['platform-users', search],
    queryFn: async () => {
      const p = new URLSearchParams({ limit: '50' });
      if (search) p.set('search', search);
      const r = await api.get(`/users?${p}`);
      return r.data;
    },
    enabled: tab === 'users',
  });

  // Audit logs
  const { data: auditData, isLoading: loadingAudit } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => {
      const r = await api.get('/tenants/audit?limit=100');
      return r.data;
    },
    enabled: tab === 'activity',
  });

  const toggleTenantMut = useMutation({
    mutationFn: (id: string) => api.patch(`/tenants/${id}/status`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['platform-stats-full'] });
      toast.success('Company status updated');
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const toggleUserMut = useMutation({
    mutationFn: (id: string) => api.patch(`/users/${id}/status`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['platform-users'] }); toast.success('User status updated'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const createCompanyMut = useMutation({
    mutationFn: () => api.post('/tenants', newCo),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['platform-stats-full'] });
      toast.success('Company created!');
      setShowCreate(false);
      setNewCo({ name: '', industry: '', website: '', description: '' });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const statCards = stats ? [
    { label: 'Total Companies',  value: stats.tenants?.total,        color: 'bg-blue-50   text-blue-700' },
    { label: 'Active',           value: stats.tenants?.active,       color: 'bg-green-50  text-green-700' },
    { label: 'Suspended',        value: stats.tenants?.suspended,    color: 'bg-red-50    text-red-700' },
    { label: 'Total Users',      value: stats.users?.total,          color: 'bg-purple-50 text-purple-700' },
    { label: 'Candidates',       value: stats.users?.candidates,     color: 'bg-cyan-50   text-cyan-700' },
    { label: 'Company Admins',   value: stats.users?.companyAdmins,  color: 'bg-orange-50 text-orange-700' },
    { label: 'Recruiters',       value: stats.users?.recruiters,     color: 'bg-indigo-50 text-indigo-700' },
    { label: 'Interviewers',     value: stats.users?.interviewers,   color: 'bg-pink-50   text-pink-700' },
    { label: 'Total Jobs',       value: stats.jobs?.total,           color: 'bg-yellow-50 text-yellow-700' },
    { label: 'Published Jobs',   value: stats.jobs?.published,       color: 'bg-lime-50   text-lime-700' },
    { label: 'Applications',     value: stats.applications?.total,   color: 'bg-teal-50   text-teal-700' },
    { label: 'Interviews',       value: stats.interviews?.total,     color: 'bg-violet-50 text-violet-700' },
  ] : [];

  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Platform Admin</h1>
        {tab === 'companies' && (
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
            <Plus size={16}/> Create Company
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        {(['overview','companies','users','activity'] as Tab[]).map(t => (
          <button key={t} onClick={() => { setTab(t); setSearch(''); }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition ${tab === t ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW ── */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {statCards.map(s => (
              <div key={s.label} className={`${s.color.split(' ')[0]} border border-gray-100 rounded-xl p-4`}>
                <p className="text-xs text-gray-500 mb-1">{s.label}</p>
                <p className={`text-2xl font-bold ${s.color.split(' ')[1]}`}>{s.value ?? '—'}</p>
              </div>
            ))}
          </div>

          {/* Recent Companies */}
          {stats?.recentCompanies?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-800 mb-4">Recent Companies</h2>
              <div className="space-y-2">
                {stats.recentCompanies.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <div>
                      <p className="font-medium text-sm">{c.name}</p>
                      <p className="text-xs text-gray-400">{c.industry} · {new Date(c.createdAt).toLocaleDateString()}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {c.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Users */}
          {stats?.recentUsers?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-800 mb-4">Recent Registrations</h2>
              <div className="space-y-2">
                {stats.recentUsers.map((u: any) => (
                  <div key={u.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <div>
                      <p className="font-medium text-sm">{u.firstName} {u.lastName}</p>
                      <p className="text-xs text-gray-400">{u.email} · {u.tenant?.name ?? 'No company'}</p>
                    </div>
                    <Badge label={u.role} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── COMPANIES ── */}
      {tab === 'companies' && (
        <div>
          {/* Create form */}
          {showCreate && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-gray-800">New Company</h3>
                <button onClick={() => setShowCreate(false)}><X size={16} className="text-gray-400"/></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input className={inp} placeholder="Company Name *" value={newCo.name} onChange={e => setNewCo(n => ({ ...n, name: e.target.value }))} />
                <input className={inp} placeholder="Industry" value={newCo.industry} onChange={e => setNewCo(n => ({ ...n, industry: e.target.value }))} />
                <input className={inp} placeholder="Website" value={newCo.website} onChange={e => setNewCo(n => ({ ...n, website: e.target.value }))} />
                <input className={inp} placeholder="Description" value={newCo.description} onChange={e => setNewCo(n => ({ ...n, description: e.target.value }))} />
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => createCompanyMut.mutate()} disabled={!newCo.name || createCompanyMut.isPending}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50">
                  {createCompanyMut.isPending ? 'Creating...' : 'Create'}
                </button>
              </div>
            </div>
          )}

          <div className="relative mb-4 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search companies..."
              className="w-full pl-8 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
          </div>

          {loadingTenants ? <PageLoader /> : (tenantsData?.data ?? []).length === 0 ? (
            <EmptyState title="No companies found" />
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    {['Company','Industry','Users','Jobs','Status','Action'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-gray-600 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(tenantsData?.data ?? []).map((t: any) => (
                    <tr key={t.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{t.name}</p>
                        <p className="text-xs text-gray-400">{new Date(t.createdAt).toLocaleDateString()}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-500">{t.industry ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-500">{t._count?.users ?? 0}</td>
                      <td className="px-4 py-3 text-gray-500">{t._count?.jobs ?? 0}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${t.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {t.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => toggleTenantMut.mutate(t.id)} className="text-gray-400 hover:text-blue-600">
                          {t.isActive ? <ToggleRight size={20}/> : <ToggleLeft size={20}/>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── USERS ── */}
      {tab === 'users' && (
        <div>
          <div className="relative mb-4 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..."
              className="w-full pl-8 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
          </div>
          {loadingUsers ? <PageLoader /> : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    {['Name','Email','Role','Company','Status','Toggle'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-gray-600 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(usersData?.data ?? []).map((u: any) => (
                    <tr key={u.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">{u.firstName} {u.lastName}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{u.email}</td>
                      <td className="px-4 py-3"><Badge label={u.role} /></td>
                      <td className="px-4 py-3 text-gray-500">{u.tenant?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => toggleUserMut.mutate(u.id)} className="text-gray-400 hover:text-blue-600">
                          {u.isActive ? <ToggleRight size={20}/> : <ToggleLeft size={20}/>}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── ACTIVITY ── */}
      {tab === 'activity' && (
        <div>
          <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
            <Activity size={16}/> Platform Activity Log
          </h2>
          {loadingAudit ? <PageLoader /> : (auditData?.data ?? []).length === 0 ? (
            <EmptyState title="No activity yet" />
          ) : (
            <div className="space-y-2">
              {(auditData?.data ?? []).map((log: any) => (
                <div key={log.id} className="bg-white border border-gray-100 rounded-lg px-4 py-3 flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-400 mt-2 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800">{log.description}</p>
                    <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400">
                      <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded">{log.action}</span>
                      <span className="flex items-center gap-1"><Clock size={10}/> {new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
