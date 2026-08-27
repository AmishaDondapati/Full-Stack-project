import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, MapPin, Briefcase, Users, Edit2, Trash2, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import type { Job } from '../../types';

export function JobsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const isReadOnly = user?.role === 'CANDIDATE' || user?.role === 'INTERVIEWER';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);

  // Fetch jobs
  const { data, isLoading } = useQuery({
    queryKey: ['jobs', search, status, page, user?.tenantId],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '12' });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const r = await api.get(`/jobs?${params}`);
      return r.data;
    },
  });

  const jobs: Job[] = data?.data ?? [];
  const meta = data?.meta;

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/jobs/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['jobs'] }); toast.success('Job deleted'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  // Quick status change
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/jobs/${id}`, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['jobs'] }); toast.success('Job updated'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Jobs</h1>
          <p className="text-gray-500 text-sm">
            {isReadOnly ? 'Browse available positions' : 'Manage your job postings'}
          </p>
        </div>
        {!isReadOnly && (
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium">
            <Plus size={16} /> Create Job
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search jobs..."
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        </div>
        {!isReadOnly && (
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="CLOSED">Closed</option>
          </select>
        )}
      </div>

      {/* Job Create Form */}
      {showForm && <JobForm onClose={() => setShowForm(false)} />}

      {/* Jobs Grid */}
      {isLoading ? <PageLoader /> : jobs.length === 0 ? (
        <EmptyState
          title="No jobs found"
          description={isReadOnly ? 'Check back later for new openings.' : 'Create your first job posting to start recruiting.'}
          action={!isReadOnly ? (
            <button onClick={() => setShowForm(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              Create Job
            </button>
          ) : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {jobs.map(job => (
              <div key={job.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">{job.title}</h3>
                    <p className="text-sm text-gray-500">{job.tenant?.name}</p>
                  </div>
                  <Badge label={job.status} />
                </div>

                <div className="space-y-1 text-sm text-gray-500 mb-3">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={13} /> {job.location}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Briefcase size={13} /> {job.employmentType?.replace('_', ' ')}
                  </div>
                  {job._count && (
                    <div className="flex items-center gap-1.5">
                      <Users size={13} /> {job._count.applications} applications
                    </div>
                  )}
                </div>

                {job.skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {job.skills.slice(0, 3).map(s => (
                      <span key={s} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-xs">{s}</span>
                    ))}
                    {job.skills.length > 3 && (
                      <span className="text-xs text-gray-400">+{job.skills.length - 3}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <Link to={`/jobs/${job.id}`}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:underline">
                    <Eye size={13} /> View
                  </Link>
                  {!isReadOnly && (
                    <>
                      {job.status === 'DRAFT' && (
                        <button onClick={() => statusMutation.mutate({ id: job.id, status: 'PUBLISHED' })}
                          className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full hover:bg-green-200">
                          Publish
                        </button>
                      )}
                      {job.status === 'PUBLISHED' && (
                        <button onClick={() => statusMutation.mutate({ id: job.id, status: 'CLOSED' })}
                          className="text-xs px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full hover:bg-orange-200">
                          Close
                        </button>
                      )}
                      <button onClick={() => { if (confirm('Delete this job?')) deleteMutation.mutate(job.id); }}
                        className="ml-auto text-gray-400 hover:text-red-500 transition">
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">← Prev</button>
              <span className="text-sm text-gray-500">Page {page} of {meta.totalPages}</span>
              <button disabled={page >= meta.totalPages} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Inline Job Create Form ───────────────────────────────────────────────────
function JobForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '', description: '', location: '', employmentType: 'FULL_TIME',
    experienceRequired: '', skillsText: '', salaryMin: '', salaryMax: '',
  });

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.description || !form.location) {
      toast.error('Title, description, and location are required'); return;
    }
    setSaving(true);
    try {
      await api.post('/jobs', {
        title: form.title, description: form.description, location: form.location,
        employmentType: form.employmentType,
        experienceRequired: form.experienceRequired || undefined,
        skills: form.skillsText ? form.skillsText.split(',').map(s => s.trim()).filter(Boolean) : [],
        salaryMin: form.salaryMin ? Number(form.salaryMin) : undefined,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : undefined,
      });
      qc.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Job created!');
      onClose();
    } catch (e) { toast.error(getErrorMessage(e)); }
    finally { setSaving(false); }
  };

  const inp = "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400";

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-6">
      <h3 className="font-semibold text-gray-800 mb-4">New Job Posting</h3>
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <input className={inp} placeholder="Job Title *" value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <textarea className={inp} rows={3} placeholder="Job Description *"
            value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <input className={inp} placeholder="Location *" value={form.location} onChange={e => set('location', e.target.value)} />
        <select className={inp} value={form.employmentType} onChange={e => set('employmentType', e.target.value)}>
          <option value="FULL_TIME">Full Time</option>
          <option value="PART_TIME">Part Time</option>
          <option value="CONTRACT">Contract</option>
          <option value="INTERNSHIP">Internship</option>
          <option value="FREELANCE">Freelance</option>
        </select>
        <input className={inp} placeholder="Experience (e.g. 2-4 years)" value={form.experienceRequired} onChange={e => set('experienceRequired', e.target.value)} />
        <input className={inp} placeholder="Skills (comma separated)" value={form.skillsText} onChange={e => set('skillsText', e.target.value)} />
        <input className={inp} placeholder="Min Salary (optional)" type="number" value={form.salaryMin} onChange={e => set('salaryMin', e.target.value)} />
        <input className={inp} placeholder="Max Salary (optional)" type="number" value={form.salaryMax} onChange={e => set('salaryMax', e.target.value)} />
        <div className="md:col-span-2 flex gap-3">
          <button type="submit" disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Creating...' : 'Create Job'}
          </button>
          <button type="button" onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
        </div>
      </form>
    </div>
  );
}
