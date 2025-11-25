import { useNavigate } from 'react-router-dom';
import { Home, ArrowLeft, Search, Compass } from 'lucide-react';

const NotFoundPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50 flex items-center justify-center px-4">
      <div className="max-w-2xl w-full text-center">
        {/* 404 Illustration */}
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-32 h-32 rounded-full bg-gradient-to-br from-blue-100 to-purple-100 border-4 border-white shadow-2xl mb-6">
            <Compass className="w-16 h-16 text-gray-700 animate-spin" style={{ animationDuration: '3s' }} />
          </div>
          
          <h1 className="text-8xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600 mb-4">
            404
          </h1>
          
          <h2 className="text-3xl font-bold text-gray-900 mb-3">
            Page Not Found
          </h2>
          
          <p className="text-lg text-gray-600 mb-2">
            Oops! The page you're looking for doesn't exist.
          </p>
          <p className="text-gray-500">
            It might have been moved or is currently unavailable.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 px-6 py-3 bg-white text-gray-700 border-2 border-gray-300 rounded-full hover:bg-gray-50 hover:border-gray-400 transition font-semibold shadow-lg"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Go Back</span>
          </button>
          
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-full hover:from-blue-700 hover:to-purple-700 transition font-semibold shadow-lg"
          >
            <Home className="w-5 h-5" />
            <span>Go to Dashboard</span>
          </button>
        </div>

        {/* Helpful Links */}
        <div className="mt-12 p-6 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Search className="w-5 h-5 text-gray-600" />
            <h3 className="text-lg font-semibold text-gray-900">
              Looking for something specific?
            </h3>
          </div>
          
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => navigate('/skills')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-gray-700 rounded-full transition text-sm font-medium border border-gray-200"
            >
              Browse Skills
            </button>
            <button
              onClick={() => navigate('/progress')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-gray-700 rounded-full transition text-sm font-medium border border-gray-200"
            >
              My Progress
            </button>
            <button
              onClick={() => navigate('/career-counseling')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-gray-700 rounded-full transition text-sm font-medium border border-gray-200"
            >
              Career Counseling
            </button>
            <button
              onClick={() => navigate('/settings')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-gray-700 rounded-full transition text-sm font-medium border border-gray-200"
            >
              Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
