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
import { Lock, Unlock, CheckCircle, ArrowRight, BookOpen, Clock, Activity, AlertCircle } from 'lucide-react';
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

  // Build levels data from module-aware levels structure.
  const buildLevelData = (levelName) => {
    const levelData = skill?.levels?.find(l => l.level === levelName || l.name === levelName);
    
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
    <div className="min-h-screen bg-[#FDFDFD] text-slate-800 font-sans selection:bg-slate-200 antialiased flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Course Overview" />
      
      <main className="flex-1 w-full px-6 lg:px-12 py-16 lg:py-24 pt-24 lg:pt-16 flex flex-col gap-12 xl:gap-16 relative max-w-5xl mx-auto">
        
        {/* Top Header Info */}
        <div className="w-full h-fit space-y-8 z-10 bg-white border border-slate-200 rounded-3xl p-6 lg:p-10 shadow-sm">
          
          {/* Messages */}
          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-600" />
                <span className="font-medium text-sm">{successMessage}</span>
              </div>
              <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-600 hover:text-emerald-900 transition-colors">✕</button>
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-600" />
                <span className="font-medium text-sm">{error}</span>
              </div>
              <button onClick={() => dispatch(clearError())} className="text-red-600 hover:text-red-900 transition-colors">✕</button>
            </div>
          )}

          <div className="space-y-6">
            <button 
              onClick={() => navigate('/skills')} 
              className="group flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-slate-900 transition-colors"
            >
              <ArrowRight className="w-4 h-4 rotate-180 group-hover:-translate-x-1 transition-transform" />
              Back to Courses
            </button>
            
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100/80 border border-slate-200/60 text-xs font-semibold text-slate-600 uppercase tracking-widest backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              {skill.category}
            </div>
            
            <h1 className="text-5xl lg:text-7xl font-medium tracking-tight text-slate-900 leading-[1.05]">
              {skill.name}
            </h1>
            
            {enrollment?.levels?.beginner?.completed && 
             enrollment?.levels?.intermediate?.completed && 
             enrollment?.levels?.advanced?.completed && (
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm font-bold tracking-wide">
                <CheckCircle className="w-4 h-4" />
                Mastered
              </span>
            )}
            
            <p className="text-lg text-slate-500 leading-relaxed max-w-md pt-2">
              {skill.description}
            </p>
          </div>
          
          <div className="flex flex-wrap gap-8 pt-8 border-t border-slate-100">
            {levels.reduce((sum, l) => sum + l.modules, 0) > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-4xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.modules, 0)}</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Modules</span>
              </div>
            )}
            <div className="w-px h-12 bg-slate-100 self-center"></div>
            <div className="flex flex-col gap-1.5">
              <span className="text-4xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.topics, 0)}</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Topics</span>
            </div>
            <div className="w-px h-12 bg-slate-100 self-center"></div>
            <div className="flex flex-col gap-1.5">
              <span className="text-4xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.estimatedHours, 0)}<span className="text-2xl text-slate-400">h</span></span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Duration</span>
            </div>
          </div>
        </div>

        {/* Bottom Body - The Path */}
        <div className="w-full flex flex-col gap-6 lg:gap-8 pb-32 mt-4">
          {levels.map((level, index) => {
            const status = getLevelStatus(level.name);
            const progress = getLevelProgress(level.name);
            const isLocked = !status.isUnlocked;
            
            return (
              <div 
                key={level.name} 
                className={`group relative p-8 lg:p-10 rounded-[2rem] bg-white border border-slate-200/60 transition-all duration-500 ${isLocked ? 'opacity-60 grayscale-[0.3]' : 'hover:shadow-[0_8px_40px_rgb(0,0,0,0.04)] hover:border-slate-300'}`}
              >
                
                {/* Top row: Number and Status Icon */}
                <div className="flex justify-between items-start mb-10">
                  <span className={`text-6xl lg:text-7xl font-light tracking-tighter tabular-nums transition-colors duration-500 ${isLocked ? 'text-slate-100' : 'text-slate-200 group-hover:text-slate-300'}`}>
                    0{index + 1}
                  </span>
                  <div className={`p-3 rounded-2xl transition-colors duration-300 ${status.isCompleted ? 'bg-emerald-50 text-emerald-600' : status.isEnrolled ? 'bg-slate-900 text-white shadow-md' : isLocked ? 'bg-slate-50 text-slate-300' : 'bg-slate-50 text-slate-500 border border-slate-200/60'}`}>
                    {status.isCompleted ? <CheckCircle className="w-6 h-6" /> : status.isEnrolled ? <Activity className="w-6 h-6" /> : isLocked ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
                  </div>
                </div>
                
                {/* Content */}
                <div className="space-y-4 mb-10">
                  <h3 className={`text-3xl lg:text-4xl font-medium tracking-tight ${isLocked ? 'text-slate-400' : 'text-slate-900'}`}>
                    {level.title}
                  </h3>
                  <p className="text-slate-500 leading-relaxed max-w-xl text-lg">
                    {level.description || 'Master the essential concepts and build a strong foundation for your journey.'}
                  </p>

                  {/* Learning Objectives (subtle) */}
                  {!isLocked && level.learningObjectives?.length > 0 && (
                     <div className="pt-4 flex flex-wrap gap-2">
                        {level.learningObjectives.slice(0, 3).map((obj, objIdx) => (
                           <span key={objIdx} className="inline-flex px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-xs font-medium text-slate-600">
                             {obj}
                           </span>
                        ))}
                     </div>
                  )}
                </div>
                
                {/* Footer / Action */}
                <div className="pt-8 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                  {/* Meta / Progress */}
                  <div className="flex-1 w-full sm:max-w-xs">
                    {status.isEnrolled && !status.isCompleted ? (
                      <div>
                        <div className="flex justify-between text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                          <span>Progress</span>
                          <span className="text-slate-900">{progress.percentage}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-slate-900 rounded-full transition-all duration-1000 ease-out" style={{ width: `${progress.percentage}%` }} />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-6 text-sm font-medium text-slate-400">
                         <span className="flex items-center gap-2"><BookOpen className="w-4 h-4" /> {level.modules > 0 ? `${level.modules} Modules` : `${level.topics} Topics`}</span>
                         {level.estimatedHours > 0 && <span className="flex items-center gap-2"><Clock className="w-4 h-4" /> ~{level.estimatedHours}h</span>}
                      </div>
                    )}
                  </div>
                  
                  {/* Action Button */}
                  <div className="mt-4 sm:mt-0 w-full sm:w-auto">
                    {isLocked ? (
                       <button disabled className="w-full sm:w-auto px-8 py-4 rounded-xl bg-slate-50 text-slate-400 text-sm font-semibold border border-slate-200 cursor-not-allowed">Locked</button>
                    ) : status.isCompleted ? (
                       <button onClick={() => handleContinueLevel(level.name)} className="w-full sm:w-auto px-8 py-4 rounded-xl bg-white text-slate-900 text-sm font-semibold border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-all">Review Material</button>
                    ) : status.isEnrolled ? (
                       <button onClick={() => handleContinueLevel(level.name)} className="w-full sm:w-auto px-8 py-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 hover:shadow-lg transition-all flex items-center justify-center gap-2">Continue <ArrowRight className="w-4 h-4" /></button>
                    ) : (
                       <button onClick={() => handleEnrollInLevel(level.name)} disabled={loading} className="w-full sm:w-auto px-8 py-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 hover:shadow-lg transition-all disabled:opacity-50">{loading ? 'Starting...' : 'Start Level'}</button>
                    )}
                  </div>
                </div>
                
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default CourseOverview;
