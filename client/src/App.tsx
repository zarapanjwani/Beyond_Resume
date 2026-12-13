import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { FullPageSpinner, PublicOnly, RequireAuth } from '@/components/layout/RouteGuards';
import { useAuth } from '@/context/AuthContext';

const lazyPage = <T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T = 'default') =>
  lazy(async () => ({ default: (await load())[name] as React.ComponentType }));

const Login = lazyPage(() => import('@/pages/auth/Login'));
const Register = lazyPage(() => import('@/pages/auth/Register'));
const ForgotPassword = lazyPage(() => import('@/pages/auth/ForgotPassword'));
const RecoveryCodes = lazyPage(() => import('@/pages/auth/RecoveryCodes'));
const Terms = lazyPage(() => import('@/pages/legal/LegalPage'), 'Terms');
const Privacy = lazyPage(() => import('@/pages/legal/LegalPage'), 'Privacy');
const SessionExpired = lazyPage(() => import('@/pages/misc/SessionExpired'));
const NotFound = lazyPage(() => import('@/pages/misc/NotFound'));

const Dashboard = lazyPage(() => import('@/pages/Dashboard'));
const Profile = lazyPage(() => import('@/pages/Profile'));
const Credits = lazyPage(() => import('@/pages/Credits'));
const Settings = lazyPage(() => import('@/pages/Settings'));
const Resume = lazyPage(() => import('@/pages/resume/Resume'));
const ResumeReview = lazyPage(() => import('@/pages/resume/ResumeReview'));
const BuilderHome = lazyPage(() => import('@/pages/builder/BuilderHome'));
const BuilderWizard = lazyPage(() => import('@/pages/builder/BuilderWizard'));
const JdMatch = lazyPage(() => import('@/pages/jd/JdMatch'));
const JdResult = lazyPage(() => import('@/pages/jd/JdResult'));
const Career = lazyPage(() => import('@/pages/career/Career'));
const RoadmapView = lazyPage(() => import('@/pages/career/RoadmapView'));
const Certifications = lazyPage(() => import('@/pages/certifications/Certifications'));
const Interview = lazyPage(() => import('@/pages/interview/Interview'));
const Live = lazyPage(() => import('@/pages/interview/Live'));
const Report = lazyPage(() => import('@/pages/interview/Report'));
const Compare = lazyPage(() => import('@/pages/interview/Compare'));
const Chat = lazyPage(() => import('@/pages/chat/Chat'));
const FindJobs = lazyPage(() => import('@/pages/jobs/FindJobs'));
const SavedJobs = lazyPage(() => import('@/pages/jobs/SavedJobs'));
const JobDetail = lazyPage(() => import('@/pages/jobs/JobDetail'));
const Faq = lazyPage(() => import('@/pages/Faq'));
const Landing = lazyPage(() => import('@/pages/Landing'));
const Admin = lazyPage(() => import('@/pages/admin/Admin'));

/** `/` is the landing page for visitors and a redirect for signed-in users. */
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  return user ? <Navigate to="/dashboard" replace /> : <Landing />;
}

export default function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>

        {/* Own sign-in, not a normal user account */}
        <Route path="/admin" element={<Admin />} />

        {/* Open to everyone */}
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/session-expired" element={<SessionExpired />} />

        <Route element={<RequireAuth />}>
          <Route path="/recovery-codes" element={<RecoveryCodes />} />
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/resume" element={<Resume />} />
            <Route path="/resume/builder" element={<BuilderHome />} />
            <Route path="/resume/builder/:id" element={<BuilderWizard />} />
            <Route path="/resume/:id" element={<ResumeReview />} />
            <Route path="/jd-match" element={<JdMatch />} />
            <Route path="/jd-match/:id" element={<JdResult />} />
            <Route path="/career" element={<Career />} />
            <Route path="/career/roadmaps/:id" element={<RoadmapView />} />
            <Route path="/certifications" element={<Certifications />} />
            <Route path="/interview" element={<Interview />} />
            <Route path="/interview/live/:id" element={<Live />} />
            <Route path="/interview/report/:id" element={<Report />} />
            <Route path="/interview/compare" element={<Compare />} />
            <Route path="/chatbot" element={<Chat />} />
            <Route path="/chatbot/:id" element={<Chat />} />
            <Route path="/jobs" element={<FindJobs />} />
            <Route path="/jobs/saved" element={<SavedJobs />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/applications" element={<Navigate to="/jobs/saved" replace />} />
            <Route path="/feedback" element={<Navigate to="/faq" replace />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* The public front page. Signed-in users go straight to their dashboard. */}
        <Route path="/" element={<Home />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
