import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import {
  fetchSkillById,
  selectCurrentSkill,
  selectSkillsLoading,
} from '../../store/slices/skillsSlice';
import {
  fetchSkillEnrollment,
  enrollInLevel,
  selectCurrentEnrollment,
  selectEnrollmentLoading,
  selectEnrollmentError,
  clearError,
  clearSuccessMessage,
  selectSuccessMessage,
} from '../../store/slices/levelEnrollmentSlice';
import { syncLearningProgress } from '../../store/slices/learningSlice';
import {
  Lock,
  CheckCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Activity,
  AlertCircle,
  ChevronDown,
  GraduationCap,
  BarChart2,
  Layers,
} from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const LEVEL_CONFIG = {
  beginner: {
    label: 'Foundation',
    roman: 'I',
    accent: '#1A6B4A',
    accentLight: '#EAF4EE',
    accentMid: '#B8DEC9',
    accentText: '#14543A',
    progressTrack: '#D1EDDA',
    hoverShadow: 'rgba(26,107,74,0.12)',
  },
  intermediate: {
    label: 'Intermediate',
    roman: 'II',
    accent: '#1E4DA1',
    accentLight: '#EBF0FA',
    accentMid: '#BACBF0',
    accentText: '#163A80',
    progressTrack: '#D0DEFA',
    hoverShadow: 'rgba(30,77,161,0.12)',
  },
  advanced: {
    label: 'Advanced',
    roman: 'III',
    accent: '#7A1F3E',
    accentLight: '#F8EBF0',
    accentMid: '#EDB9CB',
    accentText: '#5E1630',
    progressTrack: '#F0D0DA',
    hoverShadow: 'rgba(122,31,62,0.12)',
  },
};

