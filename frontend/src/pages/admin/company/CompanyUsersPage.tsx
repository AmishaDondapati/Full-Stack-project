import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, ToggleLeft, ToggleRight, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../../services/api';
import { Badge } from '../../../components/common/Badge';
import { PageLoader } from '../../../components/common/Spinner';
import { EmptyState } from '../../../components/common/EmptyState';

export function CompanyUsersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole]     = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', role: 'RECRUITER' });

  const { data, isLoading } = useQuery({
    queryKey: ['company-users', search, role],
    queryFn: async () => {
      const p = new URLSearchParams({ limit: '50' });
      if (search) p.set('search', search);
      if (role)   p.set('role', role);
      const r = await api.get(`/users?${p}`);
      return r.data;
    },
  });

  const createMut = useMutation({
    mutationFn: (d: any) => api.post('/users', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company-users'] }); toast.success('User created! Default password: Welcome@123'); setShowForm(false); setForm({ firstName: '', lastName: '', email: '', role: 'RECRUITER' }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const toggleMut = useMutation({
    mutationFn: (id: string) => api.patch(`/users/${id}/status`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company-users'] }); toast.success('Status updated'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const users: any[] = data?.data ?? [];
  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team</h1>
          <p className="text-sm text-gray-500">Manage recruiters and interviewers</p>
        </div>
        <button onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
          <UserPlus size={16}/> Add User
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-6">
          <h3 className="font-semibold mb-3">New Team Member</h3>
          <div className="grid grid-cols-2 gap-3">
            <input className={inp} placeholder="First Name" value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} />
            <input className={inp} placeholder="Last Name"  value={form.lastName}  onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} />
            <input className={inp} placeholder="Email"      type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            <select className={inp} value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
              <option value="RECRUITER">Recruiter</option>
              <option value="INTERVIEWER">Interviewer</option>
            </select>
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={() => createMut.mutate(form)} disabled={createMut.isPending}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50">
              {createMut.isPending ? 'Creating...' : 'Create User'}
            </button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..."
            className="w-full pl-8 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
        </div>
        <select value={role} onChange={e => setRole(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">All Roles</option>
          <option value="RECRUITER">Recruiter</option>
          <option value="INTERVIEWER">Interviewer</option>
          <option value="COMPANY_ADMIN">Admin</option>
        </select>
      </div>

      {isLoading ? <PageLoader /> : users.length === 0 ? (
        <EmptyState title="No users found" description="Add team members to get started." />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 text-gray-600 font-medium">Name</th>
                <th className="text-left px-4 py-3 text-gray-600 font-medium">Email</th>
                <th className="text-left px-4 py-3 text-gray-600 font-medium">Role</th>
                <th className="text-left px-4 py-3 text-gray-600 font-medium">Status</th>
                <th className="text-left px-4 py-3 text-gray-600 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u: any) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{u.firstName} {u.lastName}</td>
                  <td className="px-4 py-3 text-gray-500">{u.email}</td>
                  <td className="px-4 py-3"><Badge label={u.role} /></td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleMut.mutate(u.id)}
                      className="text-gray-400 hover:text-blue-600 transition">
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
  );
}

