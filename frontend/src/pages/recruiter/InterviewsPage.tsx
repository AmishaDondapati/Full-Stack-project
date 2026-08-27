import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, Video, MapPin } from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';

export function InterviewsPage() {
  const { user } = useAuthStore();

  // Fetch applications which contain interviews
  const { data, isLoading } = useQuery({
    queryKey: ['interviews', user?.id],
    queryFn: async () => {
      const r = await api.get('/applications?status=INTERVIEW_SCHEDULED&limit=50');
      return r.data;
    },
  });

  const apps: any[] = data?.data ?? [];
  const interviews = apps.flatMap(app =>
    (app.interviews ?? []).map((iv: any) => ({ ...iv, application: app }))
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Interviews</h1>
          <p className="text-sm text-gray-500">Scheduled and upcoming interviews</p>
        </div>
      </div>

      {isLoading ? <PageLoader /> : apps.length === 0 ? (
        <EmptyState
          title="No interviews scheduled"
          description="Interviews will appear here once candidates are shortlisted and interviews are scheduled."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {apps.map(app => (
            <div key={app.id} className="bg-white border border-gray-200 rounded-xl p-5">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-semibold text-gray-900">
                    {app.candidate?.user?.firstName} {app.candidate?.user?.lastName}
                  </p>
                  <p className="text-sm text-gray-500">{app.job?.title}</p>
                </div>
                <Badge label={app.status} />
              </div>

              {(app.interviews ?? []).map((iv: any) => (
                <div key={iv.id} className="mt-3 p-3 bg-blue-50 rounded-lg space-y-1 text-sm">
                  <div className="flex items-center gap-1.5 text-gray-600">
                    <Calendar size={13} />
                    {new Date(iv.scheduledAt).toLocaleString()}
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-600">
                    <Clock size={13} /> {iv.duration} minutes
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-600">
                    <Video size={13} /> {iv.type?.replace('_', ' ')}
                  </div>
                  {iv.meetingUrl && (
                    <a href={iv.meetingUrl} target="_blank" rel="noopener noreferrer"
                      className="text-blue-600 text-xs hover:underline">Join Meeting →</a>
                  )}
                  <Badge label={iv.status} />
                </div>
              ))}

              {(!app.interviews || app.interviews.length === 0) && (
                <p className="text-xs text-gray-400 mt-2">Interview details pending</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
