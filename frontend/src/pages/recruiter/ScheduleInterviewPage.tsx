import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';

export function ScheduleInterviewPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    applicationId: '', scheduledAt: '', duration: 60,
    type: 'VIDEO', location: '', meetingUrl: '', notes: '', panelists: '',
  });
  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

  // Get shortlisted applications for this recruiter's tenant
  const { data: appsData } = useQuery({
    queryKey: ['shortlisted-apps'],
    queryFn: async () => {
      const r = await api.get('/applications?status=SHORTLISTED&limit=100');
      return r.data.data ?? [];
    },
  });

  // Get interviewers
  const { data: usersData } = useQuery({
    queryKey: ['interviewers'],
    queryFn: async () => {
      const r = await api.get('/users?role=INTERVIEWER&limit=100');
      return r.data.data ?? [];
    },
  });

  const scheduleMut = useMutation({
    mutationFn: () => api.post('/interviews', {
      ...form,
      panelists: form.panelists ? form.panelists.split(',').map(s => s.trim()).filter(Boolean) : [],
    }),
    onSuccess: () => { toast.success('Interview scheduled!'); navigate('/interviews'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
        <Calendar className="text-blue-600" size={24}/> Schedule Interview
      </h1>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Application *</label>
          <select className={inp} value={form.applicationId} onChange={e => set('applicationId', e.target.value)}>
            <option value="">Select a shortlisted candidate...</option>
            {(appsData ?? []).map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.candidate?.user?.firstName} {a.candidate?.user?.lastName} — {a.job?.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Date & Time *</label>
            <input type="datetime-local" className={inp} value={form.scheduledAt} onChange={e => set('scheduledAt', e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Duration (minutes)</label>
            <input type="number" className={inp} value={form.duration} onChange={e => set('duration', Number(e.target.value))} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
            <select className={inp} value={form.type} onChange={e => set('type', e.target.value)}>
              {['VIDEO','PHONE','IN_PERSON','TECHNICAL','PANEL'].map(t => (
                <option key={t} value={t}>{t.replace('_',' ')}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Meeting URL</label>
            <input className={inp} placeholder="https://meet.google.com/..." value={form.meetingUrl} onChange={e => set('meetingUrl', e.target.value)} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Interviewers (select panelists)</label>
          <select className={inp} onChange={e => set('panelists', e.target.value)}>
            <option value="">Select interviewers...</option>
            {(usersData ?? []).map((u: any) => (
              <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>
            ))}
          </select>
          <p className="text-xs text-gray-400 mt-1">Selected: {form.panelists || 'none'}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
          <textarea rows={3} className={inp} placeholder="Interview instructions..."
            value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>

        <div className="flex gap-3 pt-2">
          <button onClick={() => scheduleMut.mutate()}
            disabled={!form.applicationId || !form.scheduledAt || scheduleMut.isPending}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {scheduleMut.isPending ? 'Scheduling...' : 'Schedule Interview'}
          </button>
          <button onClick={() => navigate('/interviews')} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
        </div>
      </div>
    </div>
  );
}
