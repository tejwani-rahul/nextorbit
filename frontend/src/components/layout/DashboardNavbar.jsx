import { useId, useState } from 'react';
import {
  Gauge,
  GraduationCap,
  Briefcase,
  Award,
  MessagesSquare,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  TrendingUp,
  Map,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import MyUserMenu from '../dashboard/MyUserMenu';
import { selectRoadmapGeneration, dismissRoadmapGeneration } from '../../features/career-roadmap/store/careerRoadmapSlice';
import { selectSkillGeneration, dismissSkillGeneration } from '../../features/skill-learning/store/skillsSlice';

/** gray-900 tile + nested Cs same direction (both bulge left); node on outer bottom tip. */
const NextOrbitLogo = ({ size = 'md', className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const gArc = `no-arc-${uid}`;
  const frame = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';

  return (
    <div
      className={`relative shrink-0 select-none ${frame} ${className}`}
      aria-hidden
    >
      <svg
        className="relative h-full w-full rounded-[10px]"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gArc} x1="8" y1="10" x2="24" y2="28" gradientUnits="userSpaceOnUse">
            <stop stopColor="#f9fafb" stopOpacity="1" />
            <stop offset="1" stopColor="#d1d5db" stopOpacity="1" />
          </linearGradient>
        </defs>
        <rect
          x="0"
          y="0"
          width="40"
          height="40"
          rx="10"
          fill="#111827"
        />
        {/* Inner C */}
        <path
          d="M 20 13.5 A 6.5 6.5 0 0 0 13.5 20 A 6.5 6.5 0 0 0 20 26.5"
          stroke="white"
          strokeOpacity="0.15"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Outer C */}
        <path
          d="M 20 11 A 9 9 0 0 0 11 20 A 9 9 0 0 0 20 29"
          stroke={`url(#${gArc})`}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    </div>
  );
};

