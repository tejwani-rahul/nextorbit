import { useState } from 'react';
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
import useAuth from '../../hooks/useAuth';
import MyUserMenu from './MyUserMenu';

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
  const { user } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const toggleCollapse = () => setIsCollapsed(!isCollapsed);
  const toggleMobile = () => setIsMobileOpen(!isMobileOpen);

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-xl border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          {/* Mobile Menu Button */}
          <button
            onClick={toggleMobile}
            className="p-2 rounded-lg bg-white border border-slate-200 shadow-sm hover:bg-slate-50 transition"
            aria-label="Toggle menu"
          >
            {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Mobile Center Content */}
          <div className="flex-1 flex justify-center px-4 relative">
            {mobileCenterContent ? (
              mobileCenterContent
            ) : mobileTitle ? (
              <h1 className="text-lg font-semibold text-gray-900 leading-none truncate">{mobileTitle}</h1>
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-gray-900 rounded flex items-center justify-center">
                  <div className="w-3 h-3 border-2 border-white rounded-full border-t-transparent border-r-transparent transform rotate-45"></div>
                </div>
                <h1 className="text-lg font-semibold text-gray-900 leading-none">NextOrbit</h1>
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
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.5em] text-gray-500">NextOrbit</p>
                <h2 className="text-2xl font-semibold text-gray-900">Studio</h2>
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
                className="hidden lg:flex items-center w-10 h-10 justify-center p- hover:bg-slate-100 transition"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Collapsed View - Logo becomes Button on Hover */}
          {isCollapsed && (
            <div className="hidden lg:flex justify-center group relative">
              {/* Logo - visible by default */}
              <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center relative group-hover:opacity-0 transition-opacity duration-200">
                <div className="w-5 h-5 border-3 border-white rounded-full border-t-transparent border-r-transparent transform rotate-45"></div>
              </div>

              {/* Expand Button - Shows on hover, positioned absolutely over logo */}
              <button
                onClick={toggleCollapse}
                className="absolute inset-0 w-10 h-10 flex items-center justify-center rounded-lg border border-slate-200 bg-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:bg-slate-100"
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="w-5 h-5" />
              </button>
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