import { useId, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import MyUserMenu from '../dashboard/MyUserMenu';
import {
  useGenerationTracking,
  GenerationTrackerCard,
  GenerationTrackerDot,
} from './GenerationTracker';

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


const DashboardNavbar = ({ mobileTitle, mobileCenterContent = null, mobileActions = null }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setIsMobileOpen(false), []);
  const { roadmap, skill, hasAny } = useGenerationTracking(closeMobile);

  const toggleCollapse = () => setIsCollapsed(!isCollapsed);
  const toggleMobile = () => setIsMobileOpen(!isMobileOpen);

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

        {/* Mobile generation trackers */}
        {hasAny && (
          <div className="mt-2 space-y-2">
            {roadmap.show && (
              <GenerationTrackerCard tracker={roadmap} colorScheme="indigo" variant="mobile" />
            )}
            {skill.show && (
              <GenerationTrackerCard tracker={skill} colorScheme="emerald" variant="mobile" />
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

        {/* Generation Trackers — sidebar section */}
        {hasAny && (
          <div className={`px-6 pb-2 ${isCollapsed ? 'lg:px-2' : ''}`}>
            {isCollapsed ? (
              /* Collapsed sidebar: icon dots only */
              <div className="flex flex-col items-center gap-2">
                {roadmap.show && (
                  <GenerationTrackerDot
                    tracker={roadmap}
                    colorScheme="indigo"
                    ariaLabel={
                      roadmap.isFailed
                        ? 'Roadmap generation failed'
                        : roadmap.isCompleted
                        ? 'Roadmap ready'
                        : 'Roadmap generation in progress'
                    }
                  />
                )}
                {skill.show && (
                  <GenerationTrackerDot
                    tracker={skill}
                    colorScheme="emerald"
                    ariaLabel={
                      skill.isFailed
                        ? 'Skill generation failed'
                        : skill.isCompleted
                        ? 'Skill ready'
                        : 'Skill generation in progress'
                    }
                  />
                )}
              </div>
            ) : (
              /* Expanded sidebar: full cards */
              <div className="space-y-2">
                {roadmap.show && (
                  <GenerationTrackerCard tracker={roadmap} colorScheme="indigo" variant="sidebar" />
                )}
                {skill.show && (
                  <GenerationTrackerCard tracker={skill} colorScheme="emerald" variant="sidebar" />
                )}
              </div>
            )}
          </div>
        )}

        {/* User Profile */}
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
