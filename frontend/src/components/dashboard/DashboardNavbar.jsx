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
  Loader2,
  Sparkles,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import MyUserMenu from './MyUserMenu';
import { selectActiveGenerationsList, clearGeneration } from '../../store/slices/generationSlice';
import { useDispatch } from 'react-redux';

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
    <span className="inline-flex min-w-0 items-center gap-[1px] whitespace-nowrap">
      <span className="text-[22px] font-semibold tracking-tight text-slate-500">Next</span>
      <span className="text-[22px] font-extrabold tracking-tighter text-gray-950">Orbit</span>
    </span>
  );

  const nameMobile = (
    <span className="inline-flex min-w-0 items-center gap-[1px] whitespace-nowrap">
      <span className="text-[20px] font-semibold tracking-tight text-slate-500">Next</span>
      <span className="text-[20px] font-extrabold tracking-tighter text-indigo-950">Orbit</span>
    </span>
  );

  const containerClass = "flex items-center gap-2.5 group cursor-pointer";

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

const GENERATION_TYPE_META = {
  'career-config': { label: 'Career Config', icon: Briefcase, color: 'indigo' },
  'career-roadmap': { label: 'Career Roadmap', icon: Map, color: 'violet' },
  'skill-learning': { label: 'Skill Learning', icon: GraduationCap, color: 'emerald' },
};

/** Active generation indicator pill — shown in sidebar and mobile header */
const GenerationIndicator = ({ generations, isCollapsed, onNavigate }) => {
  if (!generations || generations.length === 0) return null;

  return (
    <div className={`px-2 ${isCollapsed ? 'lg:px-1' : ''}`}>
      <div className={`mb-1 ${isCollapsed ? 'lg:hidden' : ''}`}>
        <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
          Generating
        </p>
      </div>
      <div className="space-y-1.5">
        {generations.map((gen) => {
          const meta = GENERATION_TYPE_META[gen.type] || GENERATION_TYPE_META['career-config'];
          const IconComp = meta.icon;
          const isError = gen.status === 'error';
          const isComplete = gen.status === 'complete';

          const colorMap = {
            indigo: { bg: 'bg-indigo-50', border: 'border-indigo-200', text: 'text-indigo-700', dot: 'bg-indigo-500', glow: 'shadow-indigo-500/40' },
            violet: { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-700', dot: 'bg-violet-500', glow: 'shadow-violet-500/40' },
            emerald: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', dot: 'bg-emerald-500', glow: 'shadow-emerald-500/40' },
          };
          const colors = colorMap[meta.color] || colorMap.indigo;

          return (
            <button
              key={gen.id}
              onClick={() => onNavigate(gen)}
              className={`w-full group flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition-all duration-200 cursor-pointer border ${
                isError
                  ? 'bg-red-50 border-red-200 hover:bg-red-100'
                  : isComplete
                    ? 'bg-green-50 border-green-200 hover:bg-green-100'
                    : `${colors.bg} ${colors.border} hover:brightness-95`
              } ${isCollapsed ? 'lg:justify-center lg:px-2 lg:py-2' : ''}`}
              title={isCollapsed ? `${gen.label} — ${gen.status}` : ''}
            >
              {/* Status icon */}
              <div className={`relative shrink-0`}>
                {isError ? (
                  <IconComp className="w-4 h-4 text-red-500" />
                ) : isComplete ? (
                  <svg className="w-4 h-4 text-green-600" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <>
                    <Loader2 className={`w-4 h-4 ${colors.text} animate-spin`} />
                    {/* Pulsing glow dot */}
                    <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${colors.dot} animate-pulse shadow-lg ${colors.glow}`} />
                  </>
                )}
              </div>

              {/* Label + progress */}
              <div className={`min-w-0 flex-1 text-left ${isCollapsed ? 'lg:hidden' : ''}`}>
                <p className={`text-xs font-semibold truncate ${
                  isError ? 'text-red-700' : isComplete ? 'text-green-700' : colors.text
                }`}>
                  {gen.label || meta.label}
                </p>
                <p className="text-[10px] text-slate-500 truncate">
                  {isError
                    ? 'Failed — click to retry'
                    : isComplete
                      ? 'Ready — click to view'
                      : gen.progress?.message || 'In progress...'}
                </p>
              </div>

              {/* Arrow hint on hover */}
              <Sparkles className={`w-3 h-3 shrink-0 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity ${isCollapsed ? 'lg:hidden' : ''}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** Compact pill for mobile header */
const MobileGenerationBadge = ({ count, onClick }) => {
  if (!count) return null;
  return (
    <button
      onClick={onClick}
      className="relative flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50 border border-indigo-200 rounded-full text-indigo-700 hover:bg-indigo-100 transition-colors"
      title={`${count} active generation${count > 1 ? 's' : ''}`}
    >
      <Loader2 className="w-3.5 h-3.5 animate-spin" />
      <span className="text-xs font-bold">{count}</span>
      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse shadow-lg shadow-indigo-500/40" />
    </button>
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

const DashboardNavbar = ({ mobileTitle, mobileCenterContent = null, mobileActions = null }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const navigate = useNavigate();

  const activeGenerations = useSelector(selectActiveGenerationsList);
  const dispatch = useDispatch();

  const toggleCollapse = () => setIsCollapsed(!isCollapsed);
  const toggleMobile = () => setIsMobileOpen(!isMobileOpen);

  const handleGenerationClick = (gen) => {
    setIsMobileOpen(false);
    if (gen.status === 'complete') {
      if (gen.type === 'skill-learning' && gen.context?.skillId) {
        navigate(`/skills/${gen.context.skillId}`);
      } else if (gen.type === 'career-roadmap' && gen.context?.enrollmentId) {
        navigate(`/career-roadmap/${gen.context.enrollmentId}`);
      } else if (gen.type === 'career-config') {
        navigate(gen.route, { state: { restoreGeneration: gen } });
      } else {
        navigate(gen.route);
      }
      // Clear the generation from the tracker since the user clicked to view it
      dispatch(clearGeneration({ id: gen.id }));
    } else {
      navigate(gen.route);
    }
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

          {/* Mobile Actions + Generation Badge */}
          <div className="flex-shrink-0 min-w-[40px] flex items-center justify-end gap-2">
            <MobileGenerationBadge
              count={activeGenerations.length}
              onClick={() => {
                if (activeGenerations.length === 1) {
                  handleGenerationClick(activeGenerations[0].route);
                } else {
                  setIsMobileOpen(true); // Open sidebar to show all
                }
              }}
            />
            {mobileActions ? (
              <div className="flex items-center gap-2">
                {mobileActions}
              </div>
            ) : null}
          </div>
        </div>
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

        {/* Active Generations Panel — between nav and user menu */}
        {activeGenerations.length > 0 && (
          <div className={`px-4 py-3 mx-3 mb-2 bg-slate-50/80 rounded-2xl border border-slate-100 ${isCollapsed ? 'lg:mx-1 lg:px-1' : ''}`}>
            <GenerationIndicator
              generations={activeGenerations}
              isCollapsed={isCollapsed}
              onNavigate={handleGenerationClick}
            />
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