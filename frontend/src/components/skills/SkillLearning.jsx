import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Search, TrendingUp, BookOpen, Users, ArrowRight, Award, RefreshCw } from 'lucide-react';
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
  fetchEnrollments,
  selectEnrollments,
} from '../../store/slices/learningSlice';
import useAuth from '../../hooks/useAuth';

const SkillLearning = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [creatingSkill, setCreatingSkill] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const { clerkUser, dataLoaded } = useAuth();
  const skills = useSelector(selectSkills);
  const loading = useSelector(selectSkillsLoading);
  const error = useSelector(selectSkillsError);
  const enrollments = useSelector(selectEnrollments);

  useEffect(() => {
    dispatch(fetchSkills({ trending: true }));
  }, [dispatch]);

  useEffect(() => {
    if (dataLoaded && clerkUser?.id) {
      dispatch(fetchEnrollments(clerkUser.id));
    }
  }, [dataLoaded, clerkUser?.id, dispatch]);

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

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setAiLoading(true);
    setAiError('');

    try {
      const response = await apiClient.post('/skills/analyze', {
        skillName: query,
        similarityThreshold: 0.8,
      });

      const result = response.data?.data;
      setAiResult(result);

      // Navigate directly to course overview when we have a concrete skill
      const skillId = result?.skill?._id || result?.savedSkillId;
      if (skillId && (result.status === 'EXISTING' || result.status === 'GENERATED' || result.status === 'GENERATED_AND_SAVED')) {
        navigate(`/skills/${skillId}`);
      }
    } catch (err) {
      const message = err.response?.data?.message
        || err.response?.data?.errors?.[0]?.message
        || err.message
        || 'Skill analysis failed. Please try again.';
      setAiError(message);
    } finally {
      setAiLoading(false);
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
        dispatch(fetchSkills({ trending: true }));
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

  const getMonogram = (name) => {
    if (!name) return 'CS';
    const words = name.replace(/[^a-zA-Z0-9 ]/g, '').split(' ').filter(w => w.length > 0);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.charAt(0).toUpperCase();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="w-full mb-8 text-left">
            <p className="text-xs uppercase tracking-[0.3em] text-gray-500 mb-1">Explore</p>
            <h1 className="text-2xl lg:text-3xl font-semibold text-gray-900">
              Skill Learning
            </h1>
            <p className="text-gray-600 text-sm mt-1">
              Find and enroll in your next career-defining course or let AI generate one for you.
            </p>
          </div>

          {/* Search Bar */}
          <div className="mb-10 w-full">
            <div className="bg-white border border-slate-200 rounded-[1.5rem] p-2 shadow-sm focus-within:ring-4 focus-within:ring-slate-100 focus-within:border-slate-300 transition-all">
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setAiError('');
                    setCurrentPage(1);
                    if (!e.target.value.trim()) {
                      setAiResult(null);
                    }
                  }}
                  placeholder="What do you want to learn today?"
                  className="w-full pl-14 pr-[150px] py-4 bg-transparent border-none text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-0 text-base lg:text-lg transition-all"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !searchQuery.trim()}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 disabled:opacity-50 disabled:hover:bg-gray-900 transition-all font-medium text-sm tracking-wide flex items-center justify-center gap-2 min-w-[140px] shadow-sm"
                >
                  {aiLoading ? (
                     <div className="flex items-center gap-2">
                       <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                       <span>{hasMatchingCourse ? 'Analyzing' : 'Generating'}</span>
                     </div>
                  ) : (
                    <span>{hasMatchingCourse ? 'Find Course' : 'Generate Course'}</span>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* AI Generation & Search Status Panel */}
          {(aiLoading || aiError || aiResult) && (
            <div className="mb-10 w-full bg-white border border-slate-200 rounded-[1.5rem] shadow-sm relative overflow-hidden flex flex-col min-h-[300px] transition-all duration-500">
              
              {/* === LOADING STATE === */}
              {aiLoading && (
                <div className="p-8 md:p-12 flex flex-col items-center justify-center m-auto w-full animate-in fade-in zoom-in-95 duration-500">
                  {/* Clean Status Badge */}
                  <div className="inline-flex items-center gap-2 mb-6 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-100 text-blue-600 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></span>
                    {hasMatchingCourse ? 'Searching Catalog' : 'AI Curriculum Engine'}
                  </div>

                  <div className="relative w-14 h-14 mb-5">
                    <div className="absolute inset-0 border-[3px] border-slate-100 rounded-full"></div>
                    <div className="absolute inset-0 border-[3px] border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                  
                  <h3 className="text-2xl font-bold text-slate-900 mb-2">
                    {hasMatchingCourse ? `Analyzing '${searchQuery}'` : `Generating '${searchQuery}'`}
                  </h3>
                  <p className="text-slate-500 max-w-md mx-auto text-sm text-center">
                    {!hasMatchingCourse 
                      ? "Our AI architects are building your personalized curriculum. This takes about 30-45 seconds." 
                      : "Checking our catalog and validating course matches..."}
                  </p>
                  
                  {!hasMatchingCourse && (
                    <div className="w-full max-w-sm mt-8">
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full w-1/3 bg-blue-500 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]"></div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === ERROR STATE === */}
              {!aiLoading && aiError && (
                <div className="p-8 md:p-12 flex flex-col items-center justify-center m-auto text-center animate-in fade-in duration-500">
                  <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-5">
                    <span className="text-red-500 text-2xl font-bold">!</span>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Analysis Failed</h3>
                  <p className="text-gray-500 max-w-md mb-6">{aiError}</p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      onClick={() => {
                        setAiError('');
                        setSearchQuery('');
                      }}
                      className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-full font-medium hover:bg-gray-200 transition-colors"
                    >
                      Clear Search
                    </button>
                    <button
                      onClick={(e) => handleSearchSubmit(e)}
                      className="flex items-center gap-2 px-6 py-2.5 bg-gray-900 text-white rounded-full font-medium hover:bg-gray-800 transition-colors shadow-sm"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Try Again
                    </button>
                  </div>
                </div>
              )}

              {/* === RESULT STATE === */}
              {!aiLoading && aiResult && (
                <div className="p-6 md:p-8 animate-in fade-in duration-500 relative z-10 w-full h-full flex flex-col">
                  {(aiResult.status === 'GENERATED' || aiResult.status === 'GENERATED_AND_SAVED') && aiResult.skill ? (
                    <>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 text-[10px] font-bold uppercase tracking-wider border border-blue-100/50 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse"></span>
                          {aiResult.status === 'GENERATED_AND_SAVED' ? 'AI Roadmap Generated' : 'AI Analysis Complete'}
                        </span>
                      </div>
                      
                      <h3 className="text-2xl font-bold text-slate-900 mb-6 tracking-tight">
                        {aiResult.skill.name || 'New custom learning roadmap'}
                      </h3>

                      <div className="grid gap-4 sm:grid-cols-3 mb-8">
                        {getAiResultLevels(aiResult.skill).map((lvl, idx) => (
                          <div
                            key={`${lvl.label}-${idx}`}
                            className="rounded-2xl border border-slate-100 bg-slate-50 p-5 shadow-sm"
                          >
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                              <span className="text-blue-500 font-black">0{idx + 1}</span> {lvl.label}
                            </p>
                            <p className="text-sm font-medium text-slate-700">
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
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 disabled:opacity-50 disabled:hover:bg-gray-900 text-[13px] font-bold tracking-wide transition-all min-w-[200px]"
                          >
                            <span>{creatingSkill ? 'Publishing Path...' : 'Create Roadmap'}</span>
                            <ArrowRight className="w-4 h-4 ml-1" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => aiResult?.skill?._id && navigate(`/skills/${aiResult.skill._id}`)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 text-[13px] font-bold tracking-wide transition-all min-w-[200px]"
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
                        className="mt-6 px-6 py-2 bg-gray-100 text-gray-700 rounded-full font-medium hover:bg-gray-200 transition-colors text-sm"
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
                <h2 className="text-xl font-bold text-gray-900">
                  {searchQuery.trim() ? "Search Results" : "Trending Courses"}
                </h2>
                <button 
                  onClick={() => navigate('/skills/catalog')}
                  className="text-sm font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1 transition-colors"
                 >
                  Browse catalog <ArrowRight className="w-4 h-4" />
                </button>
              </div>

            {loading && (
              <div className="text-center py-12 bg-white rounded-b-2xl shadow-sm border border-t-0 border-slate-200">
                <div className="inline-block w-8 h-8 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-500 font-medium">Loading courses...</p>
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
                  const gradients = [
                    { bg: 'from-blue-500 to-indigo-600', text: 'text-blue-600', light: 'bg-blue-50', ring: 'ring-blue-100' },
                    { bg: 'from-emerald-400 to-teal-500', text: 'text-emerald-600', light: 'bg-emerald-50', ring: 'ring-emerald-100' },
                    { bg: 'from-purple-500 to-fuchsia-600', text: 'text-purple-600', light: 'bg-purple-50', ring: 'ring-purple-100' },
                    { bg: 'from-rose-400 to-red-500', text: 'text-rose-600', light: 'bg-rose-50', ring: 'ring-rose-100' },
                    { bg: 'from-cyan-500 to-blue-600', text: 'text-cyan-600', light: 'bg-cyan-50', ring: 'ring-cyan-100' },
                  ];
                  const colorTheme = gradients[(skill.name?.length || idx) % gradients.length];
                  
                  return (
                    <div
                      key={skill._id}
                      onClick={() => handleCourseClick(skill._id)}
                      className="group relative bg-white border border-slate-200 rounded-2xl p-6 hover:border-slate-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col h-full overflow-hidden"
                    >
                      {/* Decorative Abstract Background Elements */}
                      <div className={`absolute -top-24 -right-24 w-48 h-48 bg-gradient-to-br ${colorTheme.bg} rounded-full blur-3xl opacity-[0.05] group-hover:opacity-[0.1] transition-opacity duration-500`}></div>
                      <div className={`absolute -bottom-24 -left-24 w-40 h-40 bg-gradient-to-br ${colorTheme.bg} rounded-full blur-3xl opacity-[0.04] group-hover:opacity-[0.08] transition-opacity duration-500`}></div>

                      {/* Massive Typographic Watermark */}
                      <div className="absolute -bottom-4 right-0 text-[5.5rem] font-black text-slate-900/[0.03] select-none pointer-events-none tracking-tighter leading-none z-0 group-hover:text-slate-900/[0.05] group-hover:-translate-y-1 transition-all duration-500 ease-out text-right">
                        {skill.name.split(' ')[0].toUpperCase()}
                      </div>

                      {/* Header Region */}
                      <div className="flex justify-between items-start mb-5 relative z-10">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ring-1 shadow-sm bg-gradient-to-br ${colorTheme.bg} ring-white/60`}>
                          <span className={`font-bold text-lg text-white drop-shadow-sm`}>
                            {getMonogram(skill.name)}
                          </span>
                        </div>

                        {completed ? (
                          <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1">
                            <Award className="w-3.5 h-3.5" /> Completed
                          </div>
                        ) : (
                          <div className={`text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 ring-1 ring-inset ${colorTheme.light} ${colorTheme.ring} ${colorTheme.text}`}>
                            {skill.enrollmentCount ? `${skill.enrollmentCount} enrolled` : 'Hot'}
                          </div>
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex flex-col flex-1 relative z-10">
                        <h3 className="text-lg font-bold text-gray-900 mb-2 group-hover:text-slate-800 transition-colors leading-tight">
                          {skill.name}
                        </h3>
                        <p className="text-gray-500 text-sm mb-5 line-clamp-2 leading-relaxed">
                          {skill.description}
                        </p>

                        {/* Footer section of card */}
                        <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
                          <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md ${colorTheme.light} ${colorTheme.text} border border-white/50 backdrop-blur-sm`}>
                             {skill.category || 'Development'}
                          </span>
                          
                          {completed ? (
                            <div onClick={(e) => e.stopPropagation()}>
                              <DownloadCertificate 
                                skillId={skill._id}
                                skillName={skill.name}
                                progress={100}
                                compact={true}
                              />
                            </div>
                          ) : (
                            <span className={`text-sm font-bold flex items-center gap-1.5 group-hover:translate-x-1 transition-transform ${colorTheme.text}`}>
                              Explore <ArrowRight className="w-4 h-4" />
                            </span>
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
                            className={`w-10 h-10 rounded-xl text-sm font-semibold transition flex items-center justify-center shadow-sm ${
                              currentPage === page 
                                ? 'bg-gray-900 border border-gray-900 text-white' 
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
          </div>          )}
        </div>
      </main>
    </div>
  );
};

export default SkillLearning;
