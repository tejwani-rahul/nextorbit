import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useUser, useClerk } from '@clerk/clerk-react';
import { User, Settings, LogOut, ChevronDown } from 'lucide-react';
import useAuth from '../../hooks/useAuth';

const MyUserMenu = ({ isCollapsed = false }) => {
  const navigate = useNavigate();
  const { user: clerkUser, isLoaded } = useUser();
  const { signOut } = useClerk();
  const { user: mongoUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });

  // Get user data (prefer MongoDB data, fallback to Clerk)
  const fullName = mongoUser?.fullName || clerkUser?.fullName || clerkUser?.firstName + ' ' + clerkUser?.lastName || 'User';
  const email = mongoUser?.email || clerkUser?.primaryEmailAddress?.emailAddress || '';
  const photoUrl = mongoUser?.profilePhoto || clerkUser?.imageUrl || '';

  // Update dropdown position when opened
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      if (isCollapsed) {
        // Position to the right when collapsed
        setDropdownPosition({
          top: rect.bottom - 240, // Align to bottom of button
          left: rect.right + 8,
        });
      } else {
        // Position above when expanded
        setDropdownPosition({
          top: rect.top - 8,
          left: rect.left,
        });
      }
    }
  }, [isOpen, isCollapsed]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target) &&
          buttonRef.current && !buttonRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSignOut = async () => {
    try {
      // Clear all localStorage data
      localStorage.clear();
      
      // Clear sessionStorage as well
      sessionStorage.clear();
      
      // Sign out from Clerk
      await signOut();
      
      // Navigate to home
      navigate('/sign-in');
    } catch (error) {
      console.error('Sign out error:', error);
    }
  };

  const menuItems = [
    {
      label: 'Manage Profile',
      icon: User,
      onClick: () => {
        setIsOpen(false);
        navigate('/settings');
      },
    },
    {
      label: 'Sign Out',
      icon: LogOut,
      onClick: handleSignOut,
      isDanger: true,
    },
  ];

  if (!isLoaded) {
    return (
      <div className={`flex items-center gap-3 ${isCollapsed ? 'lg:justify-center' : ''}`}>
        <div className="w-10 h-10 bg-gray-200 rounded-full animate-pulse"></div>
        {!isCollapsed && (
          <div className="flex-1 min-w-0 space-y-2">
            <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
            <div className="h-3 bg-gray-200 rounded w-2/3 animate-pulse"></div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      {/* User Button */}
      <button
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className={`
          flex items-center gap-3 w-full rounded-xl p-2
          transition-colors duration-200
          hover:bg-slate-100
          ${isOpen ? 'bg-slate-100' : ''}
          ${isCollapsed ? 'lg:justify-center lg:p-2' : ''}
        `}
        aria-label="User menu"
      >
        {/* Avatar */}
        <div className="relative">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={fullName}
              className="w-10 h-10 rounded-full object-cover border-2 border-slate-200"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center border-2 border-slate-200">
              <span className="text-white font-semibold text-sm">
                {fullName.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          
          {/* Online indicator */}
          <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></div>
        </div>

        {/* User Info (hidden when collapsed) */}
        {!isCollapsed && (
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-medium text-gray-900 truncate">
              {fullName}
            </p>
            <p className="text-xs text-gray-500 truncate">
              {email}
            </p>
          </div>
        )}

        {/* Dropdown Arrow (hidden when collapsed) */}
        {!isCollapsed && (
          <ChevronDown
            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Dropdown Menu - Portal to render at body level */}
      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          className="fixed bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden w-[240px]"
          style={{
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            transform: isCollapsed ? 'translateY(0)' : 'translateY(-100%)',
            zIndex: 9999,
          }}
        >
          {/* User Info Header (always shown in dropdown) */}
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-gray-900 truncate">
              {fullName}
            </p>
            <p className="text-xs text-gray-500 truncate">{email}</p>
          </div>

          {/* Menu Items */}
          <div className="py-2">
            {menuItems.map((item, index) => (
              <button
                key={index}
                onClick={item.onClick}
                className={`
                  w-full flex items-center gap-3 px-4 py-2.5
                  transition-colors duration-150
                  ${
                    item.isDanger
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-gray-700 hover:bg-slate-50'
                  }
                `}
              >
                <item.icon className="w-4 h-4" />
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default MyUserMenu;