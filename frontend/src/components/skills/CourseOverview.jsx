import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import { fetchSkillById, selectCurrentSkill, selectSkillsLoading } from '../../store/slices/skillsSlice';
import { 
  fetchSkillEnrollment, 
  enrollInLevel,
  selectCurrentEnrollment,
  selectEnrollmentLoading,
  selectEnrollmentError,
  clearError,
  clearSuccessMessage,
  selectSuccessMessage
} from '../../store/slices/levelEnrollmentSlice';
import { syncLearningProgress } from '../../store/slices/learningSlice';
import { Lock, Unlock, CheckCircle, ArrowRight, BookOpen, Award } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const CourseOverview = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user: clerkUser } = useUser();

  const skill = useSelector(selectCurrentSkill);
  const skillLoading = useSelector(selectSkillsLoading);
  const enrollment = useSelector(selectCurrentEnrollment);
  const loading = useSelector(selectEnrollmentLoading);
  const error = useSelector(selectEnrollmentError);
  const successMessage = useSelector(selectSuccessMessage);

  // Removed global "Load resources" entry-point in favor of
  // per-topic AI resources inside the learning view.

  useEffect(() => {
    if (id) {
      dispatch(fetchSkillById(id));
      dispatch(fetchSkillEnrollment(id));
    }
  }, [id, dispatch]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => {
        dispatch(clearSuccessMessage());
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [successMessage, dispatch]);

  const handleEnrollInLevel = async (level) => {
    try {
      await dispatch(enrollInLevel({ skillId: id, level })).unwrap();
      
      // Sync learningSlice so Dashboard updates immediately
      if (clerkUser?.id) {
        console.log('[COURSE OVERVIEW] Syncing learning progress after enrollment');
        await dispatch(syncLearningProgress(clerkUser.id));
      }
      
      // Navigate to learning page after enrollment
      // navigate(`/skills/${id}/learn?level=${level}`);
    } catch (err) {
      console.error('Enrollment error:', err);
    }
  };

  const handleContinueLevel = (level) => {
    navigate(`/skills/${id}/learn?level=${level}`);
  };

  const getLevelStatus = (level) => {
    if (!enrollment) return { isUnlocked: level === 'beginner', isEnrolled: false, isCompleted: false };
    
    const isUnlocked = enrollment.isLevelUnlocked 
      ? enrollment.isLevelUnlocked(level) 
      : (level === 'beginner' || 
         (level === 'intermediate' && enrollment.levels?.beginner?.completed) ||
         (level === 'advanced' && enrollment.levels?.intermediate?.completed));
    
    return {
      isUnlocked,
      isEnrolled: enrollment.levels?.[level]?.enrolled || false,
      isCompleted: enrollment.levels?.[level]?.completed || false,
    };
  };

  const getLevelProgress = (level) => {
    if (!enrollment || !enrollment.progress?.[level]) return { completed: 0, total: 0, percentage: 0 };
    
    const topics = enrollment.progress[level];
    const completed = topics.filter(t => t.completed).length;
    const total = topics.length;
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    return { completed, total, percentage };
  };

  const getLevelIcon = (level) => {
    const status = getLevelStatus(level);
    if (status.isCompleted) return <CheckCircle className="w-8 h-8 text-green-600" />;
    if (status.isUnlocked) return <Unlock className="w-8 h-8 text-blue-600" />;
    return <Lock className="w-8 h-8 text-gray-400" />;
  };

  const getLevelColor = (level) => {
    if (level === 'beginner') return 'from-green-100 to-green-200 border-green-300';
    if (level === 'intermediate') return 'from-blue-100 to-blue-200 border-blue-300';
    return 'from-purple-100 to-purple-200 border-purple-300';
  };

  const getLevelTextColor = (level) => {
    if (level === 'beginner') return 'text-green-700';
    if (level === 'intermediate') return 'text-blue-700';
    return 'text-purple-700';
  };

  const levels = [
    { 
      name: 'beginner', 
      title: 'Beginner', 
      description: 'Start your journey with fundamental concepts',
      topics: skill?.roadmap?.find(r => r.name === 'beginner')?.topics?.length || 0
    },
    { 
      name: 'intermediate', 
      title: 'Intermediate', 
      description: 'Build on basics with more advanced topics',
      topics: skill?.roadmap?.find(r => r.name === 'intermediate')?.topics?.length || 0
    },
    { 
      name: 'advanced', 
      title: 'Advanced', 
      description: 'Master complex concepts and real-world applications',
      topics: skill?.roadmap?.find(r => r.name === 'advanced')?.topics?.length || 0
    },
  ];

  if ((skillLoading || loading) && !skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />
        <div className="flex-1 flex items-center justify-center pt-20 lg:pt-0">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading course...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />
        <div className="flex-1 flex items-center justify-center pt-20 lg:pt-0">
          <div className="text-center">
            <p className="text-gray-600 mb-4">Course not found</p>
            <button
              onClick={() => navigate('/skills')}
              className="px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 transition"
            >
              Browse Courses
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Learning" />
      
      <main className="flex-1 max-w-7xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        {/* Success Message */}
        {successMessage && (
          <div className="mb-6 p-4 bg-white/80 backdrop-blur-xl border border-green-200 rounded-4xl text-green-700 flex items-center justify-between shadow-xl">
            <span>{successMessage}</span>
            <button onClick={() => dispatch(clearSuccessMessage())} className="text-green-700 hover:text-green-900">
              ✕
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-white/80 backdrop-blur-xl border border-red-200 rounded-4xl text-red-700 flex items-center justify-between shadow-xl">
            <span>{error}</span>
            <button onClick={() => dispatch(clearError())} className="text-red-700 hover:text-red-900">
              ✕
            </button>
          </div>
        )}

        {/* Course Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/skills')}
            className="hidden lg:flex text-gray-600 hover:text-gray-900 mb-4 items-center space-x-2 transition-colors"
          >
            <span>←</span>
            <span>Back to Courses</span>
          </button>
          
          <div className={`backdrop-blur-xl border rounded-4xl shadow-xl p-8 ${
            enrollment?.levels?.beginner?.completed && 
            enrollment?.levels?.intermediate?.completed && 
            enrollment?.levels?.advanced?.completed
              ? 'bg-linear-to-br from-blue-50 to-purple-50 border-purple-300 border-2'
              : 'bg-white/80 border-gray-200'
          }`}>
            <div className="flex items-start gap-6">
              <div className="w-20 h-20 rounded-3xl bg-linear-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center text-4xl shrink-0 shadow-sm">
                {skill.icon || <BookOpen className="w-10 h-10 text-gray-700" />}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-4xl font-bold text-gray-900">{skill.name}</h1>
                  {enrollment?.levels?.beginner?.completed && 
                   enrollment?.levels?.intermediate?.completed && 
                   enrollment?.levels?.advanced?.completed && (
                    <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-linear-to-r from-blue-500 to-purple-600 text-white shadow-lg">
                      <Award className="w-5 h-5" />
                      <span className="font-semibold">Completed</span>
                    </div>
                  )}
                </div>
                <p className="text-lg text-gray-500 mb-4">{skill.description}</p>
                <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
                  <span className="px-3 py-1 bg-slate-100 text-gray-700 rounded-full border border-gray-200">{skill.category}</span>
                  <span>•</span>
                  <span>{levels.reduce((sum, l) => sum + l.topics, 0)} total topics</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Level Cards */}
        <div className="grid gap-6 md:grid-cols-3">
          {levels.map((level) => {
            const status = getLevelStatus(level.name);
            const progress = getLevelProgress(level.name);
            
            return (
              <div
                key={level.name}
                className={`bg-white/80 backdrop-blur-xl border border-gray-200 rounded-4xl p-6 shadow-xl ${
                  !status.isUnlocked ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-2xl font-bold text-gray-900">
                    {level.title}
                  </h3>
                  {getLevelIcon(level.name)}
                </div>
                
                <p className="text-gray-500 mb-4 min-h-12">{level.description}</p>
                
                <div className="mb-4">
                  <div className="flex justify-between text-sm text-gray-700 mb-2">
                    <span>{level.topics} topics</span>
                    {status.isEnrolled && (
                      <span className="font-semibold">{progress.percentage}%</span>
                    )}
                  </div>
                  {status.isEnrolled && (
                    <div className="w-full bg-slate-100 rounded-full h-3 border border-gray-200">
                      <div
                        className={`h-3 rounded-full ${
                          level.name === 'beginner' ? 'bg-[#416BB3]' :
                          level.name === 'intermediate' ? 'bg-[#416BB3]' :
                          'bg-[#416BB3]'
                        }`}
                        style={{ width: `${progress.percentage}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Action Button */}
                {!status.isUnlocked ? (
                  <button
                    disabled
                    className="w-full py-3 bg-slate-100 text-gray-400 rounded-full font-medium cursor-not-allowed border border-gray-200"
                  >
                    <Lock className="w-4 h-4 inline mr-2" />
                    Complete Previous Level
                  </button>
                ) : status.isCompleted ? (
                  <button
                    onClick={() => handleContinueLevel(level.name)}
                    className="w-full py-3 bg-[#416BB3] text-white rounded-full hover:bg-[#35588f] transition font-medium flex items-center justify-center space-x-2 shadow-lg"
                  >
                    <CheckCircle className="w-5 h-5" />
                    <span>Review</span>
                  </button>
                ) : status.isEnrolled ? (
                  <button
                    onClick={() => handleContinueLevel(level.name)}
                    className="w-full py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition font-medium flex items-center justify-center space-x-2 shadow-lg"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                ) : (
                  <button
                    onClick={() => handleEnrollInLevel(level.name)}
                    disabled={loading}
                    className="w-full py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition font-medium disabled:opacity-50 shadow-lg"
                  >
                    {loading ? 'Enrolling...' : 'Enroll in Level'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default CourseOverview;