const INJECTED_CSS = `
  .co-card {
    transition: box-shadow 0.35s ease, transform 0.35s ease, border-color 0.35s ease;
  }
  .co-card:hover:not(.co-locked) {
    transform: translateY(-4px);
  }

  .co-btn {
    transition: background 0.2s, box-shadow 0.2s, transform 0.15s, opacity 0.2s;
  }
  .co-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 8px 24px -4px rgba(15, 23, 42, 0.22);
  }
  .co-btn:active:not(:disabled) { transform: translateY(0); }

  .co-progress { transition: width 1.1s cubic-bezier(0.16,1,0.3,1); }

  .co-tag {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  @keyframes co-fade-up {
    from { opacity: 0; transform: translateY(10px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  .co-animate { animation: co-fade-up 0.5s ease both; }
  .co-s1 { animation-delay: 0.05s; }
  .co-s2 { animation-delay: 0.12s; }
  .co-s3 { animation-delay: 0.19s; }

  .co-badge-mastered {
    background: linear-gradient(135deg, #1A6B4A 0%, #1E4DA1 50%, #7A1F3E 100%);
  }

  .co-hero-grid {
    background-image:
      linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px);
    background-size: 40px 40px;
  }
`;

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
  const successMsg = useSelector(selectSuccessMessage);
  const [objectivesExpanded, setObjectivesExpanded] = useState({});

  useEffect(() => {
    if (id) {
      dispatch(fetchSkillById(id));
      dispatch(fetchSkillEnrollment(id));
    }
  }, [id, dispatch]);

  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => dispatch(clearSuccessMessage()), 3000);
      return () => clearTimeout(t);
    }
  }, [successMsg, dispatch]);

  const handleEnrollInLevel = async (level) => {
    try {
      await dispatch(enrollInLevel({ skillId: id, level })).unwrap();
      if (clerkUser?.id) {
        await dispatch(syncLearningProgress(clerkUser.id));
      }
    } catch (err) {
      console.error('Enrollment error:', err);
    }
  };

  const handleContinueLevel = (level) => {
    navigate(`/skills/${id}/learn?level=${level}`);
  };

  const getLevelStatus = (level) => {
    if (!enrollment) {
      return { isUnlocked: level === 'beginner', isEnrolled: false, isCompleted: false };
    }

    const isUnlocked = enrollment.isLevelUnlocked
      ? enrollment.isLevelUnlocked(level)
      : level === 'beginner' ||
        (level === 'intermediate' && enrollment.levels?.beginner?.completed) ||
        (level === 'advanced' && enrollment.levels?.intermediate?.completed);

    return {
      isUnlocked,
      isEnrolled: enrollment.levels?.[level]?.enrolled || false,
      isCompleted: enrollment.levels?.[level]?.completed || false,
    };
  };

  const getLevelProgress = (level) => {
    if (!enrollment || !enrollment.progress?.[level]) {
      return { completed: 0, total: 0, percentage: 0 };
    }

    const topics = enrollment.progress[level];
    const completed = topics.filter((t) => t.completed).length;
    const total = topics.length;
    return {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  };

  const buildLevelData = (levelName) => {
    const levelData = skill?.levels?.find(
      (l) => l.level === levelName || l.name === levelName,
    );

    if (!levelData) {
      return {
        name: levelName,
        title: levelName,
        description: '',
        topics: 0,
        modules: 0,
        estimatedHours: 0,
        learningObjectives: [],
      };
    }

    const modules = levelData.modules?.length || 0;
    const directTopics = levelData.topics?.length || 0;
    const moduleTopics = (levelData.modules || []).reduce(
      (sum, m) => sum + (m.topics?.length || 0),
      0,
    );
    const h = levelData.estimatedTime?.hours || 0;
    const m = levelData.estimatedTime?.minutes || 0;

    return {
      name: levelName,
      title: levelData.title || levelName,
      description: levelData.description || '',
      topics: directTopics + moduleTopics,
      modules,
      estimatedHours: h + Math.round(m / 60),
      learningObjectives: levelData.learningObjectives || [],
    };
  };

  const levels = ['beginner', 'intermediate', 'advanced'].map(buildLevelData);
  const isMastered = ['beginner', 'intermediate', 'advanced'].every(
    (l) => enrollment?.levels?.[l]?.completed,
  );
  const enrolledLevelKey = ['advanced', 'intermediate', 'beginner'].find(
    (l) => enrollment?.levels?.[l]?.enrolled,
  ) || ['advanced', 'intermediate', 'beginner'].find(
    (l) => enrollment?.levels?.[l]?.completed,
  );
  const headerBadgeCfg = enrolledLevelKey ? LEVEL_CONFIG[enrolledLevelKey] : null;
  const heroGradientByLevel = {
    beginner: {
      bg: 'linear-gradient(135deg, #FAFAF9 0%, #F1F5F9 46%, #EAF4EE 100%)',
      overlay: 'linear-gradient(90deg, rgba(250,250,249,0) 0%, rgba(234,244,238,0.88) 100%)',
    },
    intermediate: {
      bg: 'linear-gradient(135deg, #FAFAF9 0%, #F1F5F9 46%, #EBF0FA 100%)',
      overlay: 'linear-gradient(90deg, rgba(250,250,249,0) 0%, rgba(235,240,250,0.88) 100%)',
    },
    advanced: {
      bg: 'linear-gradient(135deg, #FAFAF9 0%, #F1F5F9 46%, #F8EBF0 100%)',
      overlay: 'linear-gradient(90deg, rgba(250,250,249,0) 0%, rgba(248,235,240,0.88) 100%)',
    },
    default: {
      bg: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 52%, #E2E8F0 100%)',
      overlay: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(51,65,85,0.14) 100%)',
    },
  };
  const heroGradient = heroGradientByLevel[enrolledLevelKey] || heroGradientByLevel.default;
  const totalModules = levels.reduce((s, l) => s + l.modules, 0);
  const totalTopics = levels.reduce((s, l) => s + l.topics, 0);
  const totalHours = levels.reduce((s, l) => s + l.estimatedHours, 0);

  if (skillLoading || loading || (skill && skill._id !== id && skill.id !== id)) {
    return <CourseOverviewSkeleton />;
  }

  if (!skill || (skill._id !== id && skill.id !== id)) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
        <DashboardNavbar mobileTitle="Skill Learning" />
        <div className="flex-1 flex items-center justify-center pt-20 lg:pt-0">
          <div className="text-center space-y-4">
            <p className="text-slate-500 font-light">Course not found</p>
            <button
              onClick={() => navigate('/skills')}
              className="px-6 py-3 bg-slate-900 text-white rounded-full text-sm tracking-wide hover:bg-slate-800 transition"
            >
              Browse Courses
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{INJECTED_CSS}</style>

      <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-800 font-sans">
      <DashboardNavbar mobileTitle="Course Overview" />

      <main className="flex-1 w-full px-5 sm:px-8 lg:px-14 py-12 lg:py-16 pt-24 lg:pt-14 max-w-7xl mx-auto flex flex-col gap-10 xl:gap-12">
        {successMsg && (
            <div
              className="co-animate flex items-center gap-3 px-5 py-3.5 rounded-2xl text-sm font-medium"
              style={{ background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0' }}
            >
              <CheckCircle size={16} />
              <span>{successMsg}</span>
              <button
                onClick={() => dispatch(clearSuccessMessage())}
                className="ml-auto opacity-50 hover:opacity-100 transition-opacity"
              >
                ✕
              </button>
            </div>
          )}

          {error && (
            <div
              className="co-animate flex items-center gap-3 px-5 py-3.5 rounded-2xl text-sm font-medium"
              style={{ background: '#FEF2F2', color: '#991B1B', border: '1px solid #FCA5A5' }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
              <button
                onClick={() => dispatch(clearError())}
                className="ml-auto opacity-50 hover:opacity-100 transition-opacity"
              >
                ✕
              </button>
            </div>
          )}

          <div
            className="co-animate relative overflow-hidden rounded-[2.5rem] border border-slate-200 bg-[#F8FAFC] shadow-[0_8px_30px_rgba(15,23,42,0.04)]"
            style={{
              background: heroGradient.bg,
            }}
          >
            <div
              className="absolute inset-y-0 right-0 w-[42%] pointer-events-none"
              style={{
                background: heroGradient.overlay,
              }}
            />

            <div className="relative z-10 p-8 lg:p-12">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div />
                <div className="flex items-center gap-2">
                  <span
                    className="co-tag inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-white leading-none"
                    style={{
                      background: headerBadgeCfg?.accent || '#334155',
                      boxShadow: '0 4px 14px rgba(15,23,42,0.12)',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block w-1.5 h-1.5 rounded-full bg-white"
                    />
                    {skill.category}
                  </span>
                  {isMastered && (
                    <span className="co-badge-mastered co-tag px-3 py-1.5 rounded-full text-white">
                      ✦ Mastered
                    </span>
                  )}
                </div>
              </div>

              <h1 className="text-5xl lg:text-6xl font-semibold leading-tight capitalize mb-3 tracking-tight text-slate-900">
                {skill.name}
              </h1>

              <p className="text-xl max-w-2xl mb-9 text-slate-500 font-medium">
                {skill.description}
              </p>

              <div className="pt-7 border-t border-slate-200 flex flex-wrap">
                {[
                  totalModules > 0 && { icon: <Layers size={13} />, value: totalModules, label: 'Modules' },
                  { icon: <BarChart2 size={13} />, value: totalTopics, label: 'Topics' },
                  { icon: <Clock size={13} />, value: `${totalHours}h`, label: 'Duration' },
                  { icon: <GraduationCap size={13} />, value: 3, label: 'Levels' },
                ]
                  .filter(Boolean)
                  .map((stat, i, arr) => (
                    <div
                      key={i}
                      className="px-7 py-2 min-w-[150px]"
                      style={{ borderRight: i !== arr.length - 1 ? '1px solid #E2E8F0' : 'none' }}
                    >
                      <span className="text-5xl font-light tracking-tight text-slate-800 block leading-none mb-2">
                        {stat.value}
                      </span>
                      <span className="flex items-center gap-1.5 co-tag text-slate-500">
                        {stat.icon}
                        {stat.label}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 px-1">
            <span className="co-tag text-slate-500">Learning Path</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-32">
          {levels.map((level, index) => {
            const status = getLevelStatus(level.name);
            const progress = getLevelProgress(level.name);
            const cfg = LEVEL_CONFIG[level.name];
            const isLocked = !status.isUnlocked;

            return (
              <div
                key={level.name}
                className={`co-card co-animate co-s${index + 1} ${isLocked ? 'co-locked' : ''} relative flex flex-col rounded-[2rem] overflow-hidden`}
                style={{
                  background: isLocked ? '#F8FAFC' : '#FFFFFF',
                  border: `1px solid ${isLocked ? '#E2E8F0' : '#E2E8F0'}`,
                  opacity: isLocked ? 0.78 : 1,
                  boxShadow: isLocked ? 'none' : '0 2px 16px rgba(15,23,42,0.06)',
                }}
                onMouseEnter={(e) => {
                  if (!isLocked) e.currentTarget.style.boxShadow = `0 24px 60px -12px ${cfg.hoverShadow}`;
                }}
                onMouseLeave={(e) => {
                  if (!isLocked) e.currentTarget.style.boxShadow = '0 2px 16px rgba(15,23,42,0.06)';
                }}
              >
                <div
                  style={{
                    height: '3px',
                    background: isLocked
                      ? '#CBD5E1'
                      : status.isCompleted || status.isEnrolled
                        ? cfg.accent
                        : 'transparent',
                    transition: 'background 0.4s',
                  }}
                />

                <div className="flex flex-col flex-1 p-8">
                  <div className="flex items-start justify-between mb-8">
                    <div>
                      <span
                        className="font-semibold leading-none"
                        style={{
                          fontSize: 72,
                          letterSpacing: '-0.04em',
                          color: isLocked ? '#94A3B8' : cfg.accent,
                          lineHeight: 1,
                        }}
                      >
                        {cfg.roman}
                      </span>
                      <p className="co-tag mt-1.5" style={{ color: isLocked ? '#94A3B8' : cfg.accentText }}>
                        {cfg.label}
                      </p>
                    </div>

                    <div>
                      {status.isCompleted ? (
                        <span
                          className="flex items-center gap-1.5 co-tag px-3 py-1.5 rounded-full"
                          style={{ background: cfg.accentLight, color: cfg.accentText }}
                        >
                          <CheckCircle size={11} /> Completed
                        </span>
                      ) : status.isEnrolled ? (
                        <span
                          className="flex items-center gap-1.5 co-tag px-3 py-1.5 rounded-full"
                          style={{ background: cfg.accentLight, color: cfg.accentText }}
                        >
                          <Activity size={11} /> In Progress
                        </span>
                      ) : isLocked ? (
                        <span
                          className="flex items-center gap-1.5 co-tag px-3 py-1.5 rounded-full"
                          style={{ background: '#E2E8F0', color: '#64748B' }}
                        >
                          <Lock size={11} /> Locked
                        </span>
                      ) : (
                        <span
                          className="flex items-center gap-1.5 co-tag px-3 py-1.5 rounded-full"
                          style={{ background: cfg.accentLight, color: cfg.accentText }}
                        >
                          Available
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 flex-1">
                    <h3 className="text-2xl font-semibold leading-snug tracking-tight" style={{ color: isLocked ? '#64748B' : '#0F172A' }}>
                      {level.title}
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: isLocked ? '#94A3B8' : '#64748B' }}>
                      {level.description ||
                        'Build a solid understanding of core concepts and begin applying them in context.'}
                    </p>

                    {!isLocked && level.learningObjectives?.length > 0 && (
                      <div className="pt-3">
                        <button
                          onClick={() =>
                            setObjectivesExpanded((prev) => ({
                              ...prev,
                              [level.name]: !prev[level.name],
                            }))
                          }
                          className="flex items-center gap-2 text-xs font-semibold transition-colors"
                          style={{ color: cfg.accentText }}
                          type="button"
                          aria-expanded={!!objectivesExpanded[level.name]}
                        >
                          <ChevronDown
                            size={14}
                            style={{
                              transform: objectivesExpanded[level.name] ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 0.3s ease',
                            }}
                          />
                          {objectivesExpanded[level.name] ? 'Hide objectives' : 'View learning objectives'}
                        </button>

                        {objectivesExpanded[level.name] && (
                          <ul className="mt-3 space-y-2 co-animate">
                            {level.learningObjectives.slice(0, 5).map((obj, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2.5 text-xs leading-relaxed p-3 rounded-xl"
                                style={{ background: cfg.accentLight, color: cfg.accentText }}
                              >
                                <span
                                  style={{
                                    width: 5,
                                    height: 5,
                                    borderRadius: '50%',
                                    background: cfg.accent,
                                    marginTop: 5,
                                    flexShrink: 0,
                                  }}
                                />
                                {obj}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-8 mt-8 border-t flex flex-col gap-5" style={{ borderColor: '#E2E8F0' }}>
                    {status.isEnrolled && !status.isCompleted ? (
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs text-slate-500">
                          <span className="font-semibold">Progress</span>
                          <span style={{ color: cfg.accentText }} className="font-bold">
                            {progress.percentage}%
                          </span>
                        </div>
                        <div style={{ height: 5, background: cfg.progressTrack, borderRadius: 999, overflow: 'hidden' }}>
                          <div
                            className="co-progress"
                            style={{
                              height: '100%',
                              width: `${progress.percentage}%`,
                              background: cfg.accent,
                              borderRadius: 999,
                            }}
                          />
                        </div>
                        <p className="text-xs text-slate-400">
                          {progress.completed} of {progress.total} topics complete
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs text-slate-500">
                          <BookOpen size={13} />
                          {level.modules > 0 ? `${level.modules} modules` : `${level.topics} topics`}
                        </span>
                        {level.estimatedHours > 0 && (
                          <span className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Clock size={13} /> ~{level.estimatedHours}h
                          </span>
                        )}
                      </div>
                    )}

                    {isLocked ? (
                      <button
                        disabled
                        className="w-full py-3.5 rounded-xl text-xs font-semibold cursor-not-allowed co-tag"
                        style={{ background: '#E2E8F0', color: '#94A3B8' }}
                      >
                        Complete previous level to unlock
                      </button>
                    ) : status.isCompleted ? (
                      <button
                        onClick={() => handleContinueLevel(level.name)}
                        className="co-btn w-full py-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 co-tag"
                        style={{
                          background: cfg.accentLight,
                          color: cfg.accentText,
                          border: `1px solid ${cfg.accentMid}`,
                        }}
                      >
                        Review material <ArrowRight size={13} />
                      </button>
                    ) : status.isEnrolled ? (
                      <button
                        onClick={() => handleContinueLevel(level.name)}
                        className="co-btn w-full py-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 text-white co-tag"
                        style={{ background: cfg.accent }}
                      >
                        Continue learning <ArrowRight size={13} />
                      </button>
                    ) : (
                      <button
                        onClick={() => handleEnrollInLevel(level.name)}
                        disabled={loading}
                        className="co-btn w-full py-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 text-white co-tag"
                        style={{ background: '#0F172A', opacity: loading ? 0.6 : 1 }}
                      >
                        {loading ? 'Enrolling...' : 'Start this level'}
                        {!loading && <ArrowRight size={13} />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          </div>
      </main>
      </div>
    </>
  );
};

export const CourseOverviewSkeleton = () => (
  <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 font-sans">
    <DashboardNavbar mobileTitle="Course Overview" />
    <main className="flex-1 w-full px-5 sm:px-8 lg:px-14 py-12 lg:py-16 pt-24 lg:pt-14 max-w-7xl mx-auto flex flex-col gap-10">
      <div className="rounded-[2.5rem] p-8 lg:p-12 animate-pulse border border-slate-200" style={{ background: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 52%, #E2E8F0 100%)' }}>
        <div className="h-4 w-20 mb-6 rounded bg-slate-200" />
        <div className="h-12 lg:h-16 w-2/3 mb-4 rounded bg-slate-300/60" />
        <div className="h-4 w-full max-w-xl mb-2 rounded bg-slate-200/80" />
        <div className="h-4 w-5/6 max-w-lg mb-10 rounded bg-slate-200/80" />
        <div className="flex gap-px rounded-2xl overflow-hidden bg-slate-200/40 border border-slate-200/50">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex-1 py-5 px-6 bg-white/50">
              <div className="h-8 w-10 mb-2 rounded bg-slate-200" />
              <div className="h-3 w-16 rounded bg-slate-200/80" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-4 px-1">
        <div className="h-3 w-24 rounded bg-slate-300 animate-pulse" />
        <div className="flex-1 h-px bg-slate-200" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-32">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-[2rem] overflow-hidden border border-slate-200 bg-white animate-pulse">
            <div className="h-[3px] bg-slate-200" />
            <div className="p-8">
              <div className="flex justify-between mb-8">
                <div>
                  <div className="h-16 w-10 mb-1 rounded bg-slate-200" />
                  <div className="h-3 w-20 mt-2 rounded bg-slate-200" />
                </div>
                <div className="h-6 w-20 rounded-full bg-slate-200" />
              </div>
              <div className="h-7 w-3/4 mb-3 rounded bg-slate-200" />
              <div className="h-4 w-full mb-2 rounded bg-slate-100" />
              <div className="h-4 w-5/6 mb-6 rounded bg-slate-100" />
              <div className="h-px bg-slate-200 my-8" />
              <div className="flex justify-between mb-5">
                <div className="h-3 w-20 rounded bg-slate-200" />
                <div className="h-3 w-12 rounded bg-slate-200" />
              </div>
              <div className="h-12 w-full rounded-xl bg-slate-200" />
            </div>
          </div>
        ))}
      </div>
    </main>
  </div>
);

export default CourseOverview;
