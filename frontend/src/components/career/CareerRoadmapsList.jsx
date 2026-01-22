import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map, Calendar, Trash2, Eye, AlertCircle, Loader2, Plus } from 'lucide-react';
import axios from '../../api/axios';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const CareerRoadmapsList = () => {
  const navigate = useNavigate();
  const [roadmaps, setRoadmaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchRoadmaps();
  }, []);

  const fetchRoadmaps = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await axios.get('/roadmap/user/all');
      setRoadmaps(response.data.roadmaps || []);
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err.response?.data?.error || 'Failed to load roadmaps');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (roadmapId) => {
    if (!window.confirm('Are you sure you want to delete this roadmap?')) {
      return;
    }

    setDeletingId(roadmapId);
    
    try {
      await axios.delete(`/roadmap/${roadmapId}`);
      // Remove from local state
      setRoadmaps(roadmaps.filter(r => r._id !== roadmapId));
    } catch (err) {
      console.error('Delete error:', err);
      alert(err.response?.data?.error || 'Failed to delete roadmap');
    } finally {
      setDeletingId(null);
    }
  };

  const handleView = (roadmap) => {
    // Navigate to roadmap builder with the data
    navigate('/career-roadmap-builder', { state: { roadmap } });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const getTotalTools = (selectedTools) => {
    if (!selectedTools) return 0;
    return Object.values(selectedTools).reduce((sum, tools) => sum + (tools?.length || 0), 0);
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-4 py-4">
        <div className="flex items-center justify-center">
          <h1 className="text-xl font-semibold text-gray-900">Career Roadmaps</h1>
        </div>
      </div>

      <DashboardNavbar />
      
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  My Career Roadmaps
                </h1>
                <p className="text-gray-600">
                  View and manage your personalized learning paths
                </p>
              </div>
              <button
                onClick={() => navigate('/career-roadmap-builder')}
                className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition-all flex items-center space-x-2"
              >
                <Plus className="w-5 h-5" />
                <span>Create New</span>
              </button>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <Loader2 className="w-12 h-12 animate-spin text-indigo-600 mx-auto mb-4" />
                <p className="text-gray-600 font-medium">Loading your roadmaps...</p>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 flex items-start space-x-3">
              <AlertCircle className="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-red-800 font-semibold mb-1">Error Loading Roadmaps</h3>
                <p className="text-red-600 text-sm">{error}</p>
                <button
                  onClick={fetchRoadmaps}
                  className="mt-3 text-sm text-red-700 font-medium hover:text-red-900 underline"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && roadmaps.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-12 text-center">
              <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <Map className="w-10 h-10 text-indigo-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                No Roadmaps Yet
              </h3>
              <p className="text-gray-600 mb-6 max-w-md mx-auto">
                Create your first career roadmap to get a personalized learning path tailored to your goals.
              </p>
              <button
                onClick={() => navigate('/career-roadmap-builder')}
                className="px-8 py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition-all inline-flex items-center space-x-2"
              >
                <Plus className="w-5 h-5" />
                <span>Create Your First Roadmap</span>
              </button>
            </div>
          )}

          {/* Roadmaps Grid */}
          {!loading && !error && roadmaps.length > 0 && (
            <div className="grid gap-6 md:grid-cols-2">
              {roadmaps.map((roadmap) => (
                <div
                  key={roadmap._id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg transition-all group"
                >
                  {/* Header */}
                  <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-6">
                    <h3 className="text-xl font-bold text-white mb-2">
                      {roadmap.careerName}
                    </h3>
                    <div className="flex items-center text-indigo-100 text-sm space-x-4">
                      <div className="flex items-center space-x-1">
                        <Calendar className="w-4 h-4" />
                        <span>{formatDate(roadmap.createdAt)}</span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <Map className="w-4 h-4" />
                        <span>{roadmap.roadmapData?.domains?.length || 0} domains</span>
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    {/* Selected Tools */}
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
                        Technologies ({getTotalTools(roadmap.selectedTools)})
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(roadmap.selectedTools || {}).map(([category, tools]) => 
                          tools && tools.length > 0 && tools.slice(0, 3).map(tool => (
                            <span
                              key={tool}
                              className="px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-full"
                            >
                              {tool}
                            </span>
                          ))
                        )}
                        {getTotalTools(roadmap.selectedTools) > 6 && (
                          <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs font-medium rounded-full">
                            +{getTotalTools(roadmap.selectedTools) - 6} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Estimated Hours */}
                    {roadmap.roadmapData?.totalEstimatedHours && (
                      <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-600">
                          <span className="font-semibold text-gray-900">
                            {roadmap.roadmapData.totalEstimatedHours}
                          </span>{' '}
                          hours estimated
                        </p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center space-x-3 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => handleView(roadmap)}
                        className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2"
                      >
                        <Eye className="w-4 h-4" />
                        <span>View</span>
                      </button>
                      <button
                        onClick={() => handleDelete(roadmap._id)}
                        disabled={deletingId === roadmap._id}
                        className="px-4 py-2 bg-red-50 text-red-600 rounded-lg font-medium hover:bg-red-100 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deletingId === roadmap._id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default CareerRoadmapsList;
