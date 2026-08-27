import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, User, Star, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Badge } from '../../components/common/Badge';
import { PageLoader } from '../../components/common/Spinner';

export function InterviewDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['interview', id],
    queryFn: async () => { const r = await api.get(`/interviews/${id}`); return r.data.data; },
    enabled: !!id,
  });

  const [form, setForm] = useState({ rating: 7, technicalScore: 7, communicationScore: 7, problemSolvingScore: 7, notes: '', recommendation: 'YES' });
  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

  const feedbackMut = useMutation({
    mutationFn: () => api.post(`/interviews/${id}/feedback`, form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['interview', id] }); toast.success('Feedback submitted!'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  if (isLoading) return <PageLoader />;
  if (!data) return <div className="text-gray-500 p-8">Interview not found.</div>;

  const iv = data;
  const myFeedback = iv.feedbacks?.find((f: any) => f.userId === user?.id);
  const inp = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Interview Details</h1>
        <Badge label={iv.status} />
      </div>

      {/* Interview info */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-2 gap-4 text-sm">
        <div className="flex items-center gap-2 text-gray-600"><Calendar size={14}/> {new Date(iv.scheduledAt).toLocaleString()}</div>
        <div className="flex items-center gap-2 text-gray-600"><Clock size={14}/> {iv.duration} minutes · {iv.type}</div>
        {iv.meetingUrl && <div className="col-span-2"><a href={iv.meetingUrl} target="_blank" className="text-blue-600 hover:underline text-xs">Join Meeting →</a></div>}
      </div>

      {/* Candidate */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2"><User size={15}/> Candidate</h2>
        <p className="font-medium">{iv.application?.candidate?.user?.firstName} {iv.application?.candidate?.user?.lastName}</p>
        <p className="text-sm text-gray-500">{iv.application?.candidate?.user?.email}</p>
        <p className="text-sm text-gray-500 mt-1">Role: {iv.application?.job?.title}</p>
        {iv.application?.candidate?.skills?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {iv.application.candidate.skills.map((s: string) => (
              <span key={s} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs">{s}</span>
            ))}
          </div>
        )}
        {iv.application?.analysis && (
          <div className="mt-3 p-3 bg-green-50 rounded-lg text-xs">
            <p className="font-medium text-green-700 mb-1">AI Analysis</p>
            <p className="text-gray-600">Match Score: <strong>{iv.application.analysis.matchScore}%</strong></p>
            <p className="text-gray-500 mt-1">{iv.application.analysis.summary}</p>
          </div>
        )}
      </div>

      {/* Previous feedback */}
      {myFeedback ? (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5">
          <h2 className="font-semibold text-green-800 mb-2">Your Feedback (submitted)</h2>
          <div className="grid grid-cols-2 gap-2 text-sm text-green-700">
            <span>Overall: {myFeedback.rating}/10</span>
            <span>Technical: {myFeedback.technicalScore}/10</span>
            <span>Communication: {myFeedback.communicationScore}/10</span>
            <span>Problem Solving: {myFeedback.problemSolvingScore}/10</span>
          </div>
          <p className="text-sm text-green-700 mt-2"><strong>Recommendation:</strong> {myFeedback.recommendation}</p>
          <p className="text-sm text-gray-600 mt-1">{myFeedback.notes}</p>
        </div>
      ) : (iv.status === 'SCHEDULED' || iv.status === 'COMPLETED') ? (
        /* Submit feedback form */
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><Star size={15}/> Submit Feedback</h2>
          <div className="grid grid-cols-2 gap-4">
            {[
              { k: 'rating', l: 'Overall Rating' },
              { k: 'technicalScore', l: 'Technical' },
              { k: 'communicationScore', l: 'Communication' },
              { k: 'problemSolvingScore', l: 'Problem Solving' },
            ].map(({ k, l }) => (
              <div key={k}>
                <label className="block text-xs font-medium text-gray-600 mb-1">{l} (1–10)</label>
                <input type="number" min={1} max={10} className={inp}
                  value={(form as any)[k]} onChange={e => set(k, Number(e.target.value))} />
              </div>
            ))}
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Recommendation</label>
              <select className={inp} value={form.recommendation} onChange={e => set('recommendation', e.target.value)}>
                {['STRONG_YES','YES','NEUTRAL','NO','STRONG_NO'].map(r => <option key={r} value={r}>{r.replace('_',' ')}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
              <textarea rows={4} className={inp} placeholder="Detailed feedback..."
                value={form.notes} onChange={e => set('notes', e.target.value)} />
            </div>
          </div>
          <button onClick={() => feedbackMut.mutate()} disabled={!form.notes.trim() || feedbackMut.isPending}
            className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            <Send size={14}/> {feedbackMut.isPending ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
