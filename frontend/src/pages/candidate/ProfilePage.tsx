import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { User, BookOpen, Briefcase, Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { PageLoader } from '../../components/common/Spinner';

export function CandidateProfilePage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: async () => { const r = await api.get('/candidates/me'); return r.data.data; },
  });

  const updateMut = useMutation({
    mutationFn: (d: any) => api.patch('/candidates/me', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); toast.success('Profile saved'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const addEduMut = useMutation({
    mutationFn: (d: any) => api.post('/candidates/me/education', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); toast.success('Education added'); setShowEduForm(false); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const delEduMut = useMutation({
    mutationFn: (id: string) => api.delete(`/candidates/me/education/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const addExpMut = useMutation({
    mutationFn: (d: any) => api.post('/candidates/me/experience', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); toast.success('Experience added'); setShowExpForm(false); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const delExpMut = useMutation({
    mutationFn: (id: string) => api.delete(`/candidates/me/experience/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const [form, setForm] = useState<any>(null);
  const [showEduForm, setShowEduForm] = useState(false);
  const [showExpForm, setShowExpForm] = useState(false);
  const [eduForm, setEduForm] = useState({ institution: '', degree: '', field: '', startYear: '', endYear: '' });
  const [expForm, setExpForm] = useState({ company: '', title: '', location: '', startDate: '', endDate: '', description: '' });
  const [skillsText, setSkillsText] = useState('');

  const profile = data;
  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

  if (isLoading) return <PageLoader />;

  const cur = form ?? profile;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">My Profile</h1>

      {/* Basic Info */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><User size={16} className="text-blue-500" /> Basic Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: 'headline', label: 'Headline', placeholder: 'Full-Stack Developer | React & Node.js' },
            { key: 'phone',    label: 'Phone',    placeholder: '+91 98765 43210' },
            { key: 'location', label: 'Location', placeholder: 'Bengaluru, India' },
            { key: 'linkedIn', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/...' },
            { key: 'github',   label: 'GitHub',   placeholder: 'https://github.com/...' },
            { key: 'portfolioUrl', label: 'Portfolio', placeholder: 'https://...' },
          ].map(f => (
            <div key={f.key}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
              <input className={inp} placeholder={f.placeholder}
                defaultValue={cur?.[f.key] ?? ''}
                onChange={e => setForm((p: any) => ({ ...(p ?? cur), [f.key]: e.target.value }))} />
            </div>
          ))}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">Bio</label>
            <textarea rows={3} className={inp} placeholder="Tell recruiters about yourself..."
              defaultValue={cur?.bio ?? ''}
              onChange={e => setForm((p: any) => ({ ...(p ?? cur), bio: e.target.value }))} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">Skills (comma separated)</label>
            <input className={inp} placeholder="React, Node.js, TypeScript, PostgreSQL"
              defaultValue={cur?.skills?.join(', ') ?? ''}
              onChange={e => setSkillsText(e.target.value)} />
          </div>
        </div>
        <button onClick={() => updateMut.mutate({ ...form, ...(skillsText ? { skills: skillsText.split(',').map((s: string) => s.trim()).filter(Boolean) } : {}) })}
          disabled={updateMut.isPending}
          className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          <Save size={14} /> {updateMut.isPending ? 'Saving...' : 'Save Profile'}
        </button>
      </div>

      {/* Education */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2"><BookOpen size={16} className="text-green-500" /> Education</h2>
          <button onClick={() => setShowEduForm(v => !v)} className="flex items-center gap-1 text-xs text-blue-600 hover:underline"><Plus size={13} /> Add</button>
        </div>

        {showEduForm && (
          <div className="bg-blue-50 rounded-lg p-4 mb-4 grid grid-cols-2 gap-3">
            {['institution', 'degree', 'field', 'startYear', 'endYear'].map(k => (
              <input key={k} className={inp} placeholder={k.charAt(0).toUpperCase() + k.slice(1)}
                value={(eduForm as any)[k]} onChange={e => setEduForm(f => ({ ...f, [k]: e.target.value }))} />
            ))}
            <div className="col-span-2 flex gap-2">
              <button onClick={() => addEduMut.mutate({ ...eduForm, startYear: Number(eduForm.startYear), endYear: eduForm.endYear ? Number(eduForm.endYear) : undefined })}
                disabled={addEduMut.isPending} className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs">Add</button>
              <button onClick={() => setShowEduForm(false)} className="px-3 py-1.5 border rounded-lg text-xs">Cancel</button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {(profile?.education ?? []).map((e: any) => (
            <div key={e.id} className="flex items-start justify-between py-2 border-b border-gray-50 last:border-0">
              <div>
                <p className="font-medium text-sm text-gray-800">{e.degree} in {e.field}</p>
                <p className="text-xs text-gray-500">{e.institution} · {e.startYear}–{e.endYear ?? 'Present'}</p>
              </div>
              <button onClick={() => delEduMut.mutate(e.id)} className="text-gray-300 hover:text-red-500 transition"><Trash2 size={14} /></button>
            </div>
          ))}
          {!profile?.education?.length && !showEduForm && <p className="text-sm text-gray-400">No education added yet.</p>}
        </div>
      </div>

      {/* Experience */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2"><Briefcase size={16} className="text-purple-500" /> Experience</h2>
          <button onClick={() => setShowExpForm(v => !v)} className="flex items-center gap-1 text-xs text-blue-600 hover:underline"><Plus size={13} /> Add</button>
        </div>

        {showExpForm && (
          <div className="bg-purple-50 rounded-lg p-4 mb-4 grid grid-cols-2 gap-3">
            {[
              { k: 'company', p: 'Company' }, { k: 'title', p: 'Job Title' },
              { k: 'location', p: 'Location' }, { k: 'startDate', p: 'Start Date (YYYY-MM-DD)' },
              { k: 'endDate', p: 'End Date (leave blank if current)' },
            ].map(({ k, p }) => (
              <input key={k} className={inp} placeholder={p}
                value={(expForm as any)[k]} onChange={e => setExpForm(f => ({ ...f, [k]: e.target.value }))} />
            ))}
            <div className="col-span-2">
              <textarea rows={2} className={inp} placeholder="Description..."
                value={expForm.description} onChange={e => setExpForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="col-span-2 flex gap-2">
              <button onClick={() => addExpMut.mutate({ ...expForm, isCurrent: !expForm.endDate })}
                disabled={addExpMut.isPending} className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs">Add</button>
              <button onClick={() => setShowExpForm(false)} className="px-3 py-1.5 border rounded-lg text-xs">Cancel</button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {(profile?.experience ?? []).map((e: any) => (
            <div key={e.id} className="flex items-start justify-between py-2 border-b border-gray-50 last:border-0">
              <div>
                <p className="font-medium text-sm text-gray-800">{e.title} @ {e.company}</p>
                <p className="text-xs text-gray-500">{e.location} · {new Date(e.startDate).getFullYear()}–{e.endDate ? new Date(e.endDate).getFullYear() : 'Present'}</p>
                {e.description && <p className="text-xs text-gray-400 mt-0.5">{e.description}</p>}
              </div>
              <button onClick={() => delExpMut.mutate(e.id)} className="text-gray-300 hover:text-red-500 transition"><Trash2 size={14} /></button>
            </div>
          ))}
          {!profile?.experience?.length && !showExpForm && <p className="text-sm text-gray-400">No experience added yet.</p>}
        </div>
      </div>
    </div>
  );
}
