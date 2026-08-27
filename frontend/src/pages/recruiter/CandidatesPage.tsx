import { useQuery } from '@tanstack/react-query';
import { Users, Mail, MapPin, Star } from 'lucide-react';
import api from '../../services/api';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';

export function CandidatesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['candidates-applications'],
    queryFn: async () => {
      const r = await api.get('/applications?limit=50');
      return r.data;
    },
  });

  const applications: any[] = data?.data ?? [];

  // Group by candidate — deduplicate
  const candidateMap = new Map<string, any>();
  applications.forEach(app => {
    if (app.candidate && !candidateMap.has(app.candidate.id)) {
      candidateMap.set(app.candidate.id, { ...app.candidate, latestApp: app });
    }
  });
  const candidates = Array.from(candidateMap.values());

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Candidates</h1>
          <p className="text-sm text-gray-500">Candidates who applied to your jobs</p>
        </div>
        <span className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-full text-sm">
          {candidates.length} candidates
        </span>
      </div>

      {isLoading ? <PageLoader /> : candidates.length === 0 ? (
        <EmptyState
          title="No candidates yet"
          description="Candidates will appear here once they apply to your job postings."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {candidates.map(c => (
            <div key={c.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-bold">
                    {c.user?.firstName?.[0]}{c.user?.lastName?.[0]}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">
                      {c.user?.firstName} {c.user?.lastName}
                    </p>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <Mail size={11} /> {c.user?.email}
                    </p>
                  </div>
                </div>
                {c.latestApp?.analysis?.matchScore != null && (
                  <div className="flex items-center gap-1 text-sm font-semibold text-green-600">
                    <Star size={14} />
                    {c.latestApp.analysis.matchScore}%
                  </div>
                )}
              </div>

              {c.location && (
                <p className="text-xs text-gray-400 flex items-center gap-1 mb-2">
                  <MapPin size={11} /> {c.location}
                </p>
              )}

              {c.skills?.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {c.skills.slice(0, 4).map((s: string) => (
                    <span key={s} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs">{s}</span>
                  ))}
                  {c.skills.length > 4 && (
                    <span className="text-xs text-gray-400">+{c.skills.length - 4}</span>
                  )}
                </div>
              )}

              {c.latestApp && (
                <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
                  Applied for: <span className="font-medium text-gray-700">{c.latestApp.job?.title}</span>
                </div>
              )}

              {c.resumeUrl && (
                <a href={c.resumeUrl} target="_blank" rel="noopener noreferrer"
                  className="mt-2 inline-block text-xs text-blue-600 hover:underline">
                  View Resume →
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
