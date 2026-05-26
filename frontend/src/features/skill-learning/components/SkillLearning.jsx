import { useState, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Search, TrendingUp, BookOpen, Users, ArrowRight, Award, RefreshCw, Clock, Layers, Code2, Database, Shield, Palette, BarChart3, Globe, Briefcase, Cpu, Check } from 'lucide-react';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import DownloadCertificate from '../../certificates/components/DownloadCertificate';
import apiClient from '../../../api/axios';
import {
  fetchSkills,
  selectSkillsLoading,
  selectSkillsError,
  makeSelectSkillListByKey,
  startSkillGeneration,
  finishSkillGeneration,
  failSkillGeneration,
  dismissSkillGeneration,
  selectSkillGeneration,
} from '../store/skillsSlice';
import {
  fetchEnrollments,
  selectEnrollments,
} from '../store/learningSlice';
import useAuth from '../../../hooks/useAuth';

const SkillLearning = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [creatingSkill, setCreatingSkill] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const itemsPerPage = 6;

  const { clerkUser } = useAuth();
  const catalogSkills = useSelector(makeSelectSkillListByKey('all'));
  const loading = useSelector(selectSkillsLoading);
  const error = useSelector(selectSkillsError);
  const enrollments = useSelector(selectEnrollments);
  const skillGeneration = useSelector(selectSkillGeneration);
  const isGlobalSkillGenerating = Boolean(skillGeneration?.isGenerating);

  // Track whether this component is still mounted when async handlers complete.
  // navigate() from react-router works even after unmount, so we must guard it.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    dispatch(fetchSkills({ trending: false }));
  }, [dispatch]);

  useEffect(() => {
    const clerkUserId = clerkUser?.id;
    if (!clerkUserId) return;

    dispatch(fetchEnrollments({ clerkUserId, forceRefresh: true }));
  }, [dispatch, clerkUser?.id]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategories]);

  useEffect(() => {
    if (!isGlobalSkillGenerating) return;
    const panel = document.getElementById('skill-generation-panel');
    if (panel) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [isGlobalSkillGenerating]);

  useEffect(() => {
    if (skillGeneration?.status !== 'failed' || !skillGeneration?.error) return;

    // Sync Redux failed state into local component state so the error UI displays correctly
    setAiError(skillGeneration.error.message || 'Skill generation failed. Please try again.');
    if (skillGeneration.skillName) {
      setSearchQuery(skillGeneration.skillName);
    }
    
    // Clear Redux state so the navbar card is dismissed
    dispatch(dismissSkillGeneration());
  }, [
    skillGeneration?.status,
    skillGeneration?.error,
    skillGeneration?.skillName,
    dispatch,
  ]);

  // Helper function to check if a skill is completed
  const isSkillCompleted = (skillId) => {
    return enrollments.some(
      e => (e.isSpecialization || e.status === 'COMPLETED') && (e.skillId === skillId || e.skill?._id === skillId || e.skill === skillId)
    );
  };

  // Helper function to check if a user is enrolled in a skill
  const isSkillEnrolled = (skillId) => {
    return enrollments.some(
      e => (!e.isSpecialization && e.status !== 'COMPLETED') && (e.skillId === skillId || e.skill?._id === skillId || e.skill === skillId)
    );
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
    dispatch(startSkillGeneration({
      skillName: query,
      phase: 'analyzing',
      message: 'Analyzing skill',
    }));

    // Track whether this handler already dispatched a terminal generation action.
    // The finally block uses this to avoid a redundant dismiss that would wipe
    // a DONE or FAILED indicator from the navbar before the user sees it.
    let generationHandled = false;

    try {
      const response = await apiClient.post('/skills/analyze', {
        skillName: query,
        similarityThreshold: 0.8,
      });

      const result = response.data?.data;
      setAiResult(result);

      const skillId = result?.skill?._id || result?.savedSkillId;
      if (skillId && (result.status === 'EXISTING' || result.status === 'GENERATED' || result.status === 'GENERATED_AND_SAVED')) {
        generationHandled = true;
        if (isMountedRef.current) {
          // User is still on the /skills page — navigate immediately and clear tracking.
          dispatch(dismissSkillGeneration());
          navigate(`/skills/${skillId}`);
        } else {
          // User navigated away — store the target url and show DONE in navbar.
          dispatch(finishSkillGeneration({ targetUrl: `/skills/${skillId}` }));
        }
      }
    } catch (err) {
      const message = err.response?.data?.message
        || err.response?.data?.errors?.[0]?.message
        || err.message
        || 'Skill analysis failed. Please try again.';
      setAiError(message);
      // Always dispatch failSkillGeneration so the navbar shows FAILED regardless
      // of whether the user is still on this page or has navigated away.
      generationHandled = true;
      dispatch(failSkillGeneration({ message }));
    } finally {
      setAiLoading(false);
      // Only dismiss if the try/catch block didn't already dispatch a terminal action.
      // Calling dismiss after finish/fail would wipe the navbar indicator immediately.
      if (!generationHandled) {
        dispatch(dismissSkillGeneration());
      }
    }
  };

  const handleCreateGeneratedSkill = async () => {
    if (!aiResult?.skill || aiResult.status !== 'GENERATED') return;

    setCreatingSkill(true);
    setAiError('');
    dispatch(startSkillGeneration({
      skillName: aiResult?.skill?.name || aiResult?.skill?.title || 'Skill Learning',
      phase: 'publishing',
      message: 'Publishing roadmap',
    }));

    let generationHandled = false;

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
        generationHandled = true;
        if (isMountedRef.current) {
          dispatch(dismissSkillGeneration());
          navigate(`/skills/${createdSkill._id}`);
        } else {
          dispatch(finishSkillGeneration({ targetUrl: `/skills/${createdSkill._id}` }));
        }
      }
    } catch (err) {
      const message = err.message || 'Failed to create generated skill';
      setAiError(message);
      generationHandled = true;
      dispatch(failSkillGeneration({ message }));
    } finally {
      setCreatingSkill(false);
      if (!generationHandled) {
        dispatch(dismissSkillGeneration());
      }
    }
  };

  const resolveMatchId = (match) => match?._id || match?.id || match?.skillId;

  const activeSkills = catalogSkills;

  const availableCategories = useMemo(() => {
    const categorySet = new Set();
    catalogSkills.forEach((skill) => {
      const category = (skill?.category || 'Uncategorized').trim();
      if (category) categorySet.add(category);
    });
    return Array.from(categorySet).sort((a, b) => a.localeCompare(b));
  }, [catalogSkills]);

  const filteredSkills = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    let next = activeSkills;

    if (query) {
      next = next.filter((skill) => skill.name.toLowerCase().includes(query));
    }

    if (selectedCategories.length > 0) {
      const selected = new Set(selectedCategories.map((cat) => cat.toLowerCase()));
      next = next.filter((skill) => {
        const category = (skill?.category || 'Uncategorized').toLowerCase();
        return selected.has(category);
      });
    }

    return next;
  }, [activeSkills, searchQuery, selectedCategories]);

  const matchingSkills = useMemo(() => {
    const source = catalogSkills.length > 0 ? catalogSkills : activeSkills;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return source;
    return source.filter((skill) => skill.name.toLowerCase().includes(query));
  }, [activeSkills, catalogSkills, searchQuery]);

  const hasMatchingCourse = searchQuery.trim() ? matchingSkills.length > 0 : true;
  const isAiLoading = aiLoading || isGlobalSkillGenerating;
  const showAiPanel = isAiLoading || aiError || aiResult;
  const activeSkillQuery = searchQuery.trim() || skillGeneration?.skillName || 'this skill';
  const globalPhase = skillGeneration?.phase;
  const loadingTitle = isGlobalSkillGenerating
    ? (globalPhase === 'publishing' ? 'Publishing Learning Path' : 'Analyzing Skill')
    : (hasMatchingCourse ? 'Analyzing Knowledge Graph' : 'Architecting Curriculum');
  const loadingDescription = isGlobalSkillGenerating
    ? (skillGeneration.message || 'Preparing your learning path...')
    : (!hasMatchingCourse
      ? `Designing a comprehensive learning path for "${activeSkillQuery}". This usually takes 30-45 seconds.`
      : `Scanning the catalog for the best matches for "${activeSkillQuery}"...`);
  const showProgressTrack = isGlobalSkillGenerating
    ? globalPhase === 'publishing'
    : !hasMatchingCourse;

  const totalPages = Math.ceil(filteredSkills.length / itemsPerPage);
  const paginatedSkills = filteredSkills.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const toggleCategory = (category) => {
    setSelectedCategories((prev) => {
      if (prev.includes(category)) {
        return prev.filter((item) => item !== category);
      }
      return [...prev, category];
    });
  };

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
          {showAiPanel && (
            <div id="skill-generation-panel" className="w-full bg-white border border-neutral-200/60 rounded-[2rem] shadow-xl shadow-neutral-200/30 relative overflow-hidden flex flex-col min-h-[350px] transition-all duration-500 group">
              {/* Decorative top gradient line */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-80"></div>

              {/* === LOADING STATE === */}
              {isAiLoading && (
                <div className="p-10 md:p-16 flex flex-col items-center justify-center m-auto w-full animate-in zoom-in-[0.98] fade-in duration-700">
                  <div className="relative w-20 h-20 mb-8 flex items-center justify-center">
                    <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                    <div className="w-8 h-8 bg-indigo-500 rounded-full animate-pulse blur-sm opacity-50"></div>
                  </div>

                  <h3 className="text-3xl font-semibold text-neutral-900 mb-3 tracking-tight">
                    {loadingTitle}
                  </h3>
                  <p className="text-neutral-500 max-w-lg mx-auto text-base text-center leading-relaxed">
                    {loadingDescription}
                  </p>

                  {showProgressTrack && (
                    <div className="w-full max-w-md mt-10 p-1 bg-neutral-100/80 rounded-full overflow-hidden shadow-inner">
                      <div className="h-2 w-1/3 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full animate-[slide-right_2s_ease-in-out_infinite_alternate] shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
                    </div>
                  )}
                </div>
              )}

              {/* === ERROR STATE === */}
              {!isAiLoading && aiError && (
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
              {!isAiLoading && aiResult && (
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
              <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-t-2xl px-6 py-5 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    {searchQuery.trim() ? 'Search Results' : 'Browse Catalog'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Browse verified courses and filter by category.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`px-4 py-2 text-sm font-semibold border rounded-xl transition-all duration-200 flex items-center gap-2 ${
                    showFilters 
                      ? 'bg-slate-100 border-slate-200 text-slate-700 shadow-inner' 
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm'
                  }`}
                >
                  <Layers className={`w-4 h-4 ${showFilters ? 'text-indigo-500' : 'text-slate-400'}`} />
                  {showFilters ? 'Hide Filters' : 'Filters'}
                </button>
              </div>

              {showFilters && availableCategories.length > 0 && (
                <div className="bg-slate-50/50 border-x border-b border-slate-200 px-6 py-6 transition-all duration-300 animate-in slide-in-from-top-2 fade-in">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">Categories</h3>
                    {selectedCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategories([])}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {availableCategories.map((category) => {
                      const isSelected = selectedCategories.includes(category);
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => toggleCategory(category)}
                          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 border flex items-center gap-2 ${
                            isSelected
                              ? 'bg-transparent border-indigo-400 text-indigo-700 shadow-sm'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 hover:shadow-sm'
                          }`}
                        >
                          {isSelected && <Check className="w-4 h-4" />}
                          {category}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                      const enrolled = isSkillEnrolled(skill._id);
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
                              ) : enrolled ? (
                                <div className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                                  <BookOpen className="w-3.5 h-3.5" /> Enrolled
                                </div>
                              ) : (
                                <div className="text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1 border border-slate-200 text-slate-600 bg-slate-50">
                                  <Users className="w-3.5 h-3.5" />
                                  {skill.enrollmentCount ? `${skill.enrollmentCount} enrolled` : 'Course'}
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
                              ) : enrolled ? (
                                <div className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl border border-indigo-200 text-indigo-700 font-semibold text-sm bg-indigo-50 group-hover:bg-indigo-100 transition-colors">
                                  <span>Continue Learning</span>
                                  <ArrowRight className="w-4 h-4" />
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
