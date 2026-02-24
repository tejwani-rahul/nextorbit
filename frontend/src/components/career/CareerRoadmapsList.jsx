import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map, Calendar, Trash2, Eye, AlertCircle, Loader2, Plus, Clock, ChevronRight } from 'lucide-react';
import axios from '../../api/axios';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const CareerRoadmapsList = () => {
  const navigate = useNavigate();
  const [roadmaps, setRoadmaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);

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

  const handleDelete = async (e, enrollmentId) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this roadmap?')) {
      return;
    }

    setDeletingId(enrollmentId);
    
    try {
      await axios.delete(`/roadmap/enrollment/${enrollmentId}`);
      setRoadmaps(roadmaps.filter(r => r.enrollmentId !== enrollmentId));
    } catch (err) {
      console.error('Delete error:', err);
      alert(err.response?.data?.error || 'Failed to delete roadmap');
    } finally {
      setDeletingId(null);
    }
  };

  const handleView = (roadmap) => {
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

  const getAllTools = (selectedTools) => {
    if (!selectedTools) return [];
    return Object.values(selectedTools).flat().filter(Boolean);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <DashboardNavbar />
      
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-5xl mx-auto">
          {/* Header */}
          <div className="bg-gradient-to-r from-white to-slate-50 rounded-2xl border border-slate-100 shadow-sm p-6 lg:p-8 mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-gray-500 mb-1">Your Learning Paths</p>
                <h1 className="text-2xl lg:text-3xl font-semibold text-gray-900">
                  Career Roadmaps
                </h1>
                {!loading && roadmaps.length > 0 && (
                  <p className="text-gray-600 text-sm mt-1">
                    {roadmaps.length} {roadmaps.length === 1 ? 'roadmap' : 'roadmaps'} created
                  </p>
                )}
              </div>
              <button
                onClick={() => navigate('/roadmap')}
                className="px-5 py-2.5 bg-gray-900 text-white rounded-full font-medium hover:bg-gray-800 transition-all duration-200 flex items-center gap-2 shadow-sm w-fit"
              >
                <Plus className="w-4 h-4" />
                <span>New Roadmap</span>
              </button>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-gray-900 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-600 font-medium">Loading your roadmaps...</p>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="bg-white rounded-2xl border border-red-200 p-6 flex items-start gap-4">
              <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-gray-900 font-semibold mb-1">Error Loading Roadmaps</h3>
                <p className="text-gray-600 text-sm mb-3">{error}</p>
                <button
                  onClick={fetchRoadmaps}
                  className="text-sm text-gray-900 font-medium hover:underline"
                >
                  Try Again →
                </button>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && roadmaps.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
              <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Map className="w-8 h-8 text-gray-600" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                No Roadmaps Yet
              </h3>
              <p className="text-gray-600 mb-6 max-w-sm mx-auto text-sm">
                Create your first career roadmap to get a personalized learning path.
              </p>
              <button
                onClick={() => navigate('/roadmap')}
                className="px-6 py-2.5 bg-gray-900 text-white rounded-full font-medium hover:bg-gray-800 transition-all duration-200 inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Create Roadmap</span>
              </button>
            </div>
          )}

          {/* Roadmaps - List on mobile, Card grid on desktop */}
          {!loading && !error && roadmaps.length > 0 && (
            <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-2 md:gap-5">
              {roadmaps.map((roadmap) => {
                const tools = getAllTools(roadmap.selectedTools);
                const isHovered = hoveredId === roadmap.enrollmentId;
                
                return (
                  <div
                    key={roadmap.enrollmentId}
                    onClick={() => handleView(roadmap)}
                    onMouseEnter={() => setHoveredId(roadmap.enrollmentId)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={`bg-white rounded-2xl border-2 cursor-pointer transition-all duration-200 group ${
                      isHovered 
                        ? 'border-gray-900 shadow-lg' 
                        : 'border-slate-100 shadow-sm hover:border-slate-200'
                    }`}
                  >
                    {/* Mobile: Compact List Layout */}
                    <div className="md:hidden p-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                          isHovered ? 'bg-gray-900' : 'bg-slate-100'
                        }`}>
                          <Map className={`w-5 h-5 transition-colors ${isHovered ? 'text-white' : 'text-gray-600'}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-gray-900 truncate">
                            {roadmap.careerName}
                          </h3>
                          <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                            <span>{formatDate(roadmap.startedAt || roadmap.lastAccessedAt || roadmap.createdAt || new Date())}</span>
                            <span>•</span>
                            <span>{roadmap.roadmapData?.domains?.length || 0} domains</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => handleDelete(e, roadmap.enrollmentId)}
                            disabled={deletingId === roadmap.enrollmentId}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50"
                          >
                            {deletingId === roadmap.enrollmentId ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                          <ChevronRight className="w-5 h-5 text-gray-400" />
                        </div>
                      </div>
                    </div>

                    {/* Desktop: Card Layout */}
                    <div className="hidden md:block">
                      {/* Card Header */}
                      <div className={`p-5 pb-4 border-b transition-colors ${
                        isHovered ? 'border-gray-200' : 'border-slate-100'
                      }`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                            isHovered ? 'bg-gray-900' : 'bg-slate-100'
                          }`}>
                            <Map className={`w-5 h-5 transition-colors ${isHovered ? 'text-white' : 'text-gray-600'}`} />
                          </div>
                          <button
                            onClick={(e) => handleDelete(e, roadmap.enrollmentId)}
                            disabled={deletingId === roadmap.enrollmentId}
                          //className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50 opacity-0 group-hover:opacity-100"
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50"
                          >
                            {deletingId === roadmap.enrollmentId ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        <h3 className="text-lg font-semibold text-gray-900 mt-3 line-clamp-2">
                          {roadmap.careerName}
                        </h3>
                      </div>

                      {/* Card Body */}
                      <div className="p-5 pt-4">
                        {/* Meta Info */}
                        <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {formatDate(roadmap.startedAt || roadmap.lastAccessedAt || roadmap.createdAt || new Date())}
                          </span>
                          {roadmap.roadmapData?.totalEstimatedHours && (
                            <span className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              {roadmap.roadmapData.totalEstimatedHours}h
                            </span>
                          )}
                        </div>

                        {/* Tools */}
                        {tools.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-4">
                            {tools.slice(0, 4).map((tool, i) => (
                              <span
                                key={i}
                                className="px-2.5 py-1 bg-slate-100 text-gray-700 text-xs font-medium rounded-lg"
                              >
                                {tool}
                              </span>
                            ))}
                            {tools.length > 4 && (
                              <span className="px-2.5 py-1 text-gray-500 text-xs font-medium">
                                +{tools.length - 4} more
                              </span>
                            )}
                          </div>
                        )}

                        {/* Footer */}
                        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                          <span className="text-sm text-gray-500">
                            {roadmap.roadmapData?.domains?.length || 0} domains
                          </span>
                          <div className={`flex items-center gap-1 text-sm font-medium transition-colors ${
                            isHovered ? 'text-gray-900' : 'text-gray-400'
                          }`}>
                            <span>View</span>
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default CareerRoadmapsList;
