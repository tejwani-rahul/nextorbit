import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import { useNavigate, useParams } from 'react-router-dom';
import { User, Shield, Loader2, Sliders } from 'lucide-react';
import { setActiveSection } from '../../../store/slices/settingsSlice';
import ProfileSection from './ProfileSection';
import SecuritySection from './SecuritySection';
import PreferencesSection from './PreferencesSection';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';

const Settings = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { section } = useParams();
  const { activeSection } = useSelector((state) => state.settings);
  const { isLoaded } = useUser();

  const sections = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'preferences', label: 'Preferences', icon: Sliders },
  ];

  useEffect(() => {
    const validSections = sections.map((item) => item.id);

    if (!section) {
      dispatch(setActiveSection('profile'));
      navigate('/settings/profile', { replace: true });
      return;
    }

    if (!validSections.includes(section)) {
      navigate('/settings/profile', { replace: true });
      return;
    }

    if (activeSection !== section) {
      dispatch(setActiveSection(section));
    }
  }, [section, activeSection, dispatch, navigate]);

  const renderSection = () => {
    switch (activeSection) {
      case 'profile':
        return <ProfileSection />;
      case 'security':
        return <SecuritySection />;
      case 'preferences':
        return <PreferencesSection />;
      default:
        return <ProfileSection />;
    }
  };

  // Wait for Clerk to load before rendering settings
  if (!isLoaded) {
    return (
      <div className="flex min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
        <DashboardNavbar mobileTitle="Account Settings" />
        <main className="flex-1 lg:ml-0 mt-20 lg:mt-0">
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
              <p className="text-gray-600 font-medium">Loading settings...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
      {/* Dashboard Navbar */}
      <DashboardNavbar mobileTitle="Account Settings" />
      
      {/* Main Content */}
      <main className="flex-1 lg:ml-0 mt-20 lg:mt-0">
        <div className="max-w-5xl mx-auto px-4 py-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Account Settings</h1>
            <p className="text-gray-600 mt-1 text-sm">Manage your profile, security, and account preferences</p>
          </div>

          {/* Content Area with Top Navigation */}
          <div className="bg-white/80 backdrop-blur-lg rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Top Navigation Tabs */}
            <div className="border-b border-slate-200">
              <nav className="flex">
                {sections.map((section) => {
                  const Icon = section.icon;
                  const isActive = activeSection === section.id;
                  
                  return (
                    <button
                      key={section.id}
                      onClick={() => {
                        dispatch(setActiveSection(section.id));
                        navigate(`/settings/${section.id}`);
                      }}
                      className={`
                        flex items-center gap-2 px-6 py-4 text-sm font-medium 
                        border-b-2 transition-colors relative
                        ${
                          isActive
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                        }
                      `}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{section.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Section Content */}
            <div className="p-6">
              {renderSection()}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Settings;