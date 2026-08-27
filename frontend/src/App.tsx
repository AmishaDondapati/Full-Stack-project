import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Layout
import { AppLayout } from './components/layout/AppLayout';

// Auth pages
import { LoginPage }           from './pages/auth/LoginPage';
import { RegisterPage }        from './pages/auth/RegisterPage';
import { CompanyRegisterPage } from './pages/auth/CompanyRegisterPage';
import { OAuthCallbackPage }   from './pages/auth/OAuthCallbackPage';

// Shared / public
import { DashboardPage }       from './pages/public/DashboardPage';

// Recruiter + Company Admin shared pages
import { JobsPage }            from './pages/recruiter/JobsPage';
import { ApplicationsPage }    from './pages/recruiter/ApplicationsPage';
import { CandidatesPage }      from './pages/recruiter/CandidatesPage';
import { InterviewsPage }      from './pages/recruiter/InterviewsPage';
import { ScheduleInterviewPage } from './pages/recruiter/ScheduleInterviewPage';
import { NotificationsPage }   from './pages/recruiter/NotificationsPage';
import { AIAssistantPage }     from './pages/recruiter/AIAssistantPage';
import { SettingsPage }        from './pages/recruiter/SettingsPage';

// Candidate pages
import { CandidateProfilePage } from './pages/candidate/ProfilePage';
import { ResumePage }           from './pages/candidate/ResumePage';
import { JobSearchPage }        from './pages/candidate/JobSearchPage';

// Interviewer pages
import { InterviewerDashboard }  from './pages/interviewer/InterviewerDashboard';
import { InterviewDetailPage }   from './pages/interviewer/InterviewDetailPage';

// Company Admin pages
import { CompanyPage }           from './pages/admin/company/CompanyPage';
import { CompanyProfilePage }    from './pages/admin/company/CompanyProfilePage';
import { CompanyUsersPage }      from './pages/admin/company/CompanyUsersPage';

// Platform Admin pages
import { PlatformPage }          from './pages/admin/platform/PlatformPage';

import { useAuthStore } from './store/authStore';
import type { Role }    from './types';

// ─── Role-aware redirect ───────────────────────────────────────────────────────
function RoleRedirect() {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  const routes: Record<Role, string> = {
    PLATFORM_ADMIN: '/platform',
    COMPANY_ADMIN:  '/company',
    RECRUITER:      '/dashboard',
    INTERVIEWER:    '/dashboard',
    CANDIDATE:      '/dashboard',
  };
  return <Navigate to={routes[user.role as Role] ?? '/dashboard'} replace />;
}

// ─── Query client ──────────────────────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public / Auth */}
          <Route path="/login"            element={<LoginPage />} />
          <Route path="/register"         element={<RegisterPage />} />
          <Route path="/company/register" element={<CompanyRegisterPage />} />
          {/* Google OAuth callback — backend redirects here after Google auth */}
          <Route path="/auth/callback"    element={<OAuthCallbackPage />} />

          {/* Protected — AppLayout wraps everything, redirects if not authenticated */}
          <Route element={<AppLayout />}>

            {/* Dashboard — each role sees role-aware content */}
            <Route path="/dashboard"      element={<DashboardPage />} />

            {/* Recruiter + Company Admin */}
            <Route path="/jobs"           element={<JobsPage />} />
            <Route path="/applications"   element={<ApplicationsPage />} />
            <Route path="/candidates"     element={<CandidatesPage />} />
            <Route path="/ai-assistant"   element={<AIAssistantPage />} />

            {/* Interviews — shared across roles (filtered by role in API) */}
            <Route path="/interviews"                 element={<InterviewsPage />} />
            <Route path="/interviews/:id"             element={<InterviewDetailPage />} />
            <Route path="/interviews/schedule"        element={<ScheduleInterviewPage />} />

            {/* Notifications — shared */}
            <Route path="/notifications"  element={<NotificationsPage />} />

            {/* Candidate-specific */}
            <Route path="/jobs/search"    element={<JobSearchPage />} />
            <Route path="/profile"        element={<CandidateProfilePage />} />
            <Route path="/resume"         element={<ResumePage />} />

            {/* Interviewer */}
            {/* InterviewerDashboard shows same as DashboardPage when role=INTERVIEWER */}

            {/* Company Admin */}
            <Route path="/company"              element={<CompanyPage />} />
            <Route path="/company/profile"      element={<CompanyProfilePage />} />
            <Route path="/company/users"        element={<CompanyUsersPage />} />

            {/* Platform Admin */}
            <Route path="/platform"       element={<PlatformPage />} />

            {/* Settings — shared */}
            <Route path="/settings"       element={<SettingsPage />} />

          </Route>

          {/* Root: redirect based on role */}
          <Route path="/"  element={<RoleRedirect />} />
          <Route path="*"  element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>

      <Toaster
        position="top-right"
        toastOptions={{ duration: 4000, style: { fontSize: '0.875rem' } }}
      />
    </QueryClientProvider>
  );
}
