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

  const handleDelete = async (enrollmentId) => {
    if (!window.confirm('Are you sure you want to delete this roadmap?')) {
      return;
    }

    setDeletingId(enrollmentId);
    
    try {
      await axios.delete(`/roadmap/enrollment/${enrollmentId}`);
      // Remove from local state
      setRoadmaps(roadmaps.filter(r => r.enrollmentId !== enrollmentId));
    } catch (err) {
      console.error('Delete error:', err);
      alert(err.response?.data?.error || 'Failed to delete roadmap');
    } finally {
      setDeletingId(null);
    }
  };

  const handleView = (roadmap) => {
    // Navigate to specific roadmap view with enrollment ID in URL
    navigate(`/roadmap/${roadmap.enrollmentId}`, { state: { roadmap } });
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
    <div className="flex min-h-screen bg-white">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white border-b border-slate-200 px-4 py-4 shadow-sm">
        <div className="flex items-center justify-center">
          <h1 className="text-xl font-semibold text-gray-900">Career Roadmaps</h1>
        </div>
      </div>

      <DashboardNavbar />
      
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-10">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-1">
                  My Career Roadmaps
                </h1>
                <p className="text-gray-600 text-sm">
                  View and manage your personalized learning paths
                </p>
              </div>
              <button
                onClick={() => navigate('/roadmap')}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Create New</span>
              </button>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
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
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
              <div className="w-20 h-20 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Map className="w-10 h-10 text-blue-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                No Roadmaps Yet
              </h3>
              <p className="text-gray-600 mb-8 max-w-md mx-auto text-sm leading-relaxed">
                Create your first career roadmap to get a personalized learning path tailored to your goals.
              </p>
              <button
                onClick={() => navigate('/roadmap')}
                className="px-8 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all duration-200 inline-flex items-center gap-2 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Create Your First Roadmap</span>
              </button>
            </div>
          )}

          {/* Roadmaps Grid */}
          {!loading && !error && roadmaps.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2">
              {roadmaps.map((roadmap) => (
                <div
                  key={roadmap.enrollmentId}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:border-blue-300 hover:shadow-md transition-all duration-200 group"
                >
                  {/* Header */}
                  <div className="bg-blue-600 p-6 text-white">
                    <h3 className="text-lg font-bold mb-3">
                      {roadmap.careerName}
                    </h3>
                    <div className="flex items-center gap-4 text-blue-100 text-sm">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        <span>{formatDate(roadmap.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Map className="w-4 h-4" />
                        <span>{roadmap.roadmapData?.domains?.length || 0} domains</span>
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    {/* Selected Tools */}
                    <div className="mb-5">
                      <h4 className="text-xs font-semibold text-gray-700 mb-2.5">
                        Technologies ({getTotalTools(roadmap.selectedTools)})
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(roadmap.selectedTools || {}).map(([category, tools]) => 
                          tools && tools.length > 0 && tools.slice(0, 3).map(tool => (
                            <span
                              key={tool}
                              className="px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-medium rounded-full border border-blue-200"
                            >
                              {tool}
                            </span>
                          ))
                        )}
                        {getTotalTools(roadmap.selectedTools) > 6 && (
                          <span className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-medium rounded-full border border-slate-200">
                            +{getTotalTools(roadmap.selectedTools) - 6} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Estimated Hours */}
                    {roadmap.roadmapData?.totalEstimatedHours && (
                      <div className="mb-5 p-3.5 bg-slate-50 rounded-lg border border-slate-200">
                        <p className="text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">
                            {roadmap.roadmapData.totalEstimatedHours}
                          </span>{' '}
                          <span className="text-gray-600">hours estimated</span>
                        </p>
                      </div>
                    )}

                    {/* Actions */}
                    {/* Roadmap ID stored (not visible) */}
                    <div className="hidden" data-enrollment-id={roadmap.enrollmentId} />
                    
                    <div className="flex items-center gap-3 pt-5 border-t border-slate-200">
                      <button
                        onClick={() => handleView(roadmap)}
                        className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all duration-200 flex items-center justify-center gap-2 shadow-sm"
                      >
                        <Eye className="w-4 h-4" />
                        <span>View</span>
                      </button>
                      <button
                        onClick={() => handleDelete(roadmap.enrollmentId)}
                        disabled={deletingId === roadmap.enrollmentId}
                        className="px-4 py-2.5 bg-slate-100 text-red-600 rounded-lg font-medium hover:bg-red-50 hover:border-red-200 border border-slate-200 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deletingId === roadmap.enrollmentId ? (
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
