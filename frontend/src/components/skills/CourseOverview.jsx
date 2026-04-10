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

  // Build levels data from skill.levels (module-aware) or skill.roadmap (legacy flat)
  const buildLevelData = (levelName) => {
    const levelData = skill?.levels?.find(l => l.level === levelName || l.name === levelName)
      || skill?.roadmap?.find(r => r.name === levelName || r.level === levelName);
    
    if (!levelData) return { name: levelName, title: levelName.charAt(0).toUpperCase() + levelName.slice(1), description: '', topics: 0, modules: 0, estimatedHours: 0, learningObjectives: [] };
    
    const modules = levelData.modules?.length || 0;
    const directTopics = levelData.topics?.length || 0;
    const moduleTopics = (levelData.modules || []).reduce((sum, m) => sum + (m.topics?.length || 0), 0);
    const totalTopics = directTopics + moduleTopics;
    const hours = levelData.estimatedTime?.hours || 0;
    const minutes = levelData.estimatedTime?.minutes || 0;
    const estimatedHours = hours + Math.round(minutes / 60);
    
    return {
      name: levelName,
      title: levelData.title || levelName.charAt(0).toUpperCase() + levelName.slice(1),
      description: levelData.description || '',
      topics: totalTopics,
      modules,
      estimatedHours,
      learningObjectives: levelData.learningObjectives || []
    };
  };

  const levels = [
    buildLevelData('beginner'),
    buildLevelData('intermediate'),
    buildLevelData('advanced'),
  ];

  if ((skillLoading || loading || (skill && skill._id !== id && skill.id !== id))) {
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

  if (!skill || (skill._id !== id && skill.id !== id)) {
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
    <div className="min-h-screen bg-[#F9FAFB] flex flex-col lg:flex-row antialiased">
      <DashboardNavbar mobileTitle="Skill Learning" />
      
      <main className="flex-1 max-w-6xl mx-auto px-4 lg:px-8 py-12 pt-20 w-full relative">
        {/* Success Message */}
        {successMessage && (
          <div className="mb-8 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
              <span className="font-medium text-sm">{successMessage}</span>
            </div>
            <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-600 hover:text-emerald-900 transition-colors">
              ✕
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-8 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <span className="font-medium text-sm">{error}</span>
            <button onClick={() => dispatch(clearError())} className="text-red-600 hover:text-red-900 transition-colors">
              ✕
            </button>
          </div>
        )}

        {/* Premium Dashboard Header */}
        <div className="mb-14 border-b border-gray-200/70 pb-12">
          {/* Breadcrumb Navigation */}
          <nav className="flex items-center text-sm font-medium text-gray-500 mb-8 space-x-2">
            <button 
              onClick={() => navigate('/skills')} 
              className="hover:text-gray-900 transition-colors"
            >
              Courses
            </button>
            <span className="text-gray-300">/</span>
            <span className="text-gray-900">{skill.category}</span>
          </nav>
          
          <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start lg:items-center">
            {/* Elegant Icon Container */}
            <div className="w-24 h-24 lg:w-32 lg:h-32 shrink-0 bg-white border border-gray-200 rounded-[1.5rem] flex items-center justify-center shadow-xs overflow-hidden relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
              {skill.icon ? (
                <div className="w-full h-full text-blue-600 scale-125 transition-transform duration-700 group-hover:scale-150">
                  {skill.icon}
                </div>
              ) : (
                <BookOpen className="w-12 h-12 lg:w-14 lg:h-14 text-blue-600/90 transition-transform duration-700 group-hover:scale-110" />
              )}
            </div>

            {/* Title & Metadata */}
            <div className="flex-1 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <h1 className="text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight">
                  {skill.name}
                </h1>
                {enrollment?.levels?.beginner?.completed && 
                 enrollment?.levels?.intermediate?.completed && 
                 enrollment?.levels?.advanced?.completed && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/50 text-xs font-bold tracking-wider uppercase mt-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Mastered
                  </span>
                )}
              </div>
              
              <p className="text-lg lg:text-xl text-slate-500 max-w-3xl leading-relaxed">
                {skill.description}
              </p>
              
              <div className="flex items-center gap-6 text-sm font-medium text-slate-500 pt-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                  {skill.category} Track
                </div>
                <div className="w-px h-4 bg-slate-200"></div>
                {levels.reduce((sum, l) => sum + l.modules, 0) > 0 && (
                  <>
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-slate-400" />
                      {levels.reduce((sum, l) => sum + l.modules, 0)} Modules
                    </div>
                    <div className="w-px h-4 bg-slate-200"></div>
                  </>
                )}
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-slate-400" />
                  {levels.reduce((sum, l) => sum + l.topics, 0)} Topics
                </div>
                {levels.reduce((sum, l) => sum + l.estimatedHours, 0) > 0 && (
                  <>
                    <div className="w-px h-4 bg-slate-200"></div>
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-slate-400" />
                      ~{levels.reduce((sum, l) => sum + l.estimatedHours, 0)}h
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Level Cards */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6 px-2">Learning Path</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {levels.map((level, index) => {
              const status = getLevelStatus(level.name);
              const progress = getLevelProgress(level.name);
              
              // Determine card styling based on state
              let cardStyle = "bg-white border-gray-100 shadow-sm hover:shadow-md hover:border-gray-200";
              let iconBg = "bg-gray-50";
              let iconColor = "text-gray-400";
              
              if (status.isCompleted) {
                cardStyle = "bg-emerald-50/30 border-emerald-100 shadow-sm";
                iconBg = "bg-emerald-100";
                iconColor = "text-emerald-600";
              } else if (status.isEnrolled) {
                cardStyle = "bg-blue-50/30 border-blue-200 shadow-md ring-1 ring-blue-100";
                iconBg = "bg-blue-100";
                iconColor = "text-blue-600";
              } else if (!status.isUnlocked) {
                cardStyle = "bg-gray-50/80 border-gray-100 opacity-75";
              }
              
              return (
                <div
                  key={level.name}
                  className={`relative rounded-[1.5rem] p-7 border transition-all duration-300 flex flex-col ${cardStyle}`}
                >
                  {/* Connection indicator between cards (visible on desktop) */}
                  {index > 0 && (
                    <div className="hidden md:block absolute top-1/2 -left-3 w-6 border-t-2 border-dashed border-gray-200 -translate-y-1/2 -z-10"></div>
                  )}

                  <div className="flex items-start justify-between mb-5">
                    <div>
                      <div className="text-xs font-bold tracking-wider text-gray-400 uppercase mb-1">Level 0{index + 1}</div>
                      <h3 className={`text-xl font-bold ${status.isEnrolled ? 'text-gray-900' : 'text-gray-700'}`}>
                        {level.title}
                      </h3>
                    </div>
                    <div className={`p-3 rounded-xl ${iconBg} ${iconColor}`}>
                      {status.isCompleted ? <CheckCircle className="w-6 h-6" /> :
                       status.isUnlocked ? <Unlock className="w-6 h-6" /> :
                       <Lock className="w-6 h-6" />}
                    </div>
                  </div>
                  
                  <p className="text-gray-500 text-sm leading-relaxed mb-4 flex-grow">
                    {level.description || 'Build your skills progressively through structured learning content.'}
                  </p>

                  {/* Learning Objectives (show up to 3) */}
                  {level.learningObjectives?.length > 0 && (
                    <ul className="mb-5 space-y-1.5">
                      {level.learningObjectives.slice(0, 3).map((obj, objIdx) => (
                        <li key={objIdx} className="text-xs text-gray-500 flex items-start gap-2">
                          <span className="mt-1 w-1 h-1 rounded-full bg-blue-400 shrink-0"></span>
                          <span className="leading-snug">{obj}</span>
                        </li>
                      ))}
                      {level.learningObjectives.length > 3 && (
                        <li className="text-xs text-gray-400 pl-3">+{level.learningObjectives.length - 3} more</li>
                      )}
                    </ul>
                  )}
                  
                  <div className="mb-6">
                    {status.isEnrolled && !status.isCompleted ? (
                      <div>
                        <div className="flex justify-between text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
                          <span>Progress</span>
                          <span className={status.isCompleted ? 'text-emerald-600' : 'text-blue-600'}>{progress.percentage}%</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${status.isCompleted ? 'bg-emerald-500' : 'bg-blue-600'}`}
                            style={{ width: `${progress.percentage}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-500">
                        {level.modules > 0 && (
                          <span className="bg-blue-50 text-blue-600 px-2.5 py-1 rounded-lg">{level.modules} Modules</span>
                        )}
                        <span className="bg-gray-100 px-2.5 py-1 rounded-lg">{level.topics} Topics</span>
                        {level.estimatedHours > 0 && (
                          <span className="bg-gray-100 px-2.5 py-1 rounded-lg">~{level.estimatedHours}h</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Button */}
                  <div className="mt-auto">
                    {!status.isUnlocked ? (
                      <div className="w-full py-3 bg-gray-100/50 text-gray-400 rounded-xl font-medium text-center border border-gray-200/50 flex items-center justify-center gap-2">
                        <Lock className="w-4 h-4" />
                        <span className="text-sm">Locked</span>
                      </div>
                    ) : status.isCompleted ? (
                      <button
                        onClick={() => handleContinueLevel(level.name)}
                        className="w-full py-3 bg-white text-emerald-700 rounded-xl hover:bg-emerald-50 transition-colors font-semibold flex items-center justify-center gap-2 border border-emerald-200 shadow-sm"
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>Review</span>
                      </button>
                    ) : status.isEnrolled ? (
                      <button
                        onClick={() => handleContinueLevel(level.name)}
                        className="group w-full py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all duration-200 font-semibold flex items-center justify-center gap-2 shadow-sm"
                      >
                        <span>Continue</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      </button>
                    ) : (
                      <button
                        onClick={() => handleEnrollInLevel(level.name)}
                        disabled={loading}
                        className="w-full py-3 bg-white text-gray-900 rounded-xl hover:bg-gray-50 transition-all duration-200 border border-gray-200 font-semibold disabled:opacity-50 shadow-sm"
                      >
                        {loading ? 'Enrolling...' : 'Start Level'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

export default CourseOverview;
