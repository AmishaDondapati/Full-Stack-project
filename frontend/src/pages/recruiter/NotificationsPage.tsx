import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { PageLoader } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import type { Notification } from '../../types';

const typeColors: Record<string, string> = {
  APPLICATION_SUBMITTED:    'bg-blue-500',
  APPLICATION_STATUS_CHANGED: 'bg-purple-500',
  INTERVIEW_SCHEDULED:      'bg-indigo-500',
  DEFAULT:                  'bg-gray-400',
};

export function NotificationsPage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const r = await api.get('/notifications?limit=50');
      return r.data.data;
    },
  });

  const notifications: Notification[] = data?.notifications ?? [];
  const unreadCount: number = data?.unreadCount ?? 0;

  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notifications'] }); toast.success('All marked as read'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            Notifications
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 bg-red-500 text-white text-xs rounded-full">{unreadCount}</span>
            )}
          </h1>
          <p className="text-sm text-gray-500">Your activity and updates</p>
        </div>
        {unreadCount > 0 && (
          <button onClick={() => markAll.mutate()}
            className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
            <CheckCheck size={15} /> Mark all read
          </button>
        )}
      </div>

      {isLoading ? <PageLoader /> : notifications.length === 0 ? (
        <EmptyState title="No notifications" description="You're all caught up!" />
      ) : (
        <div className="space-y-2">
          {notifications.map(n => (
            <div key={n.id}
              className={`flex items-start gap-3 p-4 rounded-xl border transition ${
                n.isRead ? 'bg-white border-gray-100' : 'bg-blue-50 border-blue-100'
              }`}>
              <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${
                n.isRead ? 'bg-gray-300' : (typeColors[n.type] ?? typeColors.DEFAULT)
              }`} />
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${n.isRead ? 'text-gray-700' : 'text-gray-900'}`}>
                  {n.title}
                </p>
                <p className="text-sm text-gray-500 mt-0.5">{n.message}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              {!n.isRead && (
                <button onClick={() => markRead.mutate(n.id)}
                  className="flex-shrink-0 p-1 text-blue-600 hover:bg-blue-100 rounded-full transition"
                  title="Mark as read">
                  <Check size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
