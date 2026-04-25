import { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Search, TrendingUp, BookOpen, Users, ArrowRight, Award, RefreshCw, Clock, Layers, Code2, Database, Shield, Palette, BarChart3, Globe, Briefcase, Cpu } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import DownloadCertificate from '../certificates/DownloadCertificate';
import apiClient from '../../api/axios';
import {
  fetchSkills,
  selectSkills,
  selectSkillsLoading,
  selectSkillsError,
} from '../../store/slices/skillsSlice';
import {
  selectEnrollments,
} from '../../store/slices/learningSlice';
import {
  startGeneration,
  completeGeneration,
  failGeneration,
  clearGeneration,
  selectGenerationById,
} from '../../store/slices/generationSlice';
import useAuth from '../../hooks/useAuth';

const SkillLearning = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [creatingSkill, setCreatingSkill] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const isMountedRef = useRef(true);
  const isInitialMount = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const activeSkillGen = useSelector(selectGenerationById('skill-learning'));

  // ── Restore / pickup generation state on mount or when state arrives ──
  useEffect(() => {
    if (!activeSkillGen) return;

    if (activeSkillGen.status === 'generating') {
      // The old API call is still in-flight. DON'T re-submit — just show
      // loading state. The old callback will dispatch completeGeneration
      // to Redux, and the reactive effect below will handle navigation.
      if (!aiLoading) {
        setSearchQuery(activeSkillGen.context?.query || '');
        setAiLoading(true);
      }
    } else if (activeSkillGen.status === 'error') {
      setSearchQuery(activeSkillGen.context?.query || '');
      setAiError(activeSkillGen.progress?.message || 'Analysis failed');
      setAiLoading(false);
    }
  }, [activeSkillGen?.status]); // Listen to status changes

  // ── Reactive effect: handle generation completing while component IS mounted ──
  // (covers the case where the old closure's API callback dispatches completeGeneration
  //  while this new component instance is already rendered)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (activeSkillGen?.status === 'complete') {
      const skillId = activeSkillGen.context?.skillId;
      dispatch(clearGeneration({ id: 'skill-learning' }));
      setAiLoading(false);
      if (skillId) {
        navigate(`/skills/${skillId}`);
      }
    }
  }, [activeSkillGen?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useAuth();
  const skills = useSelector(selectSkills);
  const loading = useSelector(selectSkillsLoading);
  const error = useSelector(selectSkillsError);
  const enrollments = useSelector(selectEnrollments);

  useEffect(() => {
    dispatch(fetchSkills({ trending: true }));
  }, [dispatch]);

  // Helper function to check if a skill is completed
  const isSkillCompleted = (skillId) => {
    // Find specialization for this skill (means all 3 levels completed)
    const specialization = enrollments.find(
      e => e.isSpecialization && (e.skillId === skillId || e.skill?._id === skillId)
    );
    return !!specialization;
  };

  const handleCourseClick = (skillId) => {
    navigate(`/skills/${skillId}`);
  };

  const handleSearchSubmit = async (e, overrideQuery = null) => {
    if (e) e.preventDefault();
    const query = (overrideQuery || searchQuery).trim();
    if (!query) return;

    // ── DEDUP GUARD: Don't start a new call if one is already in-flight ──
    if (activeSkillGen && activeSkillGen.status === 'generating') {
      console.log('🛑 [SkillLearning] Blocked duplicate search — generation already in-flight for:', activeSkillGen.label);
      return;
    }

    console.log('🚀 [SkillLearning] Starting generation for query:', query);
    setAiLoading(true);
    setAiError('');
    setAiSuggestions([]);

    // Register in global generation tracker
    dispatch(startGeneration({
      id: 'skill-learning',
      type: 'skill-learning',
      label: query,
      route: '/skills',
      context: { query }
    }));
    console.log('📦 [SkillLearning] Dispatched startGeneration');

    try {
      const response = await apiClient.post('/skills/analyze', {
        skillName: query,
        similarityThreshold: 0.8,
      });

      const result = response.data?.data;
      const skillId = result?.skill?._id || result?.savedSkillId;

      if (isMountedRef.current) {
        // Component is still mounted — handle normally
        setAiResult(result);
        dispatch(clearGeneration({ id: 'skill-learning' }));
        setAiLoading(false);

        if (skillId && (result.status === 'EXISTING' || result.status === 'GENERATED' || result.status === 'GENERATED_AND_SAVED')) {
          navigate(`/skills/${skillId}`);
        }
      } else {
        // Component unmounted — store result in Redux for the next mount to pick up.
        // The navbar indicator stays visible with status='complete' until the user returns.
        console.log('UNMOUNTED: COMPLETING GENERATION', skillId);
        dispatch(completeGeneration({ id: 'skill-learning', context: { skillId, query } }));
      }
    } catch (err) {
      const message = err.response?.data?.message
        || err.response?.data?.errors?.[0]?.message
        || err.message
        || 'Skill analysis failed. Please try again.';

      if (isMountedRef.current) {
        setAiError(message);
        setAiLoading(false);
        if (err.response?.data?.suggestions) {
          setAiSuggestions(err.response.data.suggestions);
        }
      }
      // Always update Redux (works even when unmounted)
      dispatch(failGeneration({ id: 'skill-learning', error: message }));
    } finally {
      if (isMountedRef.current) {
        setAiLoading(false);
      }
    }
  };

  const handleCreateGeneratedSkill = async () => {
    if (!aiResult?.skill || aiResult.status !== 'GENERATED') return;

    setCreatingSkill(true);
    setAiError('');

    try {
      const response = await apiClient.post('/skills/create-generated', {
        skillData: aiResult.skill,
        generationMetadata: {
          source: 'frontend_ai_search',
        },
      });

      const createdSkill = response.data?.data;
      if (createdSkill?._id) {
        dispatch(fetchSkills({ trending: true, forceRefresh: true }));
        navigate(`/skills/${createdSkill._id}`);
      }
    } catch (err) {
      setAiError(err.message || 'Failed to create generated skill');
    } finally {
      setCreatingSkill(false);
    }
  };

  const resolveMatchId = (match) => match?._id || match?.id || match?.skillId;

  const filteredSkills = searchQuery.trim()
    ? skills.filter((skill) =>
      skill.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
    : skills;

  const hasMatchingCourse = searchQuery.trim() ? filteredSkills.length > 0 : true;

  const totalPages = Math.ceil(filteredSkills.length / itemsPerPage);
  const paginatedSkills = filteredSkills.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const getAiResultLevels = (skill) => {
    if (!skill) return [];
    const levels = Array.isArray(skill.levels) ? skill.levels : [];

    return levels.map((lvl) => {
      const label = lvl.title || lvl.level || lvl.name || 'Level';
      const directTopics = Array.isArray(lvl.topics) ? lvl.topics.length : 0;
      const moduleTopics = Array.isArray(lvl.modules)
        ? lvl.modules.reduce((sum, mod) => sum + (Array.isArray(mod.topics) ? mod.topics.length : 0), 0)
        : 0;

      return {
        label,
        topics: directTopics + moduleTopics,
      };
    });
  };

  const getSkillIcon = (skill) => {
    const text = `${skill?.name || ''} ${skill?.category || ''}`.toLowerCase();

    if (text.includes('web') || text.includes('frontend') || text.includes('react') || text.includes('ui')) return Globe;
    if (text.includes('data') || text.includes('sql') || text.includes('database')) return Database;
    if (text.includes('security') || text.includes('cyber')) return Shield;
    if (text.includes('design') || text.includes('ux') || text.includes('figma')) return Palette;
    if (text.includes('ai') || text.includes('ml') || text.includes('machine learning')) return Cpu;
    if (text.includes('analytics') || text.includes('analysis')) return BarChart3;
    if (text.includes('business') || text.includes('management') || text.includes('product')) return Briefcase;
    return Code2;
  };

  const formatDurationRange = (totalHours) => {
    const hours = Number(totalHours || 0);
    if (!Number.isFinite(hours) || hours <= 0) return '--';

    if (hours >= 160) {
      const minMonths = Math.max(1, Math.floor(hours / 160));
      const maxMonths = Math.max(minMonths, Math.ceil(hours / 160));
      return minMonths === maxMonths ? `${minMonths} months` : `${minMonths}-${maxMonths} months`;
    }

    if (hours >= 40) {
      const minWeeks = Math.max(1, Math.floor(hours / 40));
      const maxWeeks = Math.max(minWeeks, Math.ceil(hours / 40));
      return minWeeks === maxWeeks ? `${minWeeks} weeks` : `${minWeeks}-${maxWeeks} weeks`;
    }

    if (hours >= 8) {
      const minDays = Math.max(1, Math.floor(hours / 8));
      const maxDays = Math.max(minDays, Math.ceil(hours / 8));
      return minDays === maxDays ? `${minDays} days` : `${minDays}-${maxDays} days`;
    }

    return `${Math.max(1, Math.round(hours))}h`;
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row font-sans text-neutral-800 antialiased selection:bg-neutral-200">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 lg:py-10 pt-20 lg:pt-10 w-full overflow-x-hidden">
        <div className="max-w-7xl mx-auto space-y-10">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs uppercase tracking-[0.4em] text-gray-500 mb-2">
                Explore
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 mb-2">
                Skill Learning
              </h1>
              <p className="text-gray-600 mt-2">
                Find and enroll in your next career-defining course or let AI generate a personalized learning path.
              </p>
            </div>

          </div>

          {/* Search Bar */}
          <div className="w-full">
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-pink-500/20 rounded-[2rem] blur-xl opacity-50 group-focus-within:opacity-100 transition-opacity duration-500"></div>
              <form onSubmit={handleSearchSubmit} className="relative flex items-center bg-white border border-neutral-200/80 rounded-[2rem] p-2 shadow-lg shadow-neutral-200/20 focus-within:ring-4 focus-within:ring-indigo-500/10 focus-within:border-indigo-300/50 transition-all duration-500">
                <div className="pl-5 flex items-center justify-center">
                  <Search className="w-5 h-5 text-indigo-400" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setAiError('');
                    setAiSuggestions([]);
                    setCurrentPage(1);
                    if (!e.target.value.trim()) {
                      setAiResult(null);
                    }
                  }}
                  placeholder="What do you want to learn today?"
                  className="w-full pl-4 pr-36 py-3.5 bg-transparent border-none text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-0 text-base lg:text-lg font-medium"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !searchQuery.trim()}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-6 py-3 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 transition-all duration-300 font-semibold text-sm flex items-center justify-center gap-2 min-w-[140px] shadow-md shadow-indigo-600/20 hover:shadow-lg hover:shadow-indigo-600/30"
                >
                  {aiLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>{hasMatchingCourse ? 'Analyzing' : 'Generating'}</span>
                    </div>
                  ) : (
                    <span>{hasMatchingCourse ? 'Find Course' : 'Create Course'}</span>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* AI Generation & Search Status Panel */}
          {(aiLoading || aiError || aiResult) && (
            <div className="w-full bg-white border border-neutral-200/60 rounded-[2rem] shadow-xl shadow-neutral-200/30 relative overflow-hidden flex flex-col min-h-[350px] transition-all duration-500 group">
              {/* Decorative top gradient line */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-80"></div>

              {/* === LOADING STATE === */}
              {aiLoading && (
                <div className="p-10 md:p-16 flex flex-col items-center justify-center m-auto w-full animate-in zoom-in-[0.98] fade-in duration-700">
                  <div className="relative w-20 h-20 mb-8 flex items-center justify-center">
                    <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                    <div className="w-8 h-8 bg-indigo-500 rounded-full animate-pulse blur-sm opacity-50"></div>
                  </div>

                  <h3 className="text-3xl font-semibold text-neutral-900 mb-3 tracking-tight">
                    {hasMatchingCourse ? 'Analyzing Knowledge Graph' : 'Architecting Curriculum'}
                  </h3>
                  <p className="text-neutral-500 max-w-lg mx-auto text-base text-center leading-relaxed">
                    {!hasMatchingCourse
                      ? `Designing a comprehensive learning path for "${searchQuery}". This usually takes 30-45 seconds.`
                      : `Scanning the catalog for the best matches for "${searchQuery}"...`}
                  </p>

                  {!hasMatchingCourse && (
                    <div className="w-full max-w-md mt-10 p-1 bg-neutral-100/80 rounded-full overflow-hidden shadow-inner">
                      <div className="h-2 w-1/3 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full animate-[slide-right_2s_ease-in-out_infinite_alternate] shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
                    </div>
                  )}
                </div>
              )}

              {/* === ERROR STATE === */}
              {!aiLoading && aiError && (
                <div className="p-10 md:p-16 flex flex-col items-center justify-center m-auto text-center animate-in fade-in zoom-in-[0.98] duration-500">
                  {aiSuggestions && aiSuggestions.length > 0 ? (
                    /* Soft rejection (too_broad) — amber styling */
                    <>
                      <div className="w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center mb-6 border-8 border-amber-50/50 shadow-inner">
                        <span className="text-amber-500 text-3xl font-bold">?</span>
                      </div>
                      <h3 className="text-2xl font-bold text-neutral-900 mb-3">Be More Specific</h3>
                    </>
                  ) : (
                    /* Hard rejection (invalid) — red styling */
                    <>
                      <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center mb-6 border-8 border-red-50/50 shadow-inner">
                        <span className="text-red-500 text-3xl font-bold">!</span>
                      </div>
                      <h3 className="text-2xl font-bold text-neutral-900 mb-3">Invalid Input</h3>
                    </>
                  )}
                  <p className="text-neutral-500 max-w-md mb-8 text-base">{aiError}</p>

                  {aiSuggestions && aiSuggestions.length > 0 && (
                    <div className="mb-8 w-full max-w-md">
                      <h4 className="text-sm font-semibold text-neutral-700 mb-3">Try one of these:</h4>
                      <div className="flex flex-wrap gap-2 justify-center">
                        {aiSuggestions.map((sug, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              setSearchQuery(sug);
                              setAiError('');
                              setAiSuggestions([]);
                              // Auto-submit with the selected suggestion
                              handleSearchSubmit(null, sug);
                            }}
                            className="px-4 py-2 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-lg hover:bg-indigo-100 hover:border-indigo-200 transition-colors text-sm font-medium shadow-sm"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-center gap-4">
                    <button
                      onClick={() => {
                        setAiError('');
                        setSearchQuery('');
                      }}
                      className="px-8 py-3.5 bg-neutral-100 text-neutral-700 rounded-xl font-medium hover:bg-neutral-200 transition-colors"
                    >
                      Clear Search
                    </button>
                    <button
                      onClick={(e) => handleSearchSubmit(e)}
                      className="flex items-center gap-2 px-8 py-3.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Try Again
                    </button>
                  </div>
                </div>
              )}

              {/* === RESULT STATE === */}
              {!aiLoading && aiResult && (
                <div className="p-8 md:p-12 animate-in fade-in duration-700 relative z-10 w-full h-full flex flex-col">
                  {(aiResult.status === 'GENERATED' || aiResult.status === 'GENERATED_AND_SAVED') && aiResult.skill ? (
                    <>
                      <div className="flex items-center gap-2 mb-4">
                        <span className="px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 text-xs font-bold uppercase tracking-widest flex items-center gap-2 shadow-sm">
                          <span className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(99,102,241,0.8)]"></span>
                          {aiResult.status === 'GENERATED_AND_SAVED' ? 'AI Roadmap Ready' : 'AI Analysis Complete'}
                        </span>
                      </div>

                      <h3 className="text-3xl lg:text-4xl font-bold text-neutral-900 mb-8 tracking-tight">
                        {aiResult.skill.name || 'New custom learning roadmap'}
                      </h3>

                      <div className="grid gap-5 sm:grid-cols-3 mb-10">
                        {getAiResultLevels(aiResult.skill).map((lvl, idx) => (
                          <div
                            key={`${lvl.label}-${idx}`}
                            className="relative overflow-hidden rounded-2xl border border-neutral-100 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-shadow duration-300 group/card"
                          >
                            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover/card:opacity-10 transition-opacity duration-300">
                              <BookOpen className="w-20 h-20 text-indigo-900 -mr-6 -mt-6 transform rotate-12" />
                            </div>
                            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-3 flex items-center gap-2 relative z-10">
                              <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded-md font-black">0{idx + 1}</span> {lvl.label}
                            </p>
                            <p className="text-base font-semibold text-neutral-800 relative z-10">
                              {lvl.topics} core topics mapped
                            </p>
                          </div>
                        ))}
                        {getAiResultLevels(aiResult.skill).length === 0 && (
                          <div className="col-span-3 rounded-2xl border border-slate-100 bg-slate-50 p-5 text-sm text-slate-500">
                            A dynamic roadmap has been uniquely generated for this course length.
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col mt-auto pt-6 border-t border-slate-100 sm:flex-row sm:items-center justify-between gap-4">
                        <p className="text-[13px] text-slate-500 max-w-[250px] leading-relaxed">
                          Begin exploring the curriculum, unlock resources, and attempt skill checks.
                        </p>
                        {aiResult.status === 'GENERATED' ? (
                          <button
                            type="button"
                            onClick={handleCreateGeneratedSkill}
                            disabled={creatingSkill}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 text-[13px] font-bold tracking-wide transition-all min-w-[200px] shadow-sm shadow-indigo-200"
                          >
                            <span>{creatingSkill ? 'Publishing Path...' : 'Create Roadmap'}</span>
                            <ArrowRight className="w-4 h-4 ml-1" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => aiResult?.skill?._id && navigate(`/skills/${aiResult.skill._id}`)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 text-[13px] font-bold tracking-wide transition-all min-w-[200px] shadow-sm shadow-indigo-200"
                          >
                            <span>Explore Syllabus</span>
                            <ArrowRight className="w-4 h-4 ml-1" />
                          </button>
                        )}
                      </div>
                    </>
                  ) : aiResult.status === 'AMBIGUOUS' && Array.isArray(aiResult.matches) ? (
                    <>
                      <div className="flex items-center gap-2 mb-4">
                        <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold uppercase tracking-wider border border-amber-100/50">
                          Similar Matches Found
                        </span>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-6">Did you mean one of these existing courses?</h3>
                      <div className="space-y-3 mb-6">
                        {aiResult.matches.slice(0, 5).map((match, index) => {
                          const matchId = resolveMatchId(match);
                          return (
                            <button
                              key={matchId || index}
                              onClick={() => matchId && navigate(`/skills/${matchId}`)}
                              className="w-full group text-left px-5 py-4 rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-md bg-white hover:bg-slate-50 transition-all flex justify-between items-center"
                            >
                              <span className="text-sm font-semibold text-slate-700 group-hover:text-blue-700 transition-colors">
                                {match?.name || match?.title || `Match ${index + 1}`}
                              </span>
                              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 transition-colors" />
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-auto pt-5 border-t border-slate-100 flex items-center justify-between">
                        <button
                          onClick={() => {
                            setAiResult(null);
                            setSearchQuery('');
                          }}
                          className="text-sm text-gray-500 hover:text-gray-900 transition-colors font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="max-w-sm m-auto text-center">
                      <div className="flex items-center justify-center gap-2 mb-3">
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wider border border-slate-200/50">
                          Processing Status
                        </span>
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">{aiResult.status}</h3>
                      <p className="text-sm text-slate-500">The AI is currently evaluating the requested course name.</p>
                      <button
                        onClick={() => {
                          setAiResult(null);
                          setSearchQuery('');
                        }}
                        className="mt-6 px-6 py-2.5 bg-slate-100/80 text-slate-700 rounded-xl font-semibold hover:bg-slate-200/80 transition-colors text-sm"
                      >
                        Reset Search
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Trending / Catalog Grid Section (Hidden during AI generation/search processing) */}
          {!(aiLoading || aiError || aiResult) && (
            <div className="mb-8 animate-in fade-in duration-500 slide-in-from-bottom-4">
              <div className="flex items-center justify-between bg-white rounded-t-2xl px-6 py-5 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-800">
                  {searchQuery.trim() ? "Search Results" : "Trending Courses"}
                </h2>
                {/* <button
                  onClick={() => navigate('/skills/catalog')}
                  className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 transition-colors"
                >
                  Browse catalog <ArrowRight className="w-4 h-4" />
                </button> */}
              </div>

              {loading && (
                <div className="bg-white border border-t-0 border-slate-200 rounded-b-2xl p-6 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                      <div key={i} className="bg-slate-50 border border-slate-200 rounded-2xl p-6 h-[260px] flex flex-col animate-pulse">
                        <div className="flex justify-between items-start mb-5 relative z-10">
                          <div className="w-12 h-12 rounded-xl bg-slate-200"></div>
                        </div>
                        <div>
                          <div className="h-6 w-3/4 bg-slate-300 rounded mb-2"></div>
                          <div className="h-4 w-full bg-slate-200 rounded mb-2"></div>
                          <div className="h-4 w-4/5 bg-slate-200 rounded"></div>
                        </div>
                        <div className="mt-auto pt-5 border-t border-slate-100 flex items-center justify-between">
                          <div className="h-4 w-24 bg-slate-200 rounded"></div>
                          <div className="h-4 w-16 bg-slate-200 rounded"></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {error && (
                <div className="bg-white border border-t-0 border-red-200 rounded-b-2xl p-6 text-center shadow-sm">
                  <p className="text-red-500 font-medium">{error}</p>
                </div>
              )}

              {!loading && !error && filteredSkills.length === 0 && (
                <div className="bg-white border border-t-0 border-slate-200 rounded-b-2xl p-12 text-center shadow-sm">
                  <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500 font-medium">No courses found matching your criteria</p>
                </div>
              )}

              {!loading && !error && filteredSkills.length > 0 && (
                <div className="bg-white border border-t-0 border-slate-200 rounded-b-2xl p-6 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {paginatedSkills.map((skill, idx) => {
                      const completed = isSkillCompleted(skill._id);
                      const SkillIcon = getSkillIcon(skill);
                      const levels = Array.isArray(skill.levels) ? skill.levels : [];
                      const levelCount = levels.length || 3;
                      const totalTopics = levels.reduce((sum, lvl) => {
                        const directTopics = Array.isArray(lvl?.topics) ? lvl.topics.length : 0;
                        const moduleTopics = Array.isArray(lvl?.modules)
                          ? lvl.modules.reduce((moduleSum, module) => {
                            const moduleDirectTopics = Array.isArray(module?.topics) ? module.topics.length : 0;
                            const moduleBlueprintTopics = Array.isArray(module?.topicBlueprints) ? module.topicBlueprints.length : 0;
                            return moduleSum + Math.max(moduleDirectTopics, moduleBlueprintTopics);
                          }, 0)
                          : 0;
                        return sum + directTopics + moduleTopics;
                      }, 0);
                      const totalEstimatedHoursFromLevels = levels.reduce((sum, lvl) => {
                        const hours = Number(lvl?.estimatedTime?.hours || 0);
                        const minutes = Number(lvl?.estimatedTime?.minutes || 0);
                        return sum + hours + Math.round(minutes / 60);
                      }, 0);
                      const totalEstimatedHours = totalEstimatedHoursFromLevels > 0
                        ? totalEstimatedHoursFromLevels
                        : (
                          Number(skill?.totalEstimatedTime?.hours || 0)
                          + Math.round(Number(skill?.totalEstimatedTime?.minutes || 0) / 60)
                        );
                      const durationLabel = formatDurationRange(totalEstimatedHours);
                      const tones = [
                        { accent: 'bg-indigo-600', text: 'text-indigo-700', soft: 'bg-indigo-50', border: 'border-indigo-100' },
                        { accent: 'bg-blue-600', text: 'text-blue-700', soft: 'bg-blue-50', border: 'border-blue-100' },
                        { accent: 'bg-violet-600', text: 'text-violet-700', soft: 'bg-violet-50', border: 'border-violet-100' },
                      ];
                      const colorTheme = tones[(skill.name?.length || idx) % tones.length];

                      return (
                        <div
                          key={skill._id}
                          onClick={() => handleCourseClick(skill._id)}
                          className="group bg-white border border-slate-200 rounded-2xl hover:border-slate-300 hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col h-full"
                        >
                          <div className="p-6 border-b border-slate-100">
                            <div className="flex items-center justify-between gap-3 mb-3">
                              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colorTheme.accent}`}>
                                <SkillIcon className="w-5 h-5 text-white" />
                              </div>
                              {completed ? (
                                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                                  <Award className="w-3.5 h-3.5" /> Completed
                                </div>
                              ) : (
                                <div className="text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1 border border-slate-200 text-slate-600 bg-slate-50">
                                  <Users className="w-3.5 h-3.5" />
                                  {skill.enrollmentCount ? `${skill.enrollmentCount} enrolled` : 'Trending'}
                                </div>
                              )}
                            </div>
                            <h3 className="text-xl font-semibold text-slate-900 leading-tight tracking-tight capitalize line-clamp-2">{skill.name}</h3>
                            <p className="text-slate-600 text-sm mt-2 line-clamp-2 leading-relaxed">
                              {skill.description || 'Structured roadmap with guided modules and practical milestones.'}
                            </p>
                          </div>

                          <div className="p-6 flex flex-col flex-1">
                            <div className="grid grid-cols-3 gap-3 mb-5">
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Levels</p>
                                <p className="text-sm font-semibold text-slate-800 mt-0.5">{levelCount}</p>
                              </div>
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Topics</p>
                                <p className="text-sm font-semibold text-slate-800 mt-0.5">{totalTopics || '--'}</p>
                              </div>
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Duration</p>
                                <p className="text-sm font-semibold text-slate-800 mt-0.5">{durationLabel}</p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs text-slate-600 mb-5">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${colorTheme.soft} ${colorTheme.border} ${colorTheme.text} font-semibold uppercase tracking-wide`}>
                                <Layers className="w-3.5 h-3.5" />
                                {skill.category || 'Development'}
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <Clock className="w-3.5 h-3.5" />
                                Self-paced
                              </span>
                            </div>

                            <div className="mt-auto pt-4 border-t border-slate-100">
                              {completed ? (
                                <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-between items-center gap-3">
                                  <span className="text-sm font-semibold text-emerald-700">Certificate ready</span>
                                  <DownloadCertificate
                                    skillId={skill._id}
                                    skillName={skill.name}
                                    progress={100}
                                    compact={true}
                                  />
                                </div>
                              ) : (
                                <div className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl border border-slate-300 text-slate-800 font-semibold text-sm bg-white group-hover:bg-slate-50 transition-colors">
                                  <span>Start Learning</span>
                                  <ArrowRight className="w-4 h-4" />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {totalPages > 1 && (
                    <div className="mt-8 flex justify-center items-center gap-2">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium shadow-sm"
                      >
                        Previous
                      </button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: totalPages }).map((_, idx) => {
                          const page = idx + 1;
                          return (
                            <button
                              key={page}
                              onClick={() => setCurrentPage(page)}
                              className={`w-10 h-10 rounded-xl text-sm font-semibold transition flex items-center justify-center shadow-sm ${currentPage === page
                                ? 'bg-indigo-600 border border-indigo-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                              {page}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium shadow-sm"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>)}
        </div>
      </main>
    </div>
  );
};

export const SkillLearningSkeleton = () => {
  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row font-sans text-neutral-800 antialiased selection:bg-neutral-200">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 lg:py-10 pt-20 lg:pt-10 w-full overflow-x-hidden">
        <div className="max-w-7xl mx-auto space-y-10">
          {/* Header Skeleton */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-200 border border-slate-300 w-24 h-6 animate-pulse"></div>
              <div className="h-10 w-64 bg-slate-200 rounded animate-pulse"></div>
              <div className="h-5 w-full max-w-md bg-slate-200 rounded animate-pulse"></div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 md:px-6 md:py-5 flex items-center gap-4 w-48">
              <div className="w-12 h-12 rounded-full bg-slate-100 animate-pulse"></div>
              <div className="space-y-2">
                <div className="h-3 w-16 bg-slate-100 rounded"></div>
                <div className="h-6 w-10 bg-slate-100 rounded"></div>
              </div>
            </div>
          </div>

          {/* Search Bar Skeleton */}
          <div className="relative max-w-2xl group animate-pulse">
            <div className="absolute inset-0 bg-slate-200 blur-xl opacity-20 rounded-3xl" />
            <div className="relative flex items-center w-full h-16 bg-white border border-slate-200 rounded-2xl shadow-sm px-5">
              <div className="w-6 h-6 bg-slate-200 rounded-full"></div>
              <div className="ml-4 h-4 w-1/3 bg-slate-200 rounded"></div>
              <div className="ml-auto w-24 h-10 bg-slate-200 rounded-xl"></div>
            </div>
          </div>

          {/* Cards Grid Skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-2xl p-6 h-[260px] flex flex-col animate-pulse">
                <div className="flex justify-between items-start mb-5 relative z-10">
                  <div className="w-12 h-12 rounded-xl bg-slate-200"></div>
                </div>
                <div>
                  <div className="h-6 w-3/4 bg-slate-300 rounded mb-2"></div>
                  <div className="h-4 w-full bg-slate-200 rounded mb-2"></div>
                  <div className="h-4 w-4/5 bg-slate-200 rounded"></div>
                </div>
                <div className="mt-auto pt-5 border-t border-slate-100 flex items-center justify-between">
                  <div className="h-4 w-24 bg-slate-200 rounded"></div>
                  <div className="h-4 w-16 bg-slate-200 rounded"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default SkillLearning;
