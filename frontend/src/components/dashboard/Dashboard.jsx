import { useEffect, useRef, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';

import useAuth from '../../hooks/useAuth';
import {
  selectEnrollments,
  selectInProgressSubCourses,
  selectLearningStatistics,
  fetchEnrollments,
  selectLearningLoading
} from '../../store/slices/learningSlice';
import DashboardNavbar from './DashboardNavbar';

const ProgressCard = lazy(() => import('./ProgressCard'));
const RecentCertificates = lazy(() => import('./RecentCertificates'));
const CommunityPreview = lazy(() => import('./CommunityPreview'));
const SkillLearningPreview = lazy(() => import('./SkillLearningPreview'));

// Smooth, simple generic skeleton for the dashboard elements
const DashboardSkeleton = ({ height = 'h-64' }) => (
  <div className={`w-full ${height} bg-white rounded-3xl border border-slate-100 shadow-sm p-6 relative overflow-hidden`}>
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent" />
    <div className="w-1/3 h-6 bg-slate-100 rounded-md mb-4" />
    <div className="w-full h-full bg-slate-50 rounded-xl" />
  </div>
);

const Dashboard = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  
  // Use centralized auth hook - gets complete user data from MongoDB
  const { 
    isAuthenticated, 
    user, 
    loading, 
    dataLoaded,
    clerkUser,
  } = useAuth();

  // Get enrollments and statistics from learningSlice
  const enrollments = useSelector(selectEnrollments);
  const inProgressCourses = useSelector(selectInProgressSubCourses); // Only in-progress courses
  const statistics = useSelector(selectLearningStatistics);
  const isLearningLoading = useSelector(selectLearningLoading);

  // Prevent repeated fetches - only fetch once when dashboard mounts
  const hasFetchedRef = useRef(false);

  // Auto-refresh enrollments when returning to dashboard (ONLY ONCE)
  useEffect(() => {
    if (dataLoaded && clerkUser?.id && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      console.log('[DASHBOARD] Auto-refreshing enrollments');
      dispatch(fetchEnrollments(clerkUser.id));
    }
  }, [dataLoaded, clerkUser?.id, dispatch]);

  if (loading || !dataLoaded) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar />
        <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 lg:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative overflow-hidden min-h-[160px]">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0" />
            <div className="relative z-10 w-full lg:max-w-[50%] space-y-4">
              <div className="w-32 h-6 bg-slate-100 rounded-full" />
              <div className="w-3/4 h-10 bg-slate-100 rounded-lg" />
              <div className="w-full h-12 bg-slate-50 rounded-md" />
            </div>
            <div className="relative z-10 w-full lg:w-48 h-12 bg-slate-100 rounded-md mt-4 lg:mt-0" />
          </div>

          <div className="mt-8 grid lg:grid-cols-[3fr_2fr] gap-8">
            <div className="space-y-6">
              <DashboardSkeleton height="h-64" />
              <DashboardSkeleton height="h-80" />
            </div>
            <div className="space-y-6">
              <DashboardSkeleton height="h-56" />
              <DashboardSkeleton height="h-96" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
        <p className="text-red-600">Authentication required</p>
        <button
          onClick={() => navigate('/sign-in', { replace: true })}
          className="px-6 py-3 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition font-medium"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-4 py-4">
        <div className="flex items-center justify-center">
          <h1 className="text-xl font-semibold text-gray-900">NextOrbit</h1>
        </div>
      </div>

      <DashboardNavbar />
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
<div className="bg-gradient-to-r from-white to-slate-50 rounded-3xl border border-slate-100 shadow-sm p-6 lg:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative overflow-hidden">
         
          {/* Subtle background decoration */}
          <div className="absolute top-0 right-0 -mt-20 -mr-20 w-80 h-80 bg-gradient-to-bl from-emerald-50 via-blue-50/50 to-transparent rounded-full blur-3xl opacity-60 pointer-events-none"></div>

          <div className="relative z-10 w-full lg:max-w-[50%]">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50 border border-emerald-100 rounded-full text-emerald-600 text-[11px] font-bold uppercase tracking-wider mb-5 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </div>
            
            <h1 className="text-3xl sm:text-4xl font-semibold text-gray-900 tracking-tight">
              Welcome back, {user?.fullName || user?.name || 'User'}
            </h1>
            
            <p className="text-slate-500 mt-4 text-[16px] leading-relaxed">
              {statistics?.totalEnrolled > 0 
                ? `You're currently making progress in ${statistics.totalEnrolled - statistics.completedCourses} active ${statistics.totalEnrolled === 1 ? 'path' : 'paths'}. Keep up the great work and reaching for your goals!`
                : "You haven't enrolled in any courses yet. Browse the skills catalog to start your learning journey today!"
              }
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-start lg:justify-end w-full lg:w-auto mt-2 lg:mt-0">
            {statistics?.totalEnrolled > 0 && (
              <div className="text-left lg:text-right">
                <p className="text-sm text-gray-600">Progress Summary</p>
                <p className="text-[18px] font-medium text-gray-800 mt-1">
                  {statistics.completedCourses} completed · {statistics.inProgressCourses} in progress
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 grid lg:grid-cols-[3fr_2fr] gap-8">
          <div className="space-y-6">
            <Suspense fallback={<DashboardSkeleton height="h-64" />}>
              <ProgressCard statistics={statistics} />
            </Suspense>

            <Suspense fallback={<DashboardSkeleton height="h-80" />}>
              <SkillLearningPreview
                inProgressCourses={inProgressCourses}
                statistics={statistics}
                isLearningLoading={isLearningLoading}
              />
            </Suspense>
          </div>
          <div className="space-y-6">
            <Suspense fallback={<DashboardSkeleton height="h-56" />}>
              <RecentCertificates />
            </Suspense>
            <Suspense fallback={<DashboardSkeleton height="h-96" />}>
              <CommunityPreview />
            </Suspense>
            {/* <BadgeGallery /> preserved but not displayed right now as requested */}
            {/* <TasksList /> */}
          </div>
        </div>

        <div className="mt-8 gap-6">
          {/* <RoadmapPreview /> */}
        </div>

        {/* Dashboard Footer */}
        <footer className="mt-12 pt-6 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center flex-wrap gap-4 md:gap-6">
            <a href="#" className="hover:text-emerald-600 transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-emerald-600 transition-colors">Terms of Use</a>
            <a href="#" className="hover:text-emerald-600 transition-colors">Contact</a>
            <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="hover:text-emerald-600 transition-colors flex items-center gap-1">
              GitHub
            </a>
          </div>
          <div className="text-center md:text-right">
            &copy; {new Date().getFullYear()} NextOrbit.com. All Rights Reserved.   
          </div>
        </footer>
      </main>
    </div>
  );
};

export default Dashboard;

