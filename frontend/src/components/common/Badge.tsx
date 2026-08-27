// ─── Reusable status badge ────────────────────────────────────────────────────

const statusColors: Record<string, string> = {
  // Application statuses
  APPLIED:              'bg-blue-100 text-blue-700',
  UNDER_REVIEW:         'bg-yellow-100 text-yellow-700',
  SHORTLISTED:          'bg-purple-100 text-purple-700',
  INTERVIEW_SCHEDULED:  'bg-indigo-100 text-indigo-700',
  INTERVIEW_COMPLETED:  'bg-cyan-100 text-cyan-700',
  SELECTED:             'bg-green-100 text-green-700',
  REJECTED:             'bg-red-100 text-red-700',
  // Job statuses
  DRAFT:      'bg-gray-100 text-gray-600',
  PUBLISHED:  'bg-green-100 text-green-700',
  CLOSED:     'bg-orange-100 text-orange-700',
  ARCHIVED:   'bg-gray-200 text-gray-500',
  // Interview
  SCHEDULED:  'bg-blue-100 text-blue-700',
  COMPLETED:  'bg-green-100 text-green-700',
  CANCELLED:  'bg-red-100 text-red-700',
  // Roles
  CANDIDATE:      'bg-blue-100 text-blue-700',
  RECRUITER:      'bg-purple-100 text-purple-700',
  INTERVIEWER:    'bg-indigo-100 text-indigo-700',
  COMPANY_ADMIN:  'bg-orange-100 text-orange-700',
  PLATFORM_ADMIN: 'bg-red-100 text-red-700',
};

interface BadgeProps {
  label: string;
  variant?: string;
}

export function Badge({ label, variant }: BadgeProps) {
  const key = variant ?? label;
  const color = statusColors[key] ?? 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${color}`}>
      {label.replace(/_/g, ' ')}
    </span>
  );
}
