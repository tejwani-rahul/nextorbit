import { useDispatch, useSelector } from 'react-redux';
import { Bell, Mail, Palette } from 'lucide-react';
import { updatePreferences } from '../../store/slices/settingsSlice';

const PreferencesSection = () => {
  const dispatch = useDispatch();
  const { preferences } = useSelector((state) => state.settings);

  const handleToggle = (key) => {
    dispatch(updatePreferences({ [key]: !preferences[key] }));
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Preferences</h2>
        <p className="text-gray-600 mt-1">Customize your NextOrbit experience</p>
      </div>

      {/* Notifications */}
      <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center">
            <Bell className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Notifications</h3>
            <p className="text-sm text-gray-600">Manage your notification preferences</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-white rounded-[20px] border border-slate-200">
            <div>
              <p className="font-medium text-gray-900">Push Notifications</p>
              <p className="text-sm text-gray-600">Receive notifications about your progress</p>
            </div>
            <button
              onClick={() => handleToggle('notifications')}
              className={`
                relative w-14 h-7 rounded-full transition-colors
                ${preferences.notifications ? 'bg-blue-900' : 'bg-slate-300'}
              `}
            >
              <div
                className={`
                  absolute top-1 w-5 h-5 bg-white rounded-full transition-transform
                  ${preferences.notifications ? 'translate-x-8' : 'translate-x-1'}
                `}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 bg-white rounded-[20px] border border-slate-200">
            <div>
              <p className="font-medium text-gray-900">Email Updates</p>
              <p className="text-sm text-gray-600">Receive course updates and recommendations</p>
            </div>
            <button
              onClick={() => handleToggle('emailUpdates')}
              className={`
                relative w-14 h-7 rounded-full transition-colors
                ${preferences.emailUpdates ? 'bg-blue-900' : 'bg-slate-300'}
              `}
            >
              <div
                className={`
                  absolute top-1 w-5 h-5 bg-white rounded-full transition-transform
                  ${preferences.emailUpdates ? 'translate-x-8' : 'translate-x-1'}
                `}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Theme (Placeholder) */}
      <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center">
            <Palette className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Appearance</h3>
            <p className="text-sm text-gray-600">Customize the look and feel</p>
          </div>
        </div>

        <div className="p-4 bg-blue-50 border border-blue-200 rounded-[20px] text-blue-800 text-sm">
          <p>Theme customization coming soon!</p>
        </div>
      </div>
    </div>
  );
};

export default PreferencesSection;
