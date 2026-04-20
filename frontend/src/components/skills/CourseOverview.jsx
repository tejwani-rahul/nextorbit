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
import { Lock, Unlock, CheckCircle, ArrowRight, BookOpen, Clock, Activity, AlertCircle, ChevronDown } from 'lucide-react';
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

  // State for expanded objectives per level
  const [objectivesExpanded, setObjectivesExpanded] = useState({});

  const handleObjectivesToggle = (levelName) => {
    setObjectivesExpanded((prev) => ({
      ...prev,
      [levelName]: !prev[levelName]
    }));
  };

  const levels = [
    buildLevelData('beginner'),
    buildLevelData('intermediate'),
    buildLevelData('advanced'),
  ];

  if ((skillLoading || loading || (skill && skill._id !== id && skill.id !== id))) {
    return <CourseOverviewSkeleton />;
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

  const getHeaderTheme = () => {
    // If mastered, show special ultimate theme
    if (enrollment?.levels?.beginner?.completed &&
      enrollment?.levels?.intermediate?.completed &&
      enrollment?.levels?.advanced?.completed) {
      return {
        blob1: 'bg-emerald-600/30', blob2: 'bg-teal-600/30',
        badgeBg: 'bg-emerald-100', badgeBorder: 'border-emerald-300/80', badgeText: 'text-emerald-900 font-black', badgeDot: 'bg-emerald-600'
      };
    }

    if (enrollment?.levels?.advanced?.enrolled) {
      return {
        blob1: 'bg-rose-600/30', blob2: 'bg-pink-600/30',
        badgeBg: 'bg-rose-100', badgeBorder: 'border-rose-300/80', badgeText: 'text-rose-900 font-black', badgeDot: 'bg-rose-600'
      };
    } else if (enrollment?.levels?.intermediate?.enrolled) {
      return {
        blob1: 'bg-amber-600/30', blob2: 'bg-orange-600/30',
        badgeBg: 'bg-amber-100', badgeBorder: 'border-amber-300/80', badgeText: 'text-amber-900 font-black', badgeDot: 'bg-amber-600'
      };
    } else if (enrollment?.levels?.beginner?.enrolled) {
      return {
        blob1: 'bg-emerald-600/30', blob2: 'bg-green-600/30',
        badgeBg: 'bg-emerald-100', badgeBorder: 'border-emerald-300/80', badgeText: 'text-emerald-900 font-black', badgeDot: 'bg-emerald-600'
      };
    } else {
      // Not enrolled
// Not enrolled — was indigo/violet, now sky + stone
// Mastered — all levels complete
return {
  blob1: 'bg-slate-400/15',
  blob2: 'bg-slate-500/10',
  badgeBg: 'bg-slate-900',
  badgeBorder: 'border-slate-700',
  badgeText: 'text-white font-black',
  badgeDot: 'bg-white'
};
    }
  };

  const headerTheme = getHeaderTheme();

  return (
    <div className="min-h-screen bg-[#FDFDFD] text-slate-800 font-sans selection:bg-slate-200 antialiased flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Course Overview" />

      <main className="flex-1 w-full px-6 lg:px-12 py-16 lg:py-24 pt-24 lg:pt-16 flex flex-col gap-12 xl:gap-16 relative max-w-7xl mx-auto">

        {/* Top Header Info */}
        <div className="w-full relative overflow-hidden bg-white border border-slate-200 rounded-[2.5rem] p-6 lg:p-10 shadow-[0_8px_40px_rgb(0,0,0,0.04)]">
          {/* Background Elements */}
          <div className={`absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 ${headerTheme.blob1} rounded-full blur-3xl pointer-events-none transition-colors duration-1000`}></div>
          <div className={`absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 ${headerTheme.blob2} rounded-full blur-3xl pointer-events-none transition-colors duration-1000`}></div>

          {/* Messages */}
          {successMessage && (
            <div className="relative z-10 mb-6 p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 flex items-center justify-between backdrop-blur-sm animate-in fade-in slide-in-from-top-4 duration-500">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-600" />
                <span className="font-medium text-sm">{successMessage}</span>
              </div>
              <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-600 hover:text-emerald-900 transition-colors">✕</button>
            </div>
          )}

          {error && (
            <div className="relative z-10 mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-red-800 flex items-center justify-between backdrop-blur-sm animate-in fade-in slide-in-from-top-4 duration-500">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-600" />
                <span className="font-medium text-sm">{error}</span>
              </div>
              <button onClick={() => dispatch(clearError())} className="text-red-600 hover:text-red-900 transition-colors">✕</button>
            </div>
          )}

          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-end">
              <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${headerTheme.badgeBg} border ${headerTheme.badgeBorder} text-xs font-semibold ${headerTheme.badgeText} uppercase tracking-widest backdrop-blur-sm transition-colors duration-500`}>
                <span className={`w-1.5 h-1.5 rounded-full ${headerTheme.badgeDot}`}></span>
                {skill.category}
              </div>
            </div>

            <h1 className="text-4xl lg:text-7xl font-semibold tracking-tight text-slate-900 leading-[1.1] capitalize">
              {skill.name}
            </h1>

            <p className="text-base lg:text-lg text-slate-500 leading-relaxed max-w-2xl">
              {skill.description}
            </p>

            {enrollment?.levels?.beginner?.completed &&
              enrollment?.levels?.intermediate?.completed &&
              enrollment?.levels?.advanced?.completed && (
                <div className="pt-2">
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm font-bold tracking-wide">
                    <CheckCircle className="w-4 h-4" />
                    Mastered
                  </span>
                </div>
              )}
          </div>

          <div className="relative z-10 flex flex-wrap gap-8 lg:gap-16 pt-8 mt-8 border-t border-slate-100">
            {levels.reduce((sum, l) => sum + l.modules, 0) > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-4xl lg:text-5xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.modules, 0)}</span>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" /> Modules</span>
              </div>
            )}
            {levels.reduce((sum, l) => sum + l.modules, 0) > 0 && <div className="w-px h-16 bg-slate-100 self-center hidden sm:block"></div>}

            <div className="flex flex-col gap-2">
              <span className="text-4xl lg:text-5xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.topics, 0)}</span>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> Topics</span>
            </div>
            <div className="w-px h-16 bg-slate-100 self-center hidden sm:block"></div>

            <div className="flex flex-col gap-2">
              <span className="text-4xl lg:text-5xl font-light text-slate-800 tracking-tighter">{levels.reduce((sum, l) => sum + l.estimatedHours, 0)}<span className="text-2xl lg:text-3xl text-slate-400 ml-1">h</span></span>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Duration</span>
            </div>
          </div>
        </div>

        {/* Bottom Body - The Path */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6 pb-32">
          {levels.map((level, index) => {
            const status = getLevelStatus(level.name);
            const progress = getLevelProgress(level.name);
            const isLocked = !status.isUnlocked;

            // Determine theme colors based on level
            const getLevelTheme = (levelName) => {
              if (levelName === 'beginner') {
                return {
                  textClass: isLocked ? 'text-emerald-700' : 'text-emerald-700 group-hover:text-emerald-800',
                  bgEnrolled: 'bg-emerald-100/80 text-emerald-800 shadow-sm',
                  bgEnrolledButton: 'bg-emerald-700 text-white shadow-md',
                  hoverBgEnrolled: 'hover:bg-emerald-800',
                  shadowEnrolled: 'shadow-emerald-900/20',
                  hoverShadowEnrolled: 'hover:shadow-emerald-900/30',
                  textProgress: 'text-emerald-800 font-bold',
                  bgProgress: 'bg-emerald-600',
                  hoverBorder: 'hover:border-emerald-400',
                  iconBgLocked: 'bg-emerald-100/80',
                  iconTextLocked: 'text-emerald-800'
                };
              } else if (levelName === 'intermediate') {
                return {
                  textClass: isLocked ? 'text-amber-400' : 'text-amber-400 group-hover:text-amber-420',
                  bgEnrolled: 'bg-amber-100/80 text-amber-800 shadow-sm',
                  bgEnrolledButton: 'bg-amber-400 text-white shadow-md',
                  hoverBgEnrolled: 'hover:bg-amber-500',
                  shadowEnrolled: 'shadow-amber-900/20',
                  hoverShadowEnrolled: 'hover:shadow-amber-900/30',
                  textProgress: 'text-amber-800 font-bold',
                  bgProgress: 'bg-amber-400',
                  hoverBorder: 'hover:border-amber-400',
                  iconBgLocked: 'bg-amber-100/80',
                  iconTextLocked: 'text-amber-800'
                };
              } else {
                return {
                  textClass: isLocked ? 'text-rose-300' : 'text-rose-300 group-hover:text-rose-400',
                  bgEnrolled: 'bg-rose-100/80 text-rose-800 shadow-sm',
                  bgEnrolledButton: 'bg-rose-400 text-white shadow-md',
                  hoverBgEnrolled: 'hover:bg-rose-500',
                  shadowEnrolled: 'shadow-rose-900/20',
                  hoverShadowEnrolled: 'hover:shadow-rose-900/30',
                  textProgress: 'text-rose-800 font-bold',
                  bgProgress: 'bg-rose-400',
                  hoverBorder: 'hover:border-rose-400',
                  iconBgLocked: 'bg-rose-100/80',
                  iconTextLocked: 'text-rose-800'
                };
              }
            };

            const theme = getLevelTheme(level.name);

            return (
              <div
                key={level.name}
                className={`group relative flex flex-col p-8 rounded-[2rem] bg-white border transition-all duration-500 ${isLocked ? 'border-slate-100/50 bg-slate-50/30' : `border-slate-200/80 hover:shadow-[0_20px_60px_-15px_rgba(0,0,0,0.05)] ${theme.hoverBorder} hover:-translate-y-1`}`}
              >

                {/* Top row: Number and Status Icon */}
                <div className="flex justify-between items-start mb-8">
                  <span className={`text-7xl font-semibold tracking-tighter tabular-nums transition-colors duration-500 ${theme.textClass}`}>
                    0{index + 1}
                  </span>
                  <div className={`p-3 rounded-2xl transition-all duration-300 ${status.isCompleted ? 'bg-emerald-50 text-emerald-600' : status.isEnrolled ? `${theme.bgEnrolled} shadow-xl ${theme.shadowEnrolled}` : isLocked ? `${theme.iconBgLocked} ${theme.iconTextLocked}` : 'bg-slate-50 text-slate-600 border border-slate-200'}`}>
                    {status.isCompleted ? <CheckCircle className="w-6 h-6" /> : status.isEnrolled ? <Activity className="w-6 h-6" /> : isLocked ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
                  </div>
                </div>

                {/* Content */}
                <div className="space-y-4 flex-1">
                  <h3 className={`text-2xl font-semibold tracking-tight ${isLocked ? 'text-slate-800' : 'text-slate-900'}`}>
                    {level.title}
                  </h3>
                  <p className="text-slate-500 leading-relaxed text-sm">
                    {level.description || 'Master the essential concepts and build a strong foundation for your journey.'}
                  </p>

                  {/* Expandable Learning Objectives */}
                  {!isLocked && level.learningObjectives?.length > 0 && (
                    <div className="pt-4">
                      <button
                        onClick={() => handleObjectivesToggle(level.name)}
                        className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
                        aria-expanded={!!objectivesExpanded[level.name]}
                        aria-controls={`objectives-list-${level.name}`}
                        type="button"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${objectivesExpanded[level.name] ? 'rotate-180' : ''}`} />
                        {objectivesExpanded[level.name] ? 'Hide Learning Objectives' : 'View Learning Objectives'}
                      </button>
                      {objectivesExpanded[level.name] && (
                        <ul
                          id={`objectives-list-${level.name}`}
                          className="mt-4 grid grid-cols-1 md:grid-cols-1 gap-3 pl-4 animate-in fade-in slide-in-from-top-4 duration-300"
                        >
                          {level.learningObjectives.slice(0, 5).map((obj, objIdx) => (
                            <li key={objIdx} className="flex items-start gap-2.5 text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                              <span className={`w-1.5 h-1.5 rounded-full ${theme.bgEnrolledButton} mt-1.5 shrink-0`} />
                              <span className="leading-snug">{obj}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer / Action */}
                <div className="pt-8 mt-8 border-t border-slate-100 flex flex-col gap-6">
                  {/* Meta / Progress */}
                  <div className="w-full">
                    {status.isEnrolled && !status.isCompleted ? (
                      <div className="space-y-2">
                        <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                          <span>Progress</span>
                          <span className={theme.textProgress}>{progress.percentage}%</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full ${theme.bgProgress} rounded-full transition-all duration-1000 ease-out`} style={{ width: `${progress.percentage}%` }} />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                        <span className="flex items-center gap-1.5"><BookOpen className="w-4 h-4" /> {level.modules > 0 ? `${level.modules} Modules` : `${level.topics} Topics`}</span>
                        {level.estimatedHours > 0 && <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> ~{level.estimatedHours}h</span>}
                      </div>
                    )}
                  </div>

                  {/* Action Button */}
                  <div className="w-full">
                    {isLocked ? (
                      <button disabled className="w-full px-6 py-3.5 rounded-xl bg-slate-50 text-slate-400 text-sm font-semibold border border-slate-200 cursor-not-allowed">Locked</button>
                    ) : status.isCompleted ? (
                      <button onClick={() => handleContinueLevel(level.name)} className="w-full px-6 py-3.5 rounded-xl bg-white text-slate-800 text-sm font-semibold border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-all">Review Material</button>
                    ) : status.isEnrolled ? (
                      <button onClick={() => handleContinueLevel(level.name)} className={`w-full px-6 py-3.5 rounded-xl ${theme.bgEnrolledButton} text-white text-sm font-semibold ${theme.hoverBgEnrolled} hover:shadow-lg ${theme.hoverShadowEnrolled} transition-all flex items-center justify-center gap-2`}>Continue <ArrowRight className="w-4 h-4" /></button>
                    ) : (
                      <button onClick={() => handleEnrollInLevel(level.name)} disabled={loading} className="w-full px-6 py-3.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2">{loading ? 'Starting...' : 'Start Level'} <Lock className="w-4 h-4 opacity-50 hidden" /></button>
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

export const CourseOverviewSkeleton = () => (
  <div className="min-h-screen bg-[#FDFDFD] font-sans selection:bg-slate-200 antialiased flex flex-col lg:flex-row">
    <DashboardNavbar mobileTitle="Course Overview" />
    <main className="flex-1 w-full px-6 lg:px-12 py-16 lg:py-24 pt-24 lg:pt-16 flex flex-col gap-12 xl:gap-16 relative max-w-7xl mx-auto">

      {/* Header Skeleton */}
      <div className="w-full relative overflow-hidden bg-white border border-slate-200 rounded-[2.5rem] p-6 lg:p-10 shadow-[0_8px_40px_rgb(0,0,0,0.04)] animate-pulse mb-8 md:mb-12">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent z-0"></div>
        <div className="flex justify-end mb-4">
          <div className="h-6 w-24 bg-slate-200 rounded-full z-10 relative"></div>
        </div>
        <div className="space-y-4 max-w-2xl z-10 relative">
          <div className="h-10 lg:h-14 w-3/4 bg-slate-200 rounded-xl"></div>
          <div className="h-5 lg:h-6 w-full bg-slate-100 rounded-lg"></div>
          <div className="h-5 lg:h-6 w-5/6 bg-slate-100 rounded-lg"></div>
        </div>
        <div className="flex flex-wrap gap-8 lg:gap-16 pt-8 mt-8 border-t border-slate-100 z-10 relative">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="h-10 lg:h-12 w-16 bg-slate-200 rounded-lg"></div>
              <div className="h-4 w-20 bg-slate-100 rounded"></div>
            </div>
          ))}
        </div>
      </div>

      {/* Levels Skeleton */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6 pb-32">
        {[1, 2, 3].map((i) => (
          <div key={i} className="relative flex flex-col p-8 rounded-[2rem] bg-white border border-slate-200 shadow-sm overflow-hidden min-h-[400px] animate-pulse">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent"></div>
            <div className="flex justify-between items-start mb-8 relative z-10">
              <div className="h-14 w-16 bg-slate-200 rounded-xl"></div>
              <div className="w-12 h-12 bg-slate-100 rounded-2xl"></div>
            </div>
            <div className="space-y-4 flex-1 relative z-10">
              <div className="h-8 w-3/4 bg-slate-200 rounded-lg"></div>
              <div className="h-4 w-full bg-slate-100 rounded"></div>
              <div className="h-4 w-5/6 bg-slate-100 rounded"></div>
              <div className="flex gap-2 mt-4">
                <div className="h-6 w-16 bg-slate-100 rounded-md"></div>
                <div className="h-6 w-20 bg-slate-100 rounded-md"></div>
              </div>
            </div>
            <div className="pt-8 mt-8 border-t border-slate-100 flex flex-col gap-6 relative z-10">
              <div className="flex justify-between">
                <div className="h-4 w-20 bg-slate-100 rounded"></div>
                <div className="h-4 w-12 bg-slate-100 rounded"></div>
              </div>
              <div className="h-12 w-full bg-slate-200 rounded-xl"></div>
            </div>
          </div>
        ))}
      </div>
    </main>
  </div>
);

export default CourseOverview;
