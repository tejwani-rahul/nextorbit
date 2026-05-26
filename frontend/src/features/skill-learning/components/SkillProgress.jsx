import { useEffect, useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { BookOpen, TrendingUp, Award, Clock, ArrowRight, CheckCircle, ChevronDown, ChevronUp, PlayCircle, XCircle, Star } from 'lucide-react';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import useAuth from '../../../hooks/useAuth';
import DownloadCertificate from '../../certificates/components/DownloadCertificate';
import {
  selectEnrollments,
  selectSubCourses,
  selectSpecializations,
  selectLearningStatistics,
  selectLearningLoading,
  selectLearningError,
} from '../store/learningSlice';

// Smooth skeleton for skill progress courses
const CourseSkeleton = () => (
  <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 md:p-8 min-h-[160px] flex flex-col relative overflow-hidden mb-4 shadow-sm">
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0" />
    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
      <div className="flex-1">
        <div className="h-6 bg-slate-100 rounded-md w-3/4 mb-3" />
        <div className="flex gap-2">
          <div className="h-5 bg-slate-100 rounded-md w-20" />
          <div className="h-5 bg-slate-100 rounded-md w-24" />
        </div>
      </div>
      <div className="h-10 bg-slate-100 rounded-xl w-32" />
    </div>
    <div className="mt-4 bg-slate-50 border border-slate-100 p-4 rounded-xl relative z-10">
      <div className="flex justify-between mb-2">
        <div className="h-3 bg-slate-200 rounded w-24" />
        <div className="h-3 bg-slate-200 rounded w-8" />
      </div>
      <div className="h-2 w-full bg-slate-200 rounded-full" />
    </div>
  </div>
);

const SkillProgress = () => {
  const navigate = useNavigate();

  useAuth();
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

  // Level badge color styles matching LEVEL_CONFIG in CourseOverview
  const getLevelBadgeColor = (level) => {
    switch (level?.toLowerCase()) {
      case 'beginner':
        return 'bg-[#EAF4EE] text-[#1A6B4A] border-[#B8DEC9]';
      case 'intermediate':
        return 'bg-[#EBF0FA] text-[#1E4DA1] border-[#BACBF0]';
      case 'advanced':
        return 'bg-[#F8EBF0] text-[#7A1F3E] border-[#EDB9CB]';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  // Progress bar color styles matching LEVEL_CONFIG in CourseOverview
  const getProgressBarStyle = (level, completed) => {
    switch (level?.toLowerCase()) {
      case 'beginner':
        return { background: '#1A6B4A' };
      case 'intermediate':
        return { background: '#1E4DA1' };
      case 'advanced':
        return { background: '#7A1F3E' };
      default:
        return { background: '#6366F1' };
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Progress" />

      <main className="flex-1 px-3 sm:px-4 lg:px-6 py-6 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-6 sm:mb-8 text-left sm:text-left">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 mb-2">
              Skill Learning Progress
            </h1>
            <p className="text-gray-600 mt-2">
              Track your journey across all enrolled courses and specializations.
            </p>
          </div>

          {/* Statistics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-8">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-slate-50 flex items-center justify-center mb-3 sm:mb-4">
                <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-500" />
              </div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight mb-1">{totalCourses}</p>
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Sub-Courses</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-50 flex items-center justify-center mb-3 sm:mb-4">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
              </div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight mb-1">{activeCourses}</p>
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">In Progress</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 flex items-center justify-center mb-3 sm:mb-4">
                <Award className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
              </div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight mb-1">{completedCourses}</p>
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Completed</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 flex items-center justify-center mb-3 sm:mb-4">
                <Star className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600" />
              </div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight mb-1">{specializationsCount}</p>
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Specializations</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all col-span-2 sm:col-span-1">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-50 flex items-center justify-center mb-3 sm:mb-4">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
              </div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight mb-1">{avgProgress}%</p>
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Avg Progress</p>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="mb-6 sm:mb-8 flex justify-center sm:justify-start">
            <div className="relative inline-flex p-1 bg-slate-100/80 rounded-xl shadow-inner border border-slate-200 w-full sm:w-auto min-w-[260px] sm:min-w-[280px]">
              {/* Sliding Background */}
              <div
                className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-lg shadow-sm border border-slate-200/50 transition-transform duration-300 ease-out"
                style={{
                  transform: activeTab === 'inProgress' ? 'translateX(0)' : 'translateX(100%)'
                }}
              />
              <button
                onClick={() => setActiveTab('inProgress')}
                className={`relative z-10 flex-1 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-colors duration-300 focus:outline-none ${activeTab === 'inProgress' ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-700'}`}
              >
                In Progress ({activeCourses})
              </button>
              <button
                onClick={() => setActiveTab('completed')}
                className={`relative z-10 flex-1 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-colors duration-300 focus:outline-none ${activeTab === 'completed' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Completed ({completedCourses})
              </button>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
              <p className="text-sm font-medium text-red-700">{error}</p>
            </div>
          )}

          {/* Course List */}
          {loading && allCourses.length === 0 ? (
            <div className="space-y-4">
              <CourseSkeleton />
              <CourseSkeleton />
              <CourseSkeleton />
            </div>
          ) : allCourses.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto mt-8 sm:mt-12">
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-4 sm:mb-5 shadow-sm">
                <BookOpen className="w-6 h-6 sm:w-8 sm:h-8 text-slate-400" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">No courses yet</h3>
              <p className="text-sm text-slate-500 font-medium mb-5 sm:mb-6 px-4">
                Start your learning journey by enrolling in a course and mastering a new skill.
              </p>
              <button
                onClick={() => navigate('/skills')}
                className="px-5 sm:px-6 py-2 sm:py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-sm text-sm w-full sm:w-auto"
              >
                Browse Courses
              </button>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto mt-8 sm:mt-12">
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-4 sm:mb-5 shadow-sm">
                {activeTab === 'completed' ? (
                  <Award className="w-6 h-6 sm:w-8 sm:h-8 text-slate-400" />
                ) : (
                  <TrendingUp className="w-6 h-6 sm:w-8 sm:h-8 text-slate-400" />
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">
                {activeTab === 'completed' ? 'No completed courses yet' : 'No courses in progress'}
              </h3>
              <p className="text-sm text-slate-500 font-medium mb-5 sm:mb-6 px-4">
                {activeTab === 'completed'
                  ? 'Keep learning! Your completed skills and specializations will appear here.'
                  : 'Enroll in a new course to start climbing the tech ladder.'}
              </p>
              {activeTab === 'inProgress' && (
                <button
                  onClick={() => navigate('/skills')}
                  className="px-5 sm:px-6 py-2 sm:py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-sm text-sm w-full sm:w-auto"
                >
                  Browse Courses
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCourses.map((enrollment) => {
                // ─── SPECIALIZATION DISPLAY ───
                if (enrollment.isSpecialization) {
                  const isExpanded = expandedSpecializations[enrollment._id];

                  return (
                    <div
                      key={enrollment._id}
                      className="group bg-white border border-indigo-200 rounded-2xl shadow-sm hover:shadow-md transition-all overflow-hidden relative"
                    >
                      <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500"></div>

                      {/* Specialization Header */}
                      <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-4 sm:mb-6">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
                              <h3 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900 leading-tight">
                                {enrollment.courseName}
                              </h3>
                              <div className="inline-flex shrink-0 items-center justify-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-indigo-50 border border-indigo-100 text-indigo-700 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                                <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                Specialization
                              </div>
                            </div>
                            <p className="text-xs sm:text-sm font-medium text-slate-500 line-clamp-2">
                              Mastered all {enrollment.subCourses?.length || 3} levels in <span className="text-slate-700 font-semibold">{enrollment.skillName}</span>
                            </p>
                          </div>

                          <div className="flex-shrink-0 flex items-center justify-start sm:h-full mt-2 md:mt-0">
                            <DownloadCertificate
                              skillId={enrollment.skillId || enrollment.skill?._id}
                              skillName={enrollment.skillName}
                              progress={100}
                              compact={true}
                            />
                          </div>
                        </div>

                        {/* Expand Button */}
                        <button
                          onClick={() => toggleSpecialization(enrollment._id)}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors group-hover:border-indigo-100"
                        >
                          <span className="text-sm font-bold text-slate-700">
                            Included Sub-Courses
                          </span>
                          <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Expanded Sub-Courses */}
                        {isExpanded && (
                          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-fadeIn">
                            {enrollment.subCourses?.map((levelName) => (
                              <div
                                key={levelName}
                                className="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-sm"
                              >
                                <div className="w-8 h-8 flex-shrink-0 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {levelName.charAt(0).toUpperCase() + levelName.slice(1)}
                                  </p>
                                  <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Completed</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                // ─── REGULAR SUB-COURSE DISPLAY ───
                return (
                  <div
                    key={enrollment._id}
                    className="group bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
                  >
                    <div onClick={() => handleNavigateToCourse(enrollment)} className="p-4 sm:p-6 md:p-8">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5 mb-4 sm:mb-5 md:mb-6">
                        <div className="flex-1">
                          <h3 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900 mb-2 sm:mb-3 group-hover:text-indigo-600 transition-colors line-clamp-2 capitalize">
                            {enrollment.courseName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <span className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-3 sm:py-1 rounded-md border text-[10px] sm:text-xs font-bold uppercase tracking-wider shrink-0 ${getLevelBadgeColor(enrollment.level)}`}>
                              <BookOpen className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              {enrollment.level ? enrollment.level : 'N/A'}
                            </span>
                            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-3 sm:py-1 rounded-md bg-white border border-slate-200 text-slate-500 text-[10px] sm:text-xs font-bold tracking-wider shrink-0">
                              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              {enrollment.completedTopics || 0}/{enrollment.totalTopics || 0} Lessons
                            </span>
                          </div>
                        </div>

                        <div className="flex-shrink-0 w-full md:w-auto mt-2 md:mt-0">
                          {enrollment.completed ? (
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                              <DownloadCertificate
                                skillId={enrollment.skillId || enrollment.skill?._id}
                                skillName={enrollment.courseName}
                                progress={100}
                                compact={true}
                              />
                              <div className="inline-flex items-center justify-center w-full sm:w-auto gap-2 px-5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 shadow-sm">
                                <CheckCircle className="w-5 h-5" />
                                <span className="font-bold text-sm">Completed</span>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleNavigateToCourse(enrollment)}
                              className="flex items-center justify-center w-full md:w-auto gap-2 px-6 py-2.5 rounded-xl bg-slate-900 text-white font-semibold hover:bg-indigo-600 transition-colors shadow-sm text-sm"
                            >
                              Continue
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Course Progress</span>
                          <span className={`text-sm font-bold ${enrollment.completed ? 'text-emerald-600' : 'text-indigo-600'}`}>{enrollment.progressPercentage || 0}%</span>
                        </div>
                        <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden relative">
                          <div
                            className="h-full rounded-full transition-all duration-700 ease-out"
                            style={{ width: `${enrollment.progressPercentage || 0}%`, ...getProgressBarStyle(enrollment.level, enrollment.completed) }}
                          />
                          {enrollment.completed && (
                            <span
                              className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center bg-white rounded-full border shadow"
                              style={{ width: 18, height: 18, borderColor: getProgressBarStyle(enrollment.level).background }}
                            >
                              <CheckCircle className="w-4 h-4" style={{ color: getProgressBarStyle(enrollment.level).background }} />
                            </span>
                          )}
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
