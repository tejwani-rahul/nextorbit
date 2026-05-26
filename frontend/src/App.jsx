import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './features/auth/components/ProtectedRoute';
import AuthInitializer from './features/auth/components/AuthInitializer';
import { lazy, Suspense } from 'react';

// Public Pages
import LandingPage from './pages/LandingPage';
import SignInPage from './features/auth/pages/SignInPage';
import SignUpPage from './features/auth/pages/SignUpPage';
import ForgotPasswordPage from './features/auth/pages/ForgotPasswordPage';
import SSOCallbackPage from './features/auth/pages/SSOCallbackPage';

// Protected Pages
import Dashboard from './pages/DashboardPage';
import CareerCounseling from './features/career-counseling/components/CareerCounseling';
import CourseDetail from './features/skill-learning/components/CourseDetail';
import SkillProgress from './features/skill-learning/components/SkillProgress';

// Lazy Loaded Skeletons
import { SkillLearningSkeleton } from './features/skill-learning/components/SkillLearning';
import { CourseOverviewSkeleton } from './features/skill-learning/components/CourseOverview';
import { LevelLearningSkeleton } from './features/skill-learning/components/LevelLearning';
import { TopicQuizPageSkeleton } from './features/skill-learning/components/TopicQuizPage';

// Lazy Loaded Pages
const SkillLearning = lazy(() => import('./features/skill-learning/components/SkillLearning'));
const CourseOverview = lazy(() => import('./features/skill-learning/components/CourseOverview'));
const LevelLearning = lazy(() => import('./features/skill-learning/components/LevelLearning'));
const TopicQuizPage = lazy(() => import('./features/skill-learning/components/TopicQuizPage'));
import Settings from './features/settings/components/Settings';
import CertificatesPage from './features/certificates/components/CertificatesPage';
import PublicCertificateView from './features/certificates/components/PublicCertificateView';
import PublicRoadmapReportView from './features/career-roadmap/components/PublicRoadmapReportView';

import CareerRoadmapBuilder from './features/career-roadmap/components/CareerRoadmapBuilder';
import CareerRoadmapsList from './features/career-roadmap/components/CareerRoadmapsList';

import HomeFeed from './features/community-forum/pages/HomeFeed';
import PostDetailPage from './features/community-forum/pages/PostDetailPage';
import UserProfilePage from './features/community-forum/pages/UserProfilePage';
import SearchPage from './features/community-forum/pages/SearchPage';
import CommunityPage from './features/community-forum/pages/CommunityPage';
import NotificationCenter from './features/community-forum/pages/NotificationCenter';

// Error Pages
import NotFoundPage from './pages/NotFoundPage';

// Legal Pages
import LegalDocsPage from './pages/legal/LegalDocsPage';

/**
 * NextOrbit App Routing
 * 
 * Authentication Flow:
 * - Clerk handles all authentication (sign-in, sign-up, OAuth, verification)
 * - MongoDB stores user metadata synced via useAuth hook
 * - Redux manages global auth state
 * 
 * Route Protection:
 * - PublicOnlyRoute: Redirects authenticated users to dashboard
 * - ProtectedRoute: Redirects unauthenticated users to sign-in
 * 
 * Features:
 * - Automatic MongoDB sync on authentication
 * - Forgot password handled by Clerk
 * - Google OAuth supported
 * - Email verification built-in
 */

export default function App() {
  return (
    <>
      {/* Global auth initializer - handles MongoDB sync */}
      <AuthInitializer />

      <Routes>
        {/* 
        Public Routes 
        Redirects to dashboard if already signed in
      */}
        <Route
          path="/"
          element={
            <PublicOnlyRoute>
              <LandingPage />
            </PublicOnlyRoute>
          }
        />

        {/* 
        Authentication Routes 
        Custom UI with Clerk backend - Redirects to dashboard if already signed in
      */}
        <Route
          path="/sign-in"
          element={
            <PublicOnlyRoute>
              <SignInPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/sign-up"
          element={
            <PublicOnlyRoute>
              <SignUpPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={<ForgotPasswordPage />}
        />
        <Route
          path="/sso-callback"
          element={<SSOCallbackPage />}
        />

        {/* 
        Protected Routes 
        Requires authentication, redirects to sign-in if not authenticated
      */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/career-counseling"
          element={
            <ProtectedRoute>
              <CareerCounseling />
            </ProtectedRoute>
          }
        />
        <Route
          path="/career-counseling/:chatId"
          element={
            <ProtectedRoute>
              <CareerCounseling />
            </ProtectedRoute>
          }
        />
        <Route
          path="/career-roadmap/create"
          element={
            <ProtectedRoute>
              <CareerRoadmapBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="/career-roadmap/:enrollmentId/:domainId?"
          element={
            <ProtectedRoute>
              <CareerRoadmapBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="/career-roadmap"
          element={
            <ProtectedRoute>
              <CareerRoadmapsList />
            </ProtectedRoute>
          }
        />
        <Route
          path="/skills"
          element={
            <ProtectedRoute>
              <Suspense fallback={<SkillLearningSkeleton />}>
                <SkillLearning />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/skills/:id"
          element={
            <ProtectedRoute>
              <Suspense fallback={<CourseOverviewSkeleton />}>
                 <CourseOverview />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/skills/:id/learn"
          element={
            <ProtectedRoute>
              <Suspense fallback={<LevelLearningSkeleton />}>
                <LevelLearning />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/skills/:id/learn/quiz/:topicId"
          element={
            <ProtectedRoute>
              <Suspense fallback={<TopicQuizPageSkeleton />}>
                <TopicQuizPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/skills/:id/old"
          element={
            <ProtectedRoute>
              <CourseDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/progress"
          element={
            <ProtectedRoute>
              <SkillProgress />
            </ProtectedRoute>
          }
        />
        <Route
          path="/certificates"
          element={
            <ProtectedRoute>
              <CertificatesPage />
            </ProtectedRoute>
          }
        />
        {/* Public certificate verification - no auth required */}
        <Route
          path="/certificates/verify/:certificateId"
          element={<PublicCertificateView />}
        />
        <Route
          path="/roadmap-reports/verify/:enrollmentId"
          element={<PublicRoadmapReportView />}
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/:section"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum"
          element={
            <ProtectedRoute>
              <HomeFeed />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum/post/:id"
          element={
            <ProtectedRoute>
              <PostDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum/user/:userId"
          element={
            <ProtectedRoute>
              <UserProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum/search"
          element={
            <ProtectedRoute>
              <SearchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum/community/:slug"
          element={
            <ProtectedRoute>
              <CommunityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationCenter />
            </ProtectedRoute>
          }
        />

        {/* Legal and Docs Pages */}
        <Route path="/terms" element={<LegalDocsPage initialTab="terms" />} />
        <Route path="/privacy" element={<LegalDocsPage initialTab="privacy" />} />
        <Route path="/contact" element={<LegalDocsPage initialTab="contact" />} />
        <Route path="/docs" element={<LegalDocsPage initialTab="about" />} />
        <Route path="/docs/:section" element={<LegalDocsPage />} />

        {/* 
        Catch-all 404 Route 
        Must be last - catches any undefined routes
      */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
