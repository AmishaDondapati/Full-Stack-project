import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, MapPin, Briefcase, Clock, DollarSign, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import type { Job } from '../../types';

export function JobSearchPage() {
  const qc = useQueryClient();
  const [search, setSearch]         = useState('');
  const [location, setLocation]     = useState('');
  const [empType, setEmpType]       = useState('');
  const [page, setPage]             = useState(1);
  const [applying, setApplying]     = useState<string | null>(null);
  const [coverLetters, setCoverLetters] = useState<Record<string, string>>({});
  const [expandedJob, setExpandedJob] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['public-jobs', search, location, empType, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), limit: '12', status: 'PUBLISHED' });
      if (search)   p.set('search', search);
      if (location) p.set('location', location);
      if (empType)  p.set('employmentType', empType);
      const r = await api.get(`/jobs?${p}`);
      return r.data;
    },
  });

  const applyMut = useMutation({
    mutationFn: ({ jobId, coverLetter }: { jobId: string; coverLetter?: string }) =>
      api.post(`/applications/jobs/${jobId}`, { coverLetter }),
    onSuccess: (_, { jobId }) => {
      toast.success('Application submitted!');
      setApplying(null);
      qc.invalidateQueries({ queryKey: ['candidate-applications'] });
      qc.invalidateQueries({ queryKey: ['public-jobs'] });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const jobs: Job[] = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Browse Jobs</h1>
        <p className="text-sm text-gray-500">Find your next opportunity</p>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search jobs, skills..."
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
        </div>
        <div className="relative min-w-[160px]">
          <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={location} onChange={e => { setLocation(e.target.value); setPage(1); }} placeholder="Location"
            className="w-full pl-8 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
        </div>
        <select value={empType} onChange={e => { setEmpType(e.target.value); setPage(1); }}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">All Types</option>
          {['FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP','FREELANCE'].map(t => (
            <option key={t} value={t}>{t.replace('_',' ')}</option>
          ))}
        </select>
      </div>

      {isLoading ? <PageLoader /> : jobs.length === 0 ? (
        <EmptyState title="No jobs found" description="Try adjusting your search filters." />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {jobs.map(job => (
              <div key={job.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">{job.title}</h3>
                    <p className="text-sm text-gray-500">{(job as any).tenant?.name}</p>
                  </div>
                  <Badge label={job.employmentType?.replace('_',' ') ?? ''} />
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-gray-500 mb-3">
                  <span className="flex items-center gap-1"><MapPin size={12}/> {job.location}</span>
                  {job.experienceRequired && <span className="flex items-center gap-1"><Clock size={12}/> {job.experienceRequired}</span>}
                  {job.salaryMin && <span className="flex items-center gap-1"><DollarSign size={12}/> {job.salaryMin}–{job.salaryMax} {job.currency}</span>}
                </div>

                {job.skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {job.skills.slice(0,4).map(s => <span key={s} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-xs">{s}</span>)}
                    {job.skills.length > 4 && <span className="text-xs text-gray-400">+{job.skills.length - 4}</span>}
                  </div>
                )}

                {expandedJob === job.id && (
                  <div className="text-sm text-gray-600 mb-3 border-t pt-3 whitespace-pre-line line-clamp-6">
                    {job.description}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <button onClick={() => setExpandedJob(expandedJob === job.id ? null : job.id)}
                    className="text-xs text-blue-600 hover:underline">
                    {expandedJob === job.id ? 'Less' : 'Details'}
                  </button>

                  {applying === job.id ? (
                    <div className="flex-1 flex gap-2">
                      <input value={coverLetters[job.id] ?? ''} onChange={e => setCoverLetters(p => ({ ...p, [job.id]: e.target.value }))}
                        placeholder="Optional cover letter..." className="flex-1 px-2 py-1 border rounded text-xs" />
                      <button onClick={() => applyMut.mutate({ jobId: job.id, coverLetter: coverLetters[job.id] })}
                        disabled={applyMut.isPending} className="px-3 py-1 bg-blue-600 text-white rounded text-xs disabled:opacity-50">
                        {applyMut.isPending ? '...' : 'Submit'}
                      </button>
                      <button onClick={() => setApplying(null)} className="px-2 py-1 border rounded text-xs">Cancel</button>
                    </div>
                  ) : (
                    <button onClick={() => setApplying(job.id)}
                      className="ml-auto px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700">
                      Apply Now
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button disabled={page <= 1} onClick={() => setPage(p => p-1)} className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">← Prev</button>
              <span className="text-sm text-gray-500">{page} / {meta.totalPages}</span>
              <button disabled={page >= meta.totalPages} onClick={() => setPage(p => p+1)} className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
