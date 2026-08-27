import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import toast from 'react-hot-toast';
import type { User } from '../../types';

// ─── OAuth Callback Page ──────────────────────────────────────────────────────
// This page lives at /auth/callback — it is the frontend destination that the
// backend redirects to after Google OAuth succeeds.
//
// The backend sends:
//   /auth/callback?accessToken=...&refreshToken=...&user=<encoded JSON>
//
// This page:
//   1. Reads the tokens + user from query params
//   2. Stores them in the Zustand auth store (same as normal login)
//   3. Cleans the URL (removes sensitive params)
//   4. Redirects to the correct dashboard
//
// Security notes:
//   - Tokens in query params are readable by browser history and server logs.
//     We immediately clean the URL after reading them.
//   - In production, a more secure alternative is to have the backend set
//     httpOnly cookies directly and redirect to /dashboard.
//   - The accessToken is short-lived (15 min) so window of exposure is small.
export function OAuthCallbackPage() {
  const navigate    = useNavigate();
  const [params]    = useSearchParams();
  const { setAuth, isAuthenticated } = useAuthStore();
  const processed   = useRef(false); // prevent double-processing in StrictMode

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const accessToken  = params.get('accessToken');
    const refreshToken = params.get('refreshToken');
    const userRaw      = params.get('user');

    // ── Missing params → auth failed ────────────────────────────────────────
    if (!accessToken || !refreshToken || !userRaw) {
      toast.error('Sign-in failed. Please try again.');
      navigate('/login', { replace: true });
      return;
    }

    try {
      const user: User = JSON.parse(decodeURIComponent(userRaw));

      // Store in Zustand auth store — exactly the same as email/password login
      setAuth(user, accessToken, refreshToken);

      // ── Clean the URL immediately (remove tokens from browser history) ────
      window.history.replaceState({}, document.title, '/dashboard');

      toast.success(`Welcome, ${user.firstName}! 🎉`);

      // ── Redirect based on role ───────────────────────────────────────────
      const roleRoutes: Record<string, string> = {
        PLATFORM_ADMIN: '/platform',
        COMPANY_ADMIN:  '/company',
        RECRUITER:      '/dashboard',
        INTERVIEWER:    '/dashboard',
        CANDIDATE:      '/dashboard',
      };
      navigate(roleRoutes[user.role] ?? '/dashboard', { replace: true });

    } catch (err) {
      console.error('OAuth callback parse error', err);
      toast.error('Sign-in failed — invalid response. Please try again.');
      navigate('/login', { replace: true });
    }
  }, []); // run once on mount

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
      <div className="bg-white rounded-2xl shadow-lg p-10 text-center">
        {/* Animated spinner */}
        <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-700 font-medium">Completing sign-in…</p>
        <p className="text-gray-400 text-sm mt-1">Please wait a moment.</p>
      </div>
    </div>
  );
}
