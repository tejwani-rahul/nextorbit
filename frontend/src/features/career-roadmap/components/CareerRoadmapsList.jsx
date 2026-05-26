import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Map, Calendar, Trash2, AlertCircle, Loader2, Plus, Clock, ChevronRight } from 'lucide-react';
import {
  fetchCareerRoadmaps,
  deleteCareerRoadmap,
  selectCareerRoadmaps,
  selectCareerRoadmapsLoading,
  selectCareerRoadmapsError
} from '../store/careerRoadmapSlice';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import DownloadRoadmapReportButton from './DownloadRoadmapReportButton';

// Smooth skeleton for career roadmaps
const RoadmapSkeleton = () => (
  <div className="bg-white rounded-2xl border-2 border-slate-100 p-4 min-h-[220px] flex flex-col relative overflow-hidden">
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0" />
    <div className="relative z-10">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3 w-full">
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex-shrink-0" />
          <div className="h-6 bg-slate-100 rounded-md w-2/3" />
        </div>
      </div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex flex-col gap-2 w-1/3">
          <div className="h-4 bg-slate-100 rounded-md w-3/4" />
          <div className="h-4 bg-slate-100 rounded-md w-1/2" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-slate-100" />
          <div className="flex flex-col gap-1 w-12">
            <div className="h-4 bg-slate-100 rounded-md w-full" />
            <div className="h-3 bg-slate-100 rounded-md w-3/4" />
          </div>
        </div>
      </div>
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
        <div className="h-4 bg-slate-100 rounded-md w-1/4" />
        <div className="h-4 bg-slate-100 rounded-md w-1/4" />
      </div>
    </div>
  </div>
);

