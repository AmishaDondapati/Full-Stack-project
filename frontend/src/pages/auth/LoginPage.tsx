import { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import type { LoginResponse, ApiResponse } from '../../types';

const schema = z.object({
  email:    z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
type FormData = z.infer<typeof schema>;

// ─── Error messages from Google OAuth callback ────────────────────────────────
const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled:  'Google sign-in was cancelled.',
  invalid_state:     'Security check failed. Please try again.',
  no_id_token:       'Google did not return a valid token. Please try again.',
  invalid_token:     'Could not verify your Google identity. Please try again.',
  unverified_email:  'Your Google account email is not verified.',
  account_error:     'Account setup failed. Please try email/password registration.',
  oauth_failed:      'Google sign-in failed. Please try again.',
};

export function LoginPage() {
  const navigate      = useNavigate();
  const [params]      = useSearchParams();
  const { setAuth, isAuthenticated } = useAuthStore();
  const [loading, setLoading]        = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Show OAuth error if Google redirected back with ?error=
  useEffect(() => {
    const error = params.get('error');
    if (error) {
      toast.error(OAUTH_ERRORS[error] ?? 'Sign-in failed. Please try again.');
    }
  }, [params]);

  // Already logged in — redirect away
  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true });
  }, [isAuthenticated, navigate]);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  // ── Email + password login ─────────────────────────────────────────────────
  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const res = await api.post<ApiResponse<LoginResponse>>('/auth/login', data);
      const { user, tokens } = res.data.data;
      setAuth(user, tokens.accessToken, tokens.refreshToken);
      toast.success(`Welcome back, ${user.firstName}!`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // ── Google OAuth — redirect browser to backend which redirects to Google ──
  const handleGoogleSignIn = () => {
    setGoogleLoading(true);
    // Same origin — no need for absolute URL
    window.location.href = '/api/v1/auth/google';
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-md">

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-blue-600">RecruitAI</h1>
          <p className="text-gray-500 mt-1">Sign in to your account</p>
        </div>

        {/* Email / Password form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              {...register('email')}
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              {...register('password')}
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{ backgroundColor: loading ? '#93c5fd' : '#2563eb' }}
            className="w-full py-2.5 text-white rounded-lg font-medium transition-colors hover:opacity-90 disabled:cursor-not-allowed"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-gray-200" />
          <span className="text-xs text-gray-400 font-medium">OR</span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>

        {/* Google Sign-In button */}
        <button
          onClick={handleGoogleSignIn}
          disabled={googleLoading}
          className="w-full flex items-center justify-center gap-3 px-4 py-2.5 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {/* Official Google "G" logo SVG */}
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#4285F4" d="M46.14 24.5c0-1.63-.15-3.2-.43-4.7H24v8.9h12.43a10.63 10.63 0 0 1-4.61 6.97v5.8h7.47c4.37-4.02 6.85-9.95 6.85-16.97z"/>
            <path fill="#34A853" d="M24 47c6.28 0 11.55-2.08 15.4-5.64l-7.47-5.8c-2.08 1.4-4.74 2.22-7.93 2.22-6.1 0-11.27-4.12-13.12-9.65H3.14v5.99A23.97 23.97 0 0 0 24 47z"/>
            <path fill="#FBBC05" d="M10.88 28.13A14.4 14.4 0 0 1 10.13 24c0-1.43.25-2.82.75-4.13v-5.99H3.14A23.97 23.97 0 0 0 .03 24c0 3.87.93 7.53 2.57 10.77l8.28-6.64z"/>
            <path fill="#EA4335" d="M24 9.5c3.44 0 6.52 1.18 8.95 3.5l6.7-6.7C35.54 2.36 30.27 0 24 0A23.97 23.97 0 0 0 3.14 13.23l7.74 6.64C12.73 13.62 17.9 9.5 24 9.5z"/>
          </svg>
          {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
        </button>

        {/* Links */}
        <div className="mt-5 text-center text-sm text-gray-500 space-y-1.5">
          <p>
            New candidate?{' '}
            <Link to="/register" className="text-blue-600 hover:underline font-medium">Create account</Link>
          </p>
          <p>
            Register a company?{' '}
            <Link to="/company/register" className="text-blue-600 hover:underline font-medium">Register company</Link>
          </p>
        </div>

        {/* Dev hint */}
        <div className="mt-5 p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs text-gray-500">
          <p className="font-medium mb-1">Test accounts (email/password):</p>
          <p>Candidate: <span className="font-mono">candidate@test.com</span> / <span className="font-mono">Test1234</span></p>
          <p>Admin: <span className="font-mono">admin@techcorp.com</span> / <span className="font-mono">Test1234</span></p>
        </div>

      </div>
    </div>
  );
}
