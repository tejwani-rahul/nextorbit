import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Search, TrendingUp, BookOpen, Users, ArrowRight, Award } from 'lucide-react';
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

  const totalPages = Math.ceil(filteredSkills.length / itemsPerPage);
  const paginatedSkills = filteredSkills.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const getAiResultLevels = (skill) => {
    if (!skill) return [];
    const levels = Array.isArray(skill.levels) && skill.levels.length
      ? skill.levels
      : skill.roadmap || [];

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8 mt-2">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Skill Learning
            </h1>
            <p className="text-gray-500 font-medium">
              Find and enroll in your next career-defining course
            </p>
          </div>

          {/* Search Bar */}
          <div className="mb-8" bg ="white" border border-slate-600 rounded-2xl p-6 shadow-sm >
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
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
                placeholder="Enter course name (e.g., Advanced Python, UX Design)"
                className="w-full pl-14 pr-[140px] py-4 bg-slate-50/50 border border-slate-100 rounded-2xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#416BB3]/20 transition-all"
              />
              <button
                type="submit"
                disabled={aiLoading || !searchQuery.trim()}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-6 py-2.5 bg-[#416BB3] text-white rounded-xl hover:bg-[#345999] disabled:opacity-60 transition font-medium shadow-sm"
              >
                {aiLoading ? 'Wait...' : 'Enroll Now'}
              </button>
            </form>
          </div>

          {aiError && (
            <div className="mb-6 bg-white border border-red-200 rounded-2xl p-4 text-red-700 shadow-sm">
              {aiError}
            </div>
          )}

          {aiResult && (
            <div className="mb-6 bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-sm">
              {(aiResult.status === 'GENERATED' || aiResult.status === 'GENERATED_AND_SAVED') && aiResult.skill ? (
                <div>
                  <p className="text-sm text-gray-500 mb-1">
                    {aiResult.status === 'GENERATED_AND_SAVED' ? 'Roadmap generated and saved' : 'AI-generated roadmap'}
                  </p>
                  <h3 className="text-lg font-semibold text-gray-900 mb-3">
                    {aiResult.skill.name || 'New course roadmap'}
                  </h3>

                  <div className="grid gap-3 md:grid-cols-3 mb-4">
                    {getAiResultLevels(aiResult.skill).map((lvl, idx) => (
                      <div
                        key={`${lvl.label}-${idx}`}
                        className="rounded-2xl border border-gray-200 bg-slate-50 px-4 py-3"
                      >
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                          {lvl.label}
                        </p>
                        <p className="text-sm text-gray-800">
                          {lvl.topics} topics planned
                        </p>
                      </div>
                    ))}
                    {getAiResultLevels(aiResult.skill).length === 0 && (
                      <p className="text-sm text-gray-500">
                        A roadmap has been generated for this course.
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-gray-500 mb-3">
                    Open the roadmap to enroll in levels, load resources per topic, and attempt quizzes.
                  </p>

                  {aiResult.status === 'GENERATED' ? (
                    <button
                      type="button"
                      onClick={handleCreateGeneratedSkill}
                      disabled={creatingSkill}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-full hover:bg-gray-800 disabled:opacity-60 text-sm font-medium transition"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>{creatingSkill ? 'Creating roadmap…' : 'Open roadmap'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => aiResult?.skill?._id && navigate(`/skills/${aiResult.skill._id}`)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-full hover:bg-gray-800 text-sm font-medium transition"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Open roadmap</span>
                    </button>
                  )}
                </div>
              ) : aiResult.status === 'AMBIGUOUS' && Array.isArray(aiResult.matches) ? (
                <div>
                  <p className="text-sm text-gray-500 mb-2">We found similar existing courses</p>
                  <div className="space-y-2">
                    {aiResult.matches.slice(0, 5).map((match, index) => {
                      const matchId = resolveMatchId(match);
                      return (
                        <button
                          key={matchId || index}
                          onClick={() => matchId && navigate(`/skills/${matchId}`)}
                          className="w-full text-left px-4 py-2 rounded-xl border border-gray-200 hover:bg-slate-50 text-sm"
                        >
                          {match?.name || match?.title || `Match ${index + 1}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-gray-500 mb-1">AI analysis</p>
                  <h3 className="text-lg font-semibold text-gray-900">{aiResult.status}</h3>
                </div>
              )}
            </div>
          )}

          {/* Trending Courses Section */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6 px-1">
              <h2 className="text-xl lg:text-2xl font-bold text-gray-900">Trending Courses</h2>
              <button 
                onClick={() => navigate('/skills/catalog')}
                className="text-sm font-semibold text-[#416BB3] hover:text-[#345999] flex items-center gap-1 transition-colors"
               >
                Browse all catalog <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {loading && (
              <div className="text-center py-12">
                <div className="inline-block w-8 h-8 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-500">Loading courses...</p>
              </div>
            )}

            {error && (
              <div className="bg-white border border-red-200 rounded-2xl p-6 text-center shadow-sm">
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {!loading && !error && filteredSkills.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
                <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No courses found</p>
              </div>
            )}

            {!loading && !error && filteredSkills.length > 0 && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {paginatedSkills.map((skill) => {
                  const completed = isSkillCompleted(skill._id);
                  
                  return (
                    <div
                      key={skill._id}
                      onClick={() => handleCourseClick(skill._id)}
                      className={`group border rounded-[2rem] overflow-hidden hover:shadow-lg transition-all cursor-pointer flex flex-col h-full bg-white border-slate-100 shadow-sm relative`}
                    >
                      {/* Top Cover */}
                      <div className="h-44 bg-slate-800 relative w-full flex items-center justify-center overflow-hidden">
                         <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 opacity-90 transition-transform duration-700 group-hover:scale-105"></div>
                         <div className="relative text-7xl opacity-40 group-hover:opacity-60 group-hover:scale-110 transition-all duration-500 drop-shadow-xl">
                           {skill.icon}
                         </div>
                         {completed ? (
                           <div className="absolute top-4 right-4 bg-emerald-500/90 backdrop-blur text-white text-[10px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm uppercase tracking-wider">
                             <Award className="w-3.5 h-3.5" /> Completed
                           </div>
                         ) : (
                           <div className="absolute top-4 right-4 bg-orange-600/90 backdrop-blur text-white text-[10px] font-bold px-3 py-1.5 rounded-full shadow-sm uppercase tracking-wider">
                             HOT
                           </div>
                         )}
                      </div>

                      {/* Content */}
                      <div className="p-6 flex flex-col flex-1">
                        {/* Tags */}
                        <div className="flex items-center gap-2 mb-4">
                           <span className="inline-flex items-center justify-center px-3 py-1.5 bg-blue-50 text-[#416BB3] text-[10px] font-bold uppercase tracking-wider rounded-md">
                             {skill.category || 'Development'}
                           </span>
                           <span className="inline-flex items-center justify-center px-3 py-1.5 bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wider rounded-md">
                             {skill.enrollmentCount ? `${skill.enrollmentCount} Enrolls` : 'Beginner'}
                           </span>
                        </div>

                        <h3 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-[#416BB3] transition-colors leading-tight">
                          {skill.name}
                        </h3>
                        <p className="text-gray-500 text-sm mb-6 line-clamp-2 leading-relaxed">
                          {skill.description}
                        </p>

                        {/* Footer section of card */}
                        <div className="mt-auto pt-5 border-t border-slate-100 flex items-center justify-between">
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
                            <span className="text-sm font-bold text-gray-700 group-hover:text-[#416BB3] flex items-center gap-1 transition-colors">
                              View Details
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                  })}
                </div>

                {totalPages > 1 && (
                  <div className="mt-10 flex justify-center items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium"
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
                            className={`w-10 h-10 rounded-xl text-sm font-semibold transition flex items-center justify-center ${
                              currentPage === page 
                                ? 'bg-gray-900 text-white shadow-sm' 
                                : 'text-slate-600 hover:bg-slate-100'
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
                      className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default SkillLearning;