const CareerRoadmapsList = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const roadmaps = useSelector(selectCareerRoadmaps);
  const loading = useSelector(selectCareerRoadmapsLoading);
  const error = useSelector(selectCareerRoadmapsError);

  const [deletingId, setDeletingId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);

  useEffect(() => {
    dispatch(fetchCareerRoadmaps());
  }, [dispatch]);

  const handleDelete = useCallback(async (e, enrollmentId) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this roadmap?')) {
      return;
    }

    setDeletingId(enrollmentId);

    try {
      await dispatch(deleteCareerRoadmap(enrollmentId)).unwrap();
    } catch (err) {
      alert(err || 'Failed to delete roadmap');
    } finally {
      setDeletingId(null);
    }
  }, [dispatch]);

  const handleView = useCallback((roadmap) => {
    navigate(`/career-roadmap/${roadmap.enrollmentId}`, { state: { roadmap } });
  }, [navigate]);

  const formatDate = useCallback((dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }, []);

  const getAllTools = useCallback((selectedTools) => {
    if (!selectedTools) return [];
    return Object.values(selectedTools).flat().filter(Boolean);
  }, []);

  // Calculate progress from roadmap data
  const getRoadmapProgress = useCallback((roadmap) => {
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
      ? (completedUnitsArr.length >= totalUnits
        ? 100
        : Math.floor((completedUnitsArr.length / totalUnits) * 100))
      : (roadmap.progress || 0);

    return {
      completed: completedUnitsArr.length,
      total: totalUnits,
      percent: Math.min(100, Math.max(0, percent)) // Clamp between 0-100
    };
  }, []);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <DashboardNavbar mobileTitle="Career Roadmaps" />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-6 sm:mb-8 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 mb-2">
                Career Roadmaps
              </h1>
              <p className="text-gray-600 mt-2">
                Track and manage your AI-generated career learning paths.
              </p>
            </div>
            {!loading && !error && roadmaps.length > 0 && (
              <button
                onClick={() => navigate('/career-roadmap/create')}
                className="px-4 py-2 sm:px-5 sm:py-2.5 text-sm sm:text-base bg-gray-900 text-white rounded-full font-medium hover:bg-gray-800 transition-all duration-200 flex items-center gap-2 shadow-sm w-fit shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Roadmap</span>
              </button>
            )}
          </div>


          {/* Header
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
              </div> */}


          {/* Loading State */}
          {loading && (
            <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-2 md:gap-5">
              <RoadmapSkeleton />
              <RoadmapSkeleton />
              <RoadmapSkeleton />
              <RoadmapSkeleton />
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
                  onClick={() => dispatch(fetchCareerRoadmaps())}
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
              {/* Roadmaps - List on mobile, Card grid on desktop */}
              <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-2 md:gap-5">
                {roadmaps.map((roadmap) => {
                  const tools = getAllTools(roadmap.selectedTools);
                  const isHovered = hoveredId === roadmap.enrollmentId;
                  const prog = getRoadmapProgress(roadmap);
                  const canDownloadReport = prog.percent === 100;

                  return (
                    <div
                      key={roadmap.enrollmentId}
                      onClick={() => handleView(roadmap)}
                      onMouseEnter={() => setHoveredId(roadmap.enrollmentId)}
                      onMouseLeave={() => setHoveredId(null)}
                      className="bg-white rounded-2xl border-2 border-slate-100 hover:border-slate-200 hover:shadow-md hover:-translate-y-1 cursor-pointer transition-all duration-200 group"
                    >
                      {/* Mobile: Compact List Layout */}
                      <div className="md:hidden p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors bg-slate-100">
                            <Map className="w-5 h-5 transition-colors text-gray-600" />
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
                              if (prog.total === 0 && prog.percent === 0) return null;

                              return (
                                <div className="mt-2">
                                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${prog.percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
                                      style={{ width: `${prog.percent}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between items-center mt-1">
                                    <span className="text-[10px] text-gray-400">{prog.percent}% complete</span>
                                    {prog.percent === 100 && (
                                      <span className="text-[10px] font-bold text-emerald-600">Completed 🎉</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="flex items-center gap-1">
                            {canDownloadReport && (
                              <DownloadRoadmapReportButton
                                enrollmentId={roadmap.enrollmentId}
                                careerName={roadmap.careerName}
                                compact
                              />
                            )}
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
                      <div className="hidden md:flex md:flex-col md:h-full">
                        {/* Card Header */}
                        <div className="p-4 pb-3 border-b border-slate-100 transition-colors group-hover:border-gray-200">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 w-full">
                              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors bg-slate-100">
                                <Map className="w-5 h-5 transition-colors text-gray-600" />
                              </div>
                              <div className="flex flex-col">
                                <h3 className="text-lg font-bold text-gray-900 line-clamp-1 transition-colors">
                                  {roadmap.careerName}
                                </h3>
                                {prog.percent === 100 && (
                                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mt-0.5">Completed 🎉</span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={(e) => handleDelete(e, roadmap.enrollmentId)}
                              disabled={deletingId === roadmap.enrollmentId}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all disabled:opacity-50"
                            >
                              {deletingId === roadmap.enrollmentId ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Card Body */}
                        <div className="p-4 pt-3 flex-1 flex flex-col justify-between">
                          <div>
                            {/* Meta & Progress Row */}
                            <div className="flex items-center justify-between mb-3">
                              {/* Meta Info */}
                              <div className="flex flex-col gap-1.5 text-xs text-gray-500 font-medium">
                                <span className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {formatDate(roadmap.startedAt || roadmap.lastAccessedAt || roadmap.createdAt || new Date())}
                                </span>
                                {roadmap.roadmapData?.totalEstimatedHours && (
                                  <span className="flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5" />
                                    {roadmap.roadmapData.totalEstimatedHours}h est.
                                  </span>
                                )}
                              </div>

                              {/* Minimal Progress Indicator */}
                              {(() => {
                                const isComplete = prog.percent === 100;
                                return (
                                  <div className="flex items-center gap-2 bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-100">
                                    <div className="relative w-10 h-10 flex-shrink-0">
                                      <svg className="w-10 h-10 -rotate-90" viewBox="0 0 44 44">
                                        <circle cx="22" cy="22" r="18" fill="none" stroke="#e2e8f0" strokeWidth="4" />
                                        <circle
                                          cx="22" cy="22" r="18" fill="none"
                                          className={isComplete ? 'stroke-emerald-500' : 'stroke-indigo-500'}
                                          strokeWidth="4" strokeLinecap="round"
                                          strokeDasharray={2 * Math.PI * 18}
                                          strokeDashoffset={2 * Math.PI * 18 - (prog.percent / 100) * 2 * Math.PI * 18}
                                        />
                                      </svg>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className={`text-[14px] font-bold leading-none ${isComplete ? 'text-emerald-700' : 'text-indigo-700'}`}>
                                        {prog.percent}%
                                      </span>
                                      <span className="text-[11px] text-gray-500 font-medium mt-0.5 leading-none">
                                        {prog.completed}/{prog.total}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>

                            {/* Tools Row */}
                            {tools.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-3">
                                {tools.slice(0, 3).map((tool, i) => (
                                  <span key={i} className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100/50 text-xs font-medium rounded-md">
                                    {tool}
                                  </span>
                                ))}
                                {tools.length > 3 && (
                                  <span className="px-2 py-0.5 bg-slate-50 text-slate-500 border border-slate-100 text-xs font-medium rounded-md">
                                    +{tools.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Footer */}
                          <div className="flex items-center justify-between pt-3 mt-1 border-t border-slate-100">
                            <span className="text-xs font-semibold text-gray-500">
                              {roadmap.roadmapData?.domains?.length || 0} Domains
                            </span>
                            <div className="flex items-center gap-2">
                              {canDownloadReport && (
                                <DownloadRoadmapReportButton
                                  enrollmentId={roadmap.enrollmentId}
                                  careerName={roadmap.careerName}
                                />
                              )}
                              <div className="flex items-center gap-1 text-xs font-bold transition-colors text-gray-400 group-hover:text-gray-600">
                                <span>View Roadmap</span>
                                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                              </div>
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
