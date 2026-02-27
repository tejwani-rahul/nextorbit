import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map, Calendar, Trash2, AlertCircle, Loader2, Plus, Clock, ChevronRight, TrendingUp } from 'lucide-react';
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
    navigate(`/career-roadmap/${roadmap.enrollmentId}`, { state: { roadmap } });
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

  // Calculate progress from roadmap data
  const getRoadmapProgress = (roadmap) => {
    // Determine completed units based on actual completed data from API
    const completedUnitsArr = roadmap.completedUnits || [];
    let totalUnits = 0;

    // Sum all units across all topics in all domains
    if (roadmap.roadmapData?.domains) {
      roadmap.roadmapData.domains.forEach(domain => {
        domain.topics?.forEach(topic => {
          totalUnits += topic.units?.length || 0;
        });
      });
    }

    // Calculate percent based on units, fallback to static API progress if unit calc fails
    const percent = totalUnits > 0
      ? Math.round((completedUnitsArr.length / totalUnits) * 100)
      : (roadmap.progress || 0);

    return {
      completed: completedUnitsArr.length,
      total: totalUnits,
      percent: Math.min(100, Math.max(0, percent)) // Clamp between 0-100
    };
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <DashboardNavbar />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-5xl mx-auto">

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-32">
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-gray-900 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-600 font-medium">Loading your roadmaps...</p>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="bg-white rounded-2xl border border-red-200 p-6 flex items-start gap-4 mt-4">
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

          {/* ═══════ EMPTY STATE — No roadmaps yet ═══════ */}
          {!loading && !error && roadmaps.length === 0 && (
            <div className="flex flex-col min-h-[75vh]">
              {/* Title - Top Left */}
              <div className="w-full">
                <p className="text-xs uppercase tracking-[0.3em] text-gray-500 mb-1">Your Learning Paths</p>
                <h1 className="text-2xl lg:text-3xl font-semibold text-gray-900">Career Roadmaps</h1>
              </div>

              {/* Premium CTA Card - Centered */}
              <div className="flex-1 flex items-center justify-center py-8">
                <div className="w-full max-w-3xl">
                  <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-3xl p-8 lg:p-10 overflow-hidden shadow-lg">
                    {/* Decorative elements */}
                    <div className="absolute top-0 right-0 w-40 h-40 bg-white/5 rounded-full blur-3xl -translate-y-10 translate-x-10" />
                    <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/5 rounded-full blur-3xl translate-y-8 -translate-x-8" />
                    <div className="absolute inset-0 opacity-[0.03]" style={{
                      backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
                      backgroundSize: '20px 20px'
                    }} />

                    <div className="relative z-10">
                      {/* Icon */}
                      <div className="w-14 h-14 bg-white/10 backdrop-blur-sm rounded-2xl flex items-center justify-center mb-6">
                        <Map className="w-7 h-7 text-white" />
                      </div>

                      {/* Copy */}
                      <h2 className="text-2xl lg:text-3xl font-bold text-white mb-3">
                        Build Your Career Roadmap
                      </h2>
                      <p className="text-gray-400 text-sm leading-relaxed mb-8 max-w-sm">
                        Get an AI-powered, personalized learning path tailored to your dream career. We'll map out the technologies, domains, and step-by-step guide to get you there.
                      </p>

                      {/* CTA */}
                      <button
                        onClick={() => navigate('/career-roadmap/create')}
                        className="px-7 py-3.5 bg-white text-gray-900 font-semibold rounded-xl hover:bg-gray-100 transition-all duration-200 flex items-center gap-2 shadow-lg"
                      >
                        <Plus className="w-5 h-5" />
                        <span>Create Career Roadmap</span>
                      </button>

                      {/* Feature hints */}
                      <div className="flex flex-wrap gap-3 mt-6">
                        {['AI Analysis', 'Custom Tech Stack', 'Step-by-Step Guide'].map(tag => (
                          <span key={tag} className="px-3 py-1 bg-white/10 text-gray-400 text-xs font-medium rounded-full border border-white/10">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══════ HAS ROADMAPS — Header + Grid ═══════ */}
          {!loading && !error && roadmaps.length > 0 && (
            <>
              {/* Header */}
              <div className="bg-gradient-to-r from-white to-slate-50 rounded-2xl border border-slate-100 shadow-sm p-6 lg:p-8 mb-8">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-gray-500 mb-1">Your Learning Paths</p>
                    <h1 className="text-2xl lg:text-3xl font-semibold text-gray-900">
                      Career Roadmaps
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      {roadmaps.length} {roadmaps.length === 1 ? 'roadmap' : 'roadmaps'} created
                    </p>
                  </div>
                  <button
                    onClick={() => navigate('/career-roadmap/create')}
                    className="px-5 py-2.5 bg-gray-900 text-white rounded-full font-medium hover:bg-gray-800 transition-all duration-200 flex items-center gap-2 shadow-sm w-fit"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Roadmap</span>
                  </button>
                </div>
              </div>

              {/* Roadmaps - List on mobile, Card grid on desktop */}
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
                      className={`bg-white rounded-2xl border-2 cursor-pointer transition-all duration-200 group ${isHovered
                        ? 'border-gray-900 shadow-lg'
                        : 'border-slate-100 shadow-sm hover:border-slate-200'
                        }`}
                    >
                      {/* Mobile: Compact List Layout */}
                      <div className="md:hidden p-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${isHovered ? 'bg-gray-900' : 'bg-slate-100'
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
                            {/* Mobile Progress Bar */}
                            {(() => {
                              const prog = getRoadmapProgress(roadmap);
                              if (prog.total === 0 && prog.percent === 0) return null;

                              return (
                                <div className="mt-2">
                                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${prog.percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
                                      style={{ width: `${prog.percent}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-gray-400 mt-0.5 block">{prog.percent}% complete</span>
                                </div>
                              );
                            })()}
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
                        <div className={`p-5 pb-4 border-b transition-colors ${isHovered ? 'border-gray-200' : 'border-slate-100'
                          }`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${isHovered ? 'bg-gray-900' : 'bg-slate-100'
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

                          {/* Circular Progress Indicator */}
                          {(() => {
                            const prog = getRoadmapProgress(roadmap);
                            const r = 18;
                            const circ = 2 * Math.PI * r;
                            const offset = circ - (prog.percent / 100) * circ;
                            return (
                              <div className="mb-4 flex items-center gap-4">
                                <div className="relative w-14 h-14 flex-shrink-0">
                                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 44 44">
                                    <circle cx="22" cy="22" r={r} fill="none" stroke="#f1f5f9" strokeWidth="3" />
                                    <circle
                                      cx="22" cy="22" r={r} fill="none"
                                      className={prog.percent === 100 ? 'stroke-emerald-500' : 'stroke-blue-500'}
                                      strokeWidth="3" strokeLinecap="round"
                                      strokeDasharray={circ}
                                      strokeDashoffset={offset}
                                      style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                                    />
                                  </svg>
                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <span className={`text-xs font-bold ${prog.percent === 100 ? 'text-emerald-600' : 'text-gray-700'}`}>{prog.percent}%</span>
                                  </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs text-gray-500 flex items-center gap-1">
                                    <TrendingUp className="w-3 h-3" />
                                    Progress
                                  </div>
                                  <div className="text-sm font-medium text-gray-700 mt-0.5">
                                    {prog.completed} / {prog.total} lessons
                                  </div>
                                  {prog.percent === 100 && (
                                    <span className="text-[10px] text-emerald-600 font-medium">Complete ✓</span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}

                          {/* Footer */}
                          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                            <span className="text-sm text-gray-500">
                              {roadmap.roadmapData?.domains?.length || 0} domains
                            </span>
                            <div className={`flex items-center gap-1 text-sm font-medium transition-colors ${isHovered ? 'text-gray-900' : 'text-gray-400'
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
            </>
          )}

        </div>
      </main>
    </div>
  );
};

export default CareerRoadmapsList;
