import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import type { Application } from '../../types';

const STATUSES = ['APPLIED','UNDER_REVIEW','SHORTLISTED','INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED','SELECTED','REJECTED'];

export function ApplicationsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const isCandidate = user?.role === 'CANDIDATE';

  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['applications', status, page, user?.id],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (status) params.set('status', status);
      const r = await api.get(`/applications?${params}`);
      return r.data;
    },
  });

  const apps: Application[] = data?.data ?? [];
  const meta = data?.meta;

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/applications/${id}/status`, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['applications'] }); toast.success('Status updated'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Applications</h1>
          <p className="text-sm text-gray-500">
            {isCandidate ? 'Track your job applications' : 'Review and manage candidates'}
          </p>
        </div>
        <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-full text-sm">
          {meta?.total ?? 0} total
        </span>
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2 mb-5">
        {['', ...STATUSES].map(s => (
          <button key={s} onClick={() => { setStatus(s); setPage(1); }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition ${
              status === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}>
            {s || 'All'}
          </button>
        ))}
      </div>

      {isLoading ? <PageLoader /> : apps.length === 0 ? (
        <EmptyState
          title={isCandidate ? "No applications yet" : "No applications found"}
          description={isCandidate ? "Apply for jobs to see them here." : "Applications will appear here when candidates apply."}
        />
      ) : (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 text-gray-600 font-medium">
                    {isCandidate ? 'Job' : 'Candidate'}
                  </th>
                  <th className="text-left px-4 py-3 text-gray-600 font-medium hidden md:table-cell">
                    {isCandidate ? 'Company' : 'Job'}
                  </th>
                  <th className="text-left px-4 py-3 text-gray-600 font-medium">Status</th>
                  {!isCandidate && (
                    <th className="text-left px-4 py-3 text-gray-600 font-medium hidden lg:table-cell">AI Score</th>
                  )}
                  <th className="text-left px-4 py-3 text-gray-600 font-medium hidden md:table-cell">Applied</th>
                  {!isCandidate && <th className="text-left px-4 py-3 text-gray-600 font-medium">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {apps.map(app => (
                  <tr key={app.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {isCandidate
                        ? app.job?.title ?? '—'
                        : `${app.candidate?.user?.firstName ?? ''} ${app.candidate?.user?.lastName ?? ''}`
                      }
                    </td>
                    <td className="px-4 py-3 text-gray-500 hidden md:table-cell">
                      {isCandidate
                        ? app.job?.tenant?.name ?? '—'
                        : app.job?.title ?? '—'
                      }
                    </td>
                    <td className="px-4 py-3"><Badge label={app.status} /></td>
                    {!isCandidate && (
                      <td className="px-4 py-3 hidden lg:table-cell">
                        {app.analysis?.matchScore != null ? (
                          <span className={`font-semibold ${app.analysis.matchScore >= 70 ? 'text-green-600' : app.analysis.matchScore >= 40 ? 'text-yellow-600' : 'text-red-500'}`}>
                            {app.analysis.matchScore}%
                          </span>
                        ) : <span className="text-gray-400 text-xs">Pending</span>}
                      </td>
                    )}
                    <td className="px-4 py-3 text-gray-400 hidden md:table-cell">
                      {new Date(app.createdAt).toLocaleDateString()}
                    </td>
                    {!isCandidate && (
                      <td className="px-4 py-3">
                        <select
                          defaultValue={app.status}
                          onChange={e => statusMutation.mutate({ id: app.id, status: e.target.value })}
                          className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none">
                          {STATUSES.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">← Prev</button>
              <span className="text-sm text-gray-500">{page} / {meta.totalPages}</span>
              <button disabled={page >= meta.totalPages} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