const BrandWordmark = ({ variant = 'default' }) => {
  const nameDesktop = (
    <span className="inline-flex min-w-0 items-baseline gap-0 whitespace-nowrap">
      <span className="text-xl font-medium tracking-tight text-slate-400">Next</span>
      <span className="text-xl font-bold tracking-tight text-slate-900">Orbit</span>
    </span>
  );

  const nameMobile = (
    <span className="inline-flex min-w-0 items-baseline gap-0 whitespace-nowrap">
      <span className="text-lg font-medium tracking-tight text-slate-400">Next</span>
      <span className="text-lg font-bold tracking-tight text-slate-900">Orbit</span>
    </span>
  );

  const containerClass = "flex items-center gap-2 group cursor-pointer";

  if (variant === 'mobile') {
    return (
      <div className={containerClass}>
        <div className="relative">
          <NextOrbitLogo size="sm" />
          <div className="absolute -inset-1 bg-gray-900/5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
        <div className="min-w-0 flex items-center h-8">
          {nameMobile}
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <div className="relative">
        <NextOrbitLogo size="md" />
        <div className="absolute -inset-1 bg-gray-900/5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <div className="min-w-0 flex items-center h-9">
        {nameDesktop}
      </div>
    </div>
  );
};

const navItems = [
  { label: 'Dashboard', icon: Gauge, to: '/dashboard' },
  { label: 'Skill Learning', icon: GraduationCap, to: '/skills' },
  { label: 'Career Counseling', icon: Briefcase, to: '/career-counseling' },
  { label: 'Career Roadmaps', icon: Map, to: '/career-roadmap' },
  { label: 'Progress', icon: TrendingUp, to: '/progress' },
  { label: 'Certificates', icon: Award, to: '/certificates' },
  { label: 'Forum', icon: MessagesSquare, to: '/forum' },
  { label: 'Settings', icon: Settings, to: '/settings' },
];

const getGenerationPhaseLabel = (phase) => {
  switch (phase) {
    case 'architect':
      return 'Phase 1: Architecture';
    case 'builder':
      return 'Phase 2: Curriculum';
    case 'integration':
      return 'Phase 3: Integration';
    case 'complete':
      return 'Status: Complete';
    case 'starting':
      return 'Status: Initializing';
    default:
      return 'Generating Roadmap';
  }
};

const getGenerationProgressPercent = (progress) => {
  if (!progress || progress.phase !== 'builder') return null;
  if (!progress.total || progress.total <= 0) return null;
  return Math.round((progress.current / progress.total) * 100);
};

const getSkillGenerationBadge = (phase) => {
  switch (phase) {
    case 'publishing':
      return 'PUBLISH';
    case 'analyzing':
      return 'ANALYZE';
    default:
      return 'AI';
  }
};

const DashboardNavbar = ({ mobileTitle, mobileCenterContent = null, mobileActions = null }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const roadmapGeneration = useSelector(selectRoadmapGeneration);
  const skillGeneration = useSelector(selectSkillGeneration);

  // Determine if user is currently on the generation page
  const isOnRoadmapGenerationPage = location.pathname === '/career-roadmap/create';
  const isOnSkillGenerationPage = location.pathname === '/skills';

  // Roadmap generation visibility:
  // - Active generation: ALWAYS show in navbar (user can see progress and navigate away)
  // - Terminal states (completed/failed): show ONLY when user is NOT on the generation page
  const roadmapGenStatus = roadmapGeneration?.status || 'idle';
  const isRoadmapActive = roadmapGenStatus !== 'idle';
  const isRoadmapGenerating = roadmapGenStatus === 'generating';
  const isRoadmapCompleted = roadmapGenStatus === 'completed';
  const isRoadmapFailed = roadmapGenStatus === 'failed';
  const showRoadmapInNavbar = isRoadmapGenerating || ((isRoadmapCompleted || isRoadmapFailed) && !isOnRoadmapGenerationPage);

  // Skill generation visibility: same logic as roadmap
  const skillGenStatus = skillGeneration?.status || 'idle';
  const isSkillActive = skillGenStatus !== 'idle';
  const isSkillGenerating = skillGenStatus === 'generating';
  const isSkillCompleted = skillGenStatus === 'completed';
  const isSkillFailed = skillGenStatus === 'failed';
  const showSkillInNavbar = isSkillGenerating || ((isSkillCompleted || isSkillFailed) && !isOnSkillGenerationPage);

  const progressPercent = (isRoadmapGenerating && roadmapGeneration?.progress)
    ? getGenerationProgressPercent(roadmapGeneration.progress)
    : null;
  const phaseLabel = (isRoadmapGenerating && roadmapGeneration?.progress)
    ? getGenerationPhaseLabel(roadmapGeneration.progress?.phase)
    : '';
  const progressLabel = (isRoadmapGenerating && roadmapGeneration?.progress)
    ? (roadmapGeneration.progress?.tool || roadmapGeneration.progress?.message || phaseLabel)
    : '';
  const careerLabel = isRoadmapActive
    ? (roadmapGeneration.careerName || 'Career Roadmap')
    : '';

  const skillLabel = isSkillActive
    ? (skillGeneration.skillName || 'Skill Learning')
    : '';
  const skillProgressLabel = isSkillGenerating
    ? (skillGeneration.message || skillGeneration.phase || 'Generating skill path...')
    : '';
  const skillBadge = isSkillGenerating
    ? getSkillGenerationBadge(skillGeneration.phase)
    : '';

  // Compute where clicking the navbar card navigates the user.
  // - Generating: takes them to the generation page so they can see live progress
  // - Completed (user was away): takes them directly to the result
  // - Failed: takes them back to the generation page to see the error
  const roadmapNavTarget = isRoadmapGenerating || isRoadmapFailed
    ? '/career-roadmap/create'
    : (roadmapGeneration?.enrollmentId
        ? `/career-roadmap/${roadmapGeneration.enrollmentId}`
        : '/career-roadmap/create');

  const skillNavTarget = isSkillGenerating || isSkillFailed
    ? '/skills'
    : (skillGeneration?.targetUrl || '/skills');

  const toggleCollapse = () => setIsCollapsed(!isCollapsed);
  const toggleMobile = () => setIsMobileOpen(!isMobileOpen);
  const handleTrackingNavigate = (path) => {
    navigate(path);
    setIsMobileOpen(false);
  };
  const handleDismissRoadmap = (e) => {
    e.stopPropagation();
    dispatch(dismissRoadmapGeneration());
  };
  const handleDismissSkill = (e) => {
    e.stopPropagation();
    dispatch(dismissSkillGeneration());
  };

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 backdrop-blur-xl border-b border-white/20 px-4 py-3">
        <div className="flex items-center justify-between">
          {/* Mobile Menu Button */}
          <button
            onClick={toggleMobile}
            className="p-2 flex items-center justify-center text-gray-900 hover:text-gray-700 transition"
            aria-label="Toggle menu"
          >
            {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Mobile Center Content */}
          <div className="flex-1 flex justify-center px-4 relative">
            {mobileCenterContent ? (
              mobileCenterContent
            ) : mobileTitle ? (
              <h1 className="text-lg font-semibold text-gray-900 truncate">{mobileTitle}</h1>
            ) : (
              <div className="flex min-w-0 justify-center">
                <BrandWordmark variant="mobile" />
              </div>
            )}
          </div>

          {/* Mobile Actions or Empty Space */}
          <div className="flex-shrink-0 min-w-[40px] flex justify-end">
            {mobileActions ? (
              <div className="flex items-center gap-2">
                {mobileActions}
              </div>
            ) : null}
          </div>
        </div>

        {(showRoadmapInNavbar || showSkillInNavbar) && (
          <div className="mt-2 space-y-2">
            {showRoadmapInNavbar && (
              <button
                type="button"
                onClick={() => handleTrackingNavigate(roadmapNavTarget)}
                className={`w-full rounded-xl border px-3 py-2 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 ${
                  isRoadmapFailed
                    ? 'border-red-200 bg-red-50/90 hover:bg-red-50 focus-visible:ring-red-300'
                    : isRoadmapCompleted
                      ? 'border-emerald-200 bg-emerald-50/90 hover:bg-emerald-50 focus-visible:ring-emerald-300'
                      : 'border-indigo-100 bg-white/90 hover:bg-white focus-visible:ring-indigo-300'
                }`}
                aria-label="View roadmap generation"
              >
                <div className={`flex items-center justify-between text-[10px] font-medium mb-1.5 ${
                  isRoadmapFailed ? 'text-red-900' : isRoadmapCompleted ? 'text-emerald-900' : 'text-indigo-900'
                }`}>
                  <span className="truncate">{careerLabel}</span>
                  {isRoadmapFailed ? (
                    <span className="flex items-center gap-1 bg-red-100 text-red-700 px-1.5 rounded font-bold">
                      <AlertTriangle className="w-3 h-3" /> FAILED
                    </span>
                  ) : isRoadmapCompleted ? (
                    <span className="flex items-center gap-1 bg-emerald-100 text-emerald-700 px-1.5 rounded font-bold">
                      <CheckCircle2 className="w-3 h-3" /> DONE
                    </span>
                  ) : (
                    <span className="tabular-nums font-bold bg-indigo-100 text-indigo-700 px-1.5 rounded">
                      {progressPercent != null ? `${progressPercent}%` : '...'}
                    </span>
                  )}
                </div>
                {isRoadmapGenerating && (
                  <div className="h-1 w-full rounded-full bg-indigo-100 overflow-hidden">
                    {progressPercent != null ? (
                      <div
                        className="h-full bg-indigo-600 transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    ) : (
                      <div className="h-full w-1/3 bg-indigo-500 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]" />
                    )}
                  </div>
                )}
                {isRoadmapFailed && (
                  <div className="h-1 w-full rounded-full bg-red-200" />
                )}
                {isRoadmapCompleted && (
                  <div className="h-1 w-full rounded-full bg-emerald-400" />
                )}
              </button>
            )}
            {showSkillInNavbar && (
              <button
                type="button"
                onClick={() => handleTrackingNavigate(skillNavTarget)}
                className={`w-full rounded-xl border px-3 py-2 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 ${
                  isSkillFailed
                    ? 'border-red-200 bg-red-50/90 hover:bg-red-50 focus-visible:ring-red-300'
                    : isSkillCompleted
                      ? 'border-emerald-200 bg-emerald-50/90 hover:bg-emerald-50 focus-visible:ring-emerald-300'
                      : 'border-emerald-100 bg-white/90 hover:bg-white focus-visible:ring-emerald-300'
                }`}
                aria-label="View skill generation"
              >
                <div className={`flex items-center justify-between text-[10px] font-medium mb-1.5 ${
                  isSkillFailed ? 'text-red-900' : isSkillCompleted ? 'text-emerald-900' : 'text-emerald-900'
                }`}>
                  <span className="truncate">{skillLabel}</span>
                  {isSkillFailed ? (
                    <span className="flex items-center gap-1 bg-red-100 text-red-700 px-1.5 rounded font-bold">
                      <AlertTriangle className="w-3 h-3" /> FAILED
                    </span>
                  ) : isSkillCompleted ? (
                    <span className="flex items-center gap-1 bg-emerald-100 text-emerald-700 px-1.5 rounded font-bold">
                      <CheckCircle2 className="w-3 h-3" /> DONE
                    </span>
                  ) : (
                    <span className="tabular-nums font-bold bg-emerald-100 text-emerald-700 px-1.5 rounded">
                      {skillBadge}
                    </span>
                  )}
                </div>
                {isSkillGenerating && (
                  <>
                    <div className="h-1 w-full rounded-full bg-emerald-100 overflow-hidden">
                      <div className="h-full w-1/3 bg-emerald-500 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]" />
                    </div>
                    <div className="mt-1 text-[10px] text-emerald-700 truncate">
                      {skillProgressLabel}
                    </div>
                  </>
                )}
                {isSkillFailed && (
                  <div className="h-1 w-full rounded-full bg-red-200" />
                )}
                {isSkillCompleted && (
                  <div className="h-1 w-full rounded-full bg-emerald-400" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-30"
          onClick={toggleMobile}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 top-0 left-0 z-40
          bg-white/80 backdrop-blur-lg border-r border-slate-100 h-screen
          flex flex-col pt-10 pb-2 transition-all duration-300 ease-in-out overflow-y-auto
          ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          w-64
        `}
      >
        {/* Header with Toggle Button */}
        <div className={`mb-10 px-6 ${isCollapsed ? 'lg:px-4' : ''}`}>
          {/* Expanded View - Logo with Collapse Button */}
          {!isCollapsed && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 pr-1">
                <BrandWordmark />
              </div>

              {/* Collapse Button - Desktop: Collapse sidebar, Mobile: Close menu */}
              <button
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    toggleMobile();
                  } else {
                    toggleCollapse();
                  }
                }}
                className="flex items-center justify-center p-2 rounded-lg border border-slate-200 hover:bg-slate-100 transition lg:hidden"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Desktop Collapse Button */}
              <button
                onClick={toggleCollapse}
                className="hidden lg:flex shrink-0 items-center w-10 h-10 justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-700"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Collapsed View - Logo becomes Button on Hover */}
          {isCollapsed && (
            <div className="hidden lg:flex justify-center">
              <div className="group relative h-10 w-10">
                <div className="transition-opacity duration-200 group-hover:opacity-0">
                  <NextOrbitLogo size="md" />
                </div>

                <button
                  onClick={toggleCollapse}
                  type="button"
                  className="absolute inset-0 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 opacity-0 shadow-sm transition-opacity duration-200 hover:bg-slate-50 hover:text-slate-700 group-hover:opacity-100"
                  aria-label="Expand sidebar"
                >
                  <PanelLeftOpen className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className={`flex-1 space-y-2 px-6 ${isCollapsed ? 'lg:px-2' : ''}`}>
          {navItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.to}
              onClick={() => setIsMobileOpen(false)}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-2xl px-3 py-2 transition',
                  'text-sm font-medium',
                  isActive
                    ? 'bg-gray-900 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-slate-100 hover:text-gray-900',
                  isCollapsed ? 'lg:justify-center lg:px-2' : '',
                ].join(' ')
              }
              title={isCollapsed ? item.label : ''}
            >
              <item.icon className={`w-4 h-4 ${isCollapsed ? 'lg:w-5 lg:h-5' : ''}`} />
              <span className={isCollapsed ? 'lg:hidden' : ''}>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {(showRoadmapInNavbar || showSkillInNavbar) && (
          <div className={`px-6 pb-2 ${isCollapsed ? 'lg:px-2' : ''}`}>
            {isCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                {showRoadmapInNavbar && (
                  <button
                    type="button"
                    onClick={() => handleTrackingNavigate(roadmapNavTarget)}
                    className={`flex items-center justify-center p-2 rounded-2xl border ${
                      isRoadmapFailed
                        ? 'bg-red-50 border-red-200'
                        : isRoadmapCompleted
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-indigo-50 border-indigo-100'
                    }`}
                    aria-label={isRoadmapFailed ? 'Roadmap generation failed' : isRoadmapCompleted ? 'Roadmap generation complete' : 'Roadmap generation in progress'}
                  >
                    {isRoadmapFailed ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600 flex-shrink-0" />
                    ) : isRoadmapCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-indigo-600 flex-shrink-0 animate-pulse" />
                    )}
                  </button>
                )}
                {showSkillInNavbar && (
                  <button
                    type="button"
                    onClick={() => handleTrackingNavigate(skillNavTarget)}
                    className={`flex items-center justify-center p-2 rounded-2xl border ${
                      isSkillFailed
                        ? 'bg-red-50 border-red-200'
                        : isSkillCompleted
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-emerald-50 border-emerald-100'
                    }`}
                    aria-label={isSkillFailed ? 'Skill generation failed' : isSkillCompleted ? 'Skill generation complete' : 'Skill generation in progress'}
                  >
                    {isSkillFailed ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600 flex-shrink-0" />
                    ) : isSkillCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-emerald-600 flex-shrink-0 animate-pulse" />
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {showRoadmapInNavbar && (
                  <button
                    type="button"
                    onClick={() => handleTrackingNavigate(roadmapNavTarget)}
                    className={`w-full rounded-2xl border px-3 py-2.5 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 ${
                      isRoadmapFailed
                        ? 'border-red-200 bg-red-50/50 hover:bg-red-50 focus-visible:ring-red-300'
                        : isRoadmapCompleted
                          ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 focus-visible:ring-emerald-300'
                          : 'border-indigo-100 bg-indigo-50/50 hover:bg-indigo-50 focus-visible:ring-indigo-300'
                    }`}
                    aria-label="View roadmap generation"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`text-xs font-semibold truncate ${
                        isRoadmapFailed ? 'text-red-900' : isRoadmapCompleted ? 'text-emerald-900' : 'text-indigo-900'
                      }`}>
                        {careerLabel}
                      </span>
                      {isRoadmapFailed ? (
                        <span className="text-[10px] font-bold text-red-700 bg-red-100/60 px-1.5 py-0.5 rounded-md flex items-center gap-1 flex-shrink-0">
                          <AlertTriangle className="w-3 h-3" /> FAILED
                        </span>
                      ) : isRoadmapCompleted ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/60 px-1.5 py-0.5 rounded-md flex items-center gap-1 flex-shrink-0">
                          <CheckCircle2 className="w-3 h-3" /> DONE
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-indigo-700 tabular-nums bg-indigo-100/50 px-1.5 py-0.5 rounded-md flex-shrink-0">
                          {progressPercent != null ? `${progressPercent}%` : '...'}
                        </span>
                      )}
                    </div>

                    {isRoadmapGenerating && (
                      <div className="h-1.5 w-full rounded-full bg-indigo-200/50 overflow-hidden mb-1.5">
                        {progressPercent != null ? (
                          <div
                            className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                            style={{ width: `${progressPercent}%` }}
                          />
                        ) : (
                          <div className="h-full w-1/3 bg-indigo-500 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]" />
                        )}
                      </div>
                    )}
                    {isRoadmapFailed && (
                      <div className="h-1.5 w-full rounded-full bg-red-200 mb-1.5" />
                    )}
                    {isRoadmapCompleted && (
                      <div className="h-1.5 w-full rounded-full bg-emerald-400 mb-1.5" />
                    )}

                    <div className={`text-[10px] font-medium truncate flex items-center justify-between ${
                      isRoadmapFailed ? 'text-red-600/80' : isRoadmapCompleted ? 'text-emerald-600/80' : 'text-indigo-600/80'
                    }`}>
                      <span>
                        {isRoadmapFailed
                          ? 'Click to view error details'
                          : isRoadmapCompleted
                            ? 'Click to view your roadmap'
                            : (progressLabel || phaseLabel || 'Generating roadmap...')
                        }
                      </span>
                      {(isRoadmapFailed || isRoadmapCompleted) && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={handleDismissRoadmap}
                          onKeyDown={(e) => e.key === 'Enter' && handleDismissRoadmap(e)}
                          className="ml-1 text-[10px] underline opacity-60 hover:opacity-100 cursor-pointer flex-shrink-0"
                        >
                          dismiss
                        </span>
                      )}
                    </div>
                  </button>
                )}
                {showSkillInNavbar && (
                  <button
                    type="button"
                    onClick={() => handleTrackingNavigate(skillNavTarget)}
                    className={`w-full rounded-2xl border px-3 py-2.5 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 ${
                      isSkillFailed
                        ? 'border-red-200 bg-red-50/50 hover:bg-red-50 focus-visible:ring-red-300'
                        : isSkillCompleted
                          ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 focus-visible:ring-emerald-300'
                          : 'border-emerald-100 bg-emerald-50/50 hover:bg-emerald-50 focus-visible:ring-emerald-300'
                    }`}
                    aria-label="View skill generation"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`text-xs font-semibold truncate ${
                        isSkillFailed ? 'text-red-900' : isSkillCompleted ? 'text-emerald-900' : 'text-emerald-900'
                      }`}>
                        {skillLabel}
                      </span>
                      {isSkillFailed ? (
                        <span className="text-[10px] font-bold text-red-700 bg-red-100/60 px-1.5 py-0.5 rounded-md flex items-center gap-1 flex-shrink-0">
                          <AlertTriangle className="w-3 h-3" /> FAILED
                        </span>
                      ) : isSkillCompleted ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/60 px-1.5 py-0.5 rounded-md flex items-center gap-1 flex-shrink-0">
                          <CheckCircle2 className="w-3 h-3" /> DONE
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-700 tabular-nums bg-emerald-100/60 px-1.5 py-0.5 rounded-md flex-shrink-0">
                          {skillBadge}
                        </span>
                      )}
                    </div>

                    {isSkillGenerating && (
                      <>
                        <div className="h-1.5 w-full rounded-full bg-emerald-200/50 overflow-hidden mb-1.5">
                          <div className="h-full w-1/3 bg-emerald-500 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]" />
                        </div>
                        <div className="text-[10px] font-medium text-emerald-700/80 truncate">
                          {skillProgressLabel}
                        </div>
                      </>
                    )}
                    {isSkillFailed && (
                      <div className="h-1.5 w-full rounded-full bg-red-200 mb-1.5" />
                    )}
                    {isSkillCompleted && (
                      <div className="h-1.5 w-full rounded-full bg-emerald-400 mb-1.5" />
                    )}

                    <div className={`text-[10px] font-medium truncate flex items-center justify-between ${
                      isSkillFailed ? 'text-red-600/80' : isSkillCompleted ? 'text-emerald-600/80' : 'text-emerald-700/80'
                    }`}>
                      {(isSkillFailed || isSkillCompleted) && (
                        <>
                          <span>
                            {isSkillFailed ? 'Click to view error details' : 'Click to view your result'}
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={handleDismissSkill}
                            onKeyDown={(e) => e.key === 'Enter' && handleDismissSkill(e)}
                            className="ml-1 text-[10px] underline opacity-60 hover:opacity-100 cursor-pointer flex-shrink-0"
                          >
                            dismiss
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* User Profile - Custom Menu */}
        <div className={`mt-auto px-6 pt-2 pb-2 border-t border-slate-200 ${isCollapsed ? 'lg:px-2' : ''}`}>
          <MyUserMenu isCollapsed={isCollapsed} />
        </div>
      </aside>

      {/* Desktop spacer keeps layout intact while sidebar is fixed */}
      <div
        className={`hidden lg:block shrink-0 ${isCollapsed ? 'w-20' : 'w-64'}`}
        aria-hidden="true"
      />
    </>
  );
};

export default DashboardNavbar;