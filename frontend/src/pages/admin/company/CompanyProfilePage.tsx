import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../../services/api';
import { PageLoader } from '../../../components/common/Spinner';

export function CompanyProfilePage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['my-tenant'],
    queryFn: async () => { const r = await api.get('/tenants/my/profile'); return r.data.data; },
  });

  const [form, setForm] = useState<any>({});
  useEffect(() => { if (data) setForm(data); }, [data]);

  const updateMut = useMutation({
    mutationFn: (d: any) => api.patch('/tenants/my/profile', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-tenant'] }); toast.success('Company profile saved'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  if (isLoading) return <PageLoader />;
  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';
  const set = (k: string, v: string) => setForm((f: any) => ({ ...f, [k]: v }));

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
        <Building2 className="text-blue-600" size={24}/> Company Profile
      </h1>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Company Name</label>
          <input className={inp} value={form.name ?? ''} onChange={e => set('name', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Industry</label>
          <input className={inp} placeholder="Technology, Finance..." value={form.industry ?? ''} onChange={e => set('industry', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Website</label>
          <input className={inp} placeholder="https://company.com" value={form.website ?? ''} onChange={e => set('website', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
          <textarea rows={4} className={inp} placeholder="About your company..." value={form.description ?? ''} onChange={e => set('description', e.target.value)} />
        </div>
        <div className="pt-2 border-t border-gray-100 text-xs text-gray-400">
          Slug: <span className="font-mono">{form.slug}</span>
        </div>
        <button onClick={() => updateMut.mutate({ name: form.name, industry: form.industry, website: form.website, description: form.description })}
          disabled={updateMut.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          <Save size={14}/> {updateMut.isPending ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </div>
  );
}

