import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';

import useAuth from '../../hooks/useAuth';
import { 
  selectEnrollments, 
  selectInProgressSubCourses,
  selectLearningStatistics,
  fetchEnrollments 
} from '../../store/slices/learningSlice';
import ProgressCard from './ProgressCard';
import BadgeGallery from './BadgeGallery';
import TasksList from './TasksList';
import RoadmapPreview from './RoadmapPreview';
import CommunityPreview from './CommunityPreview';
import DashboardNavbar from './DashboardNavbar';
import SkillLearningPreview from './SkillLearningPreview';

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
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">
            {loading ? 'Authenticating...' : 'Loading your dashboard...'}
          </p>
        </div>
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
        <div className="bg-gradient-to-r from-white to-slate-50 rounded-3xl border border-slate-100 shadow-sm p-6 lg:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-gray-500">Today</p>
            <h1 className="text-3xl font-semibold text-gray-900 mt-3">
              Welcome back, {user?.fullName || user?.name || 'User'}
            </h1>
            <p className="text-gray-600 mt-2">
              {statistics?.totalEnrolled > 0 
                ? `You're enrolled in ${statistics.totalEnrolled} ${statistics.totalEnrolled === 1 ? 'course' : 'courses'}. Your overall progress is ${statistics.overallProgress}%.`
                : "You haven't enrolled in any courses yet. Browse skills to get started!"
              }
            </p>
          </div>
          <div className="flex items-center gap-4">
            {statistics?.totalEnrolled > 0 && (
              <div className="text-right">
                <p className="text-sm text-gray-600">Progress Summary</p>
                <p className="text-lg font-medium text-gray-800">
                  {statistics.completedCourses} completed · {statistics.inProgressCourses} in progress
                </p>
              </div>
            )}
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-xl font-semibold text-white shadow-lg">
              {user?.fullName?.[0] || user?.name?.[0] || 'N'}
            </div>
          </div>
        </div>

        <div className="mt-8 grid lg:grid-cols-[3fr_2fr] gap-8">
          <div className="space-y-6">
            <ProgressCard statistics={statistics} />
            
            <SkillLearningPreview 
              inProgressCourses={inProgressCourses} 
              statistics={statistics} 
            />
          </div>
          <div className="space-y-6">
            <BadgeGallery />
            <TasksList />
          </div>
        </div>

        <div className="mt-8 grid lg:grid-cols-2 gap-6">
          <RoadmapPreview />
          <CommunityPreview />
        </div>
      </main>
    </div>
  );
};

export default Dashboard;

