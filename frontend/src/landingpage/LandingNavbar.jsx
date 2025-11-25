import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function LandingNavbar(){
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Features', href: '#features' },
    { label: "What's Unique", href: '#unique' },
    { label: 'Our Goal', href: '#goal' },
    { label: 'About', href: '#footer' }
  ];

  return (
    <nav className="bg-white shadow-sm sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-5">
        <div className="flex justify-between items-center py-5">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-900 to-blue-500 rounded-lg flex items-center justify-center relative">
              <div className="w-5 h-5 border-3 border-white rounded-full border-t-transparent border-r-transparent transform rotate-45"></div>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-blue-900">
              NextOrbit
            </div>
          </div>
          
          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-1"
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6 text-blue-900" />
            ) : (
              <Menu className="w-6 h-6 text-blue-900" />
            )}
          </button>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center gap-10">
            <ul className="flex gap-10">
              {navItems.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="text-slate-600 hover:text-blue-900 font-medium transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
            
            {/* Auth Buttons */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/sign-in')}
                className="px-5 py-2 text-blue-900 font-medium hover:text-blue-700 transition-colors"
              >
                Login
              </button>
              <button
                onClick={() => navigate('/sign-up')}
                className="px-6 py-2.5 bg-gradient-to-r from-blue-900 to-blue-500 text-white font-medium rounded-lg hover:shadow-lg hover:scale-105 transition-all duration-200"
              >
                Get Started
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        <div
          className={`md:hidden overflow-hidden transition-all duration-300 ${
            mobileMenuOpen ? 'max-h-[500px] pb-4' : 'max-h-0'
          }`}
        >
          <ul className="flex flex-col">
            {navItems.map((item, index) => (
              <li key={item.label}>
                <a
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block py-4 px-8 text-slate-600 hover:text-blue-900 transition-colors ${
                    index < navItems.length - 1 ? 'border-b border-slate-200' : ''
                  }`}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          
          {/* Mobile Auth Buttons */}
          <div className="flex flex-col gap-3 px-8 pt-4 mt-4 border-t border-slate-200">
            <button
              onClick={() => {
                navigate('/sign-in');
                setMobileMenuOpen(false);
              }}
              className="w-full px-5 py-2.5 text-blue-900 font-medium border border-blue-900 rounded-lg hover:bg-blue-50 transition-colors"
            >
              Login
            </button>
            <button
              onClick={() => {
                navigate('/sign-up');
                setMobileMenuOpen(false);
              }}
              className="w-full px-6 py-2.5 bg-gradient-to-r from-blue-900 to-blue-500 text-white font-medium rounded-lg hover:shadow-lg transition-all duration-200"
            >
              Get Started
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default LandingNavbar;