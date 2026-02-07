import { useEffect, useState, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { BookOpen, TrendingUp, Award, Clock, ArrowRight, CheckCircle, ChevronDown, ChevronUp, PlayCircle, XCircle, Star } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import useAuth from '../../hooks/useAuth';
import DownloadCertificate from '../certificates/DownloadCertificate';
import {
  fetchEnrollments,
  selectEnrollments,
  selectSubCourses,
  selectSpecializations,
  selectLearningStatistics,
  selectLearningLoading,
  selectLearningError,
} from '../../store/slices/learningSlice';

const SkillProgress = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  
  const { clerkUser, dataLoaded } = useAuth();
  const allCourses = useSelector(selectEnrollments) || []; // All courses (sub-courses + specializations)
  const subCourses = useSelector(selectSubCourses) || []; // Sub-courses only
  const specializations = useSelector(selectSpecializations) || []; // Specializations only
  const statistics = useSelector(selectLearningStatistics);
  const loading = useSelector(selectLearningLoading);
  const error = useSelector(selectLearningError);

  // UI State - ALL hooks must be declared at the top level
  const [activeTab, setActiveTab] = useState('inProgress');
  const [expandedSpecializations, setExpandedSpecializations] = useState({});
  const [expandedTopics, setExpandedTopics] = useState({}); // Track expanded topics per sub-course
  
  // Prevent repeated fetches - only fetch once
  const fetchedOnce = useRef(false);

  useEffect(() => {
    if (dataLoaded && clerkUser?.id && !fetchedOnce.current) {
      fetchedOnce.current = true;
      console.log('[SkillProgress] Fetching enrollments for user:', clerkUser.id);
      dispatch(fetchEnrollments(clerkUser.id));
    }
  }, [dataLoaded, clerkUser?.id, dispatch]);

  // Debug log when courses change
  useEffect(() => {
    console.log('[SkillProgress] Sub-courses:', subCourses.length);
    console.log('[SkillProgress] Specializations:', specializations.length);
    console.log('[SkillProgress] Statistics:', statistics);
  }, [subCourses, specializations, statistics]);

  const handleContinueCourse = (skillId, level) => {
    navigate(`/skills/${skillId}?level=${level}`);
  };

  const handleNavigateToCourse = (enrollment) => {
    // Navigate to the skill learning page with the sub-course level
    if (enrollment.skillId && enrollment.level) {
      navigate(`/skills/${enrollment.skillId}?level=${enrollment.level}`);
    }
  };

  const toggleSpecialization = (specializationId) => {
    setExpandedSpecializations(prev => ({
      ...prev,
      [specializationId]: !prev[specializationId]
    }));
  };

  const toggleTopicsExpanded = (courseId) => {
    setExpandedTopics(prev => ({
      ...prev,
      [courseId]: !prev[courseId]
    }));
  };

  const handleAttemptQuiz = (skillId, level, topicTitle) => {
    alert(`Quiz feature coming soon for: ${topicTitle}`);
  };

  const getLevelBadgeColor = (level) => {
    switch (level) {
      case 'beginner':
        return 'bg-green-100 text-green-700';
      case 'intermediate':
        return 'bg-blue-100 text-blue-700';
      case 'advanced':
        return 'bg-purple-100 text-purple-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusBadgeColor = (status) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-700';
      case 'active':
        return 'bg-indigo-100 text-indigo-700';
      case 'paused':
        return 'bg-amber-100 text-amber-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Filter sub-courses based on tab - use useMemo for performance
  // MUST be before any early returns to follow Rules of Hooks
  const filteredCourses = useMemo(() => {
    let filtered;
    
    if (activeTab === 'inProgress') {
      // Show only in-progress sub-courses
      filtered = subCourses.filter(course => 
        course.status === 'in-progress' && !course.completed
      );
    } else {
      // For completed tab: If a specialization exists for a skill, ONLY show the specialization
      // Otherwise show individual completed sub-courses
      const skillsWithSpecializations = new Set(
        specializations.map(spec => spec.skillId || spec.skill?._id)
      );
      
      // Only show completed sub-courses that DON'T have a specialization
      const completedSubCourses = subCourses.filter(course => {
        if (!course.completed) return false;
        const skillId = course.skillId || course.skill?._id;
        return !skillsWithSpecializations.has(skillId);
      });
      
      // Combine: specializations + completed sub-courses without specializations
      filtered = [...specializations, ...completedSubCourses];
    }
    
    console.log(`[SkillProgress] Filtered ${activeTab}:`, filtered.length, 'courses');
    return filtered;
  }, [subCourses, specializations, activeTab]);

  // Use statistics from learningSlice
  const totalCourses = statistics?.subCourses?.total || 0;
  const activeCourses = statistics?.inProgressCourses || 0;
  const completedCourses = statistics?.completedCourses || 0;
  const specializationsCount = statistics?.specializations || 0;
  const avgProgress = statistics?.overallProgress || 0;

  // Early return for loading state - MUST be after all hooks
  if (loading && allCourses.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar />
        <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="inline-block w-12 h-12 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mb-4"></div>
              <p className="text-gray-500">Loading your progress...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Learning Progress" />
      
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Skill Learning Progress
          </h1>
          <p className="text-gray-500">
            Track your journey across all enrolled courses
          </p>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-8">
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-6 hover:shadow-2xl transition">
            <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mb-3 shadow-sm">
              <BookOpen className="w-6 h-6 text-gray-700" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{totalCourses}</p>
            <p className="text-sm text-gray-500">Total Sub-Courses</p>
          </div>
          
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-6 hover:shadow-2xl transition">
            <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mb-3 shadow-sm">
              <TrendingUp className="w-6 h-6 text-gray-700" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{activeCourses}</p>
            <p className="text-sm text-gray-500">In Progress</p>
          </div>
          
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-6 hover:shadow-2xl transition">
            <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mb-3 shadow-sm">
              <Award className="w-6 h-6 text-gray-700" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{completedCourses}</p>
            <p className="text-sm text-gray-500">Completed</p>
          </div>
          
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-6 hover:shadow-2xl transition">
            <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center mb-3 shadow-sm">
              <Star className="w-6 h-6 text-white" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{specializationsCount}</p>
            <p className="text-sm text-gray-500">Specializations</p>
          </div>
          
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-6 hover:shadow-2xl transition">
            <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mb-3 shadow-sm">
              <Clock className="w-6 h-6 text-gray-700" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{avgProgress}%</p>
            <p className="text-sm text-gray-500">Avg Progress</p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-4 mb-6">
          <div className="flex items-center gap-2 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-full p-1 shadow-xl">
            <button
              onClick={() => setActiveTab('inProgress')}
              className={`px-6 py-2 rounded-full text-sm font-medium transition ${
                activeTab === 'inProgress'
                  ? 'bg-[#111827] text-white shadow-md'
                  : 'text-gray-600 hover:bg-slate-50'
              }`}
            >
              In Progress ({activeCourses})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`px-6 py-2 rounded-full text-sm font-medium transition ${
                activeTab === 'completed'
                  ? 'bg-[#111827] text-white shadow-md'
                  : 'text-gray-600 hover:bg-slate-50'
              }`}
            >
              Completed ({completedCourses})
            </button>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-white/80 backdrop-blur-xl border border-red-200 rounded-[32px] p-6 mb-6 shadow-xl">
            <p className="text-red-600">{error}</p>
          </div>
        )}

        {/* Course List */}
        {allCourses.length === 0 ? (
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-12 text-center">
            <div className="w-20 h-20 rounded-[24px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mx-auto mb-4 shadow-sm">
              <BookOpen className="w-10 h-10 text-gray-700" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">No courses yet</h3>
            <p className="text-gray-500 mb-6">
              Start your learning journey by enrolling in a course
            </p>
            <button
              onClick={() => navigate('/skills')}
              className="px-6 py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition font-medium shadow-lg"
            >
              Browse Courses
            </button>
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-12 text-center">
            <div className="w-20 h-20 rounded-[24px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center mx-auto mb-4 shadow-sm">
              {activeTab === 'completed' ? (
                <Award className="w-10 h-10 text-gray-700" />
              ) : (
                <TrendingUp className="w-10 h-10 text-gray-700" />
              )}
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">
              {activeTab === 'completed' ? 'No completed courses yet' : 'No courses in progress'}
            </h3>
            <p className="text-gray-500 mb-6">
              {activeTab === 'completed' 
                ? 'Complete courses to see them here'
                : 'Enroll in a course to start learning'}
            </p>
            {activeTab === 'inProgress' && (
              <button
                onClick={() => navigate('/skills')}
                className="px-6 py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition font-medium shadow-lg"
              >
                Browse Courses
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {filteredCourses.map((enrollment) => {
              // Handle specialization display
              if (enrollment.isSpecialization) {
                const isExpanded = expandedSpecializations[enrollment._id];
                
                return (
                  <div
                    key={enrollment._id}
                    className="bg-gradient-to-br from-blue-50 to-purple-50 backdrop-blur-xl border-2 border-purple-300 rounded-[32px] shadow-xl hover:shadow-2xl transition overflow-hidden"
                  >
                    {/* Specialization Header */}
                    <div className="p-8">
                      <div className="flex items-start justify-between mb-6">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg">
                              <Star className="w-6 h-6 text-white" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-900">
                              {enrollment.courseName}
                            </h3>
                          </div>
                          <p className="text-gray-600 ml-15">
                            Completed all {enrollment.subCourses?.length || 3} levels in {enrollment.skillName}
                          </p>
                        </div>
                        
                        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 text-white shadow-lg">
                          <Award className="w-5 h-5" />
                          <span className="font-semibold">Specialization</span>
                        </div>
                      </div>

                      {/* Expand Button */}
                      <button
                        onClick={() => toggleSpecialization(enrollment._id)}
                        className="w-full flex items-center justify-between p-4 rounded-[16px] bg-white/60 hover:bg-white/80 border border-purple-200 transition"
                      >
                        <span className="text-sm font-medium text-gray-700">
                          View Component Sub-Courses
                        </span>
                        <ChevronDown className={`w-5 h-5 text-gray-600 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>

                      {/* Download Certificate Button for Specialization */}
                      <div className="mt-4">
                        <DownloadCertificate 
                          skillId={enrollment.skillId || enrollment.skill?._id}
                          skillName={enrollment.skillName}
                          progress={100}
                        />
                      </div>

                      {/* Expanded Sub-Courses */}
                      {isExpanded && (
                        <div className="mt-4 space-y-3">
                          {enrollment.subCourses?.map((levelName) => (
                            <div
                              key={levelName}
                              className="flex items-center gap-3 p-4 rounded-[16px] bg-white/80 border border-gray-200"
                            >
                              <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                                <Award className="w-5 h-5 text-green-600" />
                              </div>
                              <div className="flex-1">
                                <p className="font-semibold text-gray-900">
                                  {enrollment.skillName} - {levelName.charAt(0).toUpperCase() + levelName.slice(1)}
                                </p>
                                <p className="text-xs text-gray-500">Completed</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              
              // Handle regular sub-course display
              return (
                <div
                  key={enrollment._id}
                  className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl hover:shadow-2xl transition overflow-hidden"
                >
                  {/* Course Header */}
                  <div className="p-8">
                    <div className="flex items-start justify-between mb-6">
                      <div className="flex-1">
                        <h3 className="text-2xl font-bold text-gray-900 mb-2">
                          {enrollment.courseName}
                        </h3>
                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 border border-gray-200">
                            <BookOpen className="w-4 h-4" />
                            {enrollment.level ? enrollment.level.charAt(0).toUpperCase() + enrollment.level.slice(1) : 'N/A'}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4" />
                            {enrollment.completedTopics || 0}/{enrollment.totalTopics || 0} Topics
                          </span>
                        </div>
                      </div>
                      
                      {enrollment.completed ? (
                        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-green-50 border border-green-200">
                          <Award className="w-5 h-5 text-green-600" />
                          <span className="text-green-700 font-semibold">Completed</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleNavigateToCourse(enrollment)}
                          className="px-6 py-3 rounded-[16px] bg-gradient-to-br from-blue-600 to-purple-600 text-white font-semibold hover:from-blue-700 hover:to-purple-700 transition shadow-lg hover:shadow-xl"
                        >
                          Continue Learning
                        </button>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-gray-700">Progress</span>
                        <span className="text-sm font-bold text-gray-900">{enrollment.progressPercentage || 0}%</span>
                      </div>
                      <div className="h-3 bg-gray-100 rounded-full overflow-hidden border border-gray-200">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-purple-600 transition-all duration-500 shadow-inner"
                          style={{ width: `${enrollment.progressPercentage || 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </main>
    </div>
  );
};

export default SkillProgress;
