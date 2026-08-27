import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, FileText, Trash2, ExternalLink, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { PageLoader } from '../../components/common/Spinner';

export function ResumePage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: async () => { const r = await api.get('/candidates/me'); return r.data.data; },
  });

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('resume', file);
      return api.post('/resumes', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); toast.success('Resume uploaded!'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const deleteMut = useMutation({
    mutationFn: () => api.delete('/resumes'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['candidate-profile'] }); toast.success('Resume deleted'); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const handleFile = (file: File) => {
    const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowed.includes(file.type)) { toast.error('Only PDF and Word documents allowed'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('File size must be under 10MB'); return; }
    uploadMut.mutate(file);
  };

  if (isLoading) return <PageLoader />;

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Resume</h1>

      {profile?.resumeUrl ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-green-100 rounded-xl"><FileText className="text-green-600" size={24} /></div>
            <div className="flex-1">
              <p className="font-semibold text-gray-800">Resume uploaded</p>
              <p className="text-sm text-gray-500 font-mono truncate">{profile.resumeKey}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <a href={`http://localhost:5000${profile.resumeUrl}`} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              <ExternalLink size={14} /> View Resume
            </a>
            <button onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
              <Upload size={14} /> Replace
            </button>
            <button onClick={() => { if (confirm('Delete your resume?')) deleteMut.mutate(); }}
              className="flex items-center gap-1.5 px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm hover:bg-red-50">
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition ${
            dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
          }`}>
          <Upload className="mx-auto text-gray-300 mb-3" size={40} />
          <p className="font-semibold text-gray-700">{uploadMut.isPending ? 'Uploading...' : 'Drop your resume here or click to browse'}</p>
          <p className="text-sm text-gray-400 mt-1">PDF or Word · Max 10MB</p>
        </div>
      )}

      <input ref={fileRef} type="file" accept=".pdf,.doc,.docx" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />

      <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg flex gap-2">
        <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-amber-700">
          Upload your resume so recruiters and our AI can match you to the right jobs automatically.
          AI analysis runs automatically when you apply.
        </p>
      </div>
    </div>
  );
}
