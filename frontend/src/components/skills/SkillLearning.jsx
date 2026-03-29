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
      const skillId = result?.skill?._id;
      if (skillId && (result.status === 'EXISTING' || result.status === 'GENERATED')) {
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
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Skill Learning
            </h1>
            <p className="text-gray-500">
              Browse courses, enroll, and track your learning progress
            </p>
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="mb-8">
            <div className="relative">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setAiError('');
                  if (!e.target.value.trim()) {
                    setAiResult(null);
                  }
                }}
                placeholder="Search for courses (Python, Java, Data Science...)"
                className="w-full pl-14 pr-5 py-4 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-4xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-gray-300 transition-all shadow-xl"
              />
            </div>
            <div className="mt-3 flex gap-3">
              <button
                type="submit"
                disabled={aiLoading || !searchQuery.trim()}
                className="px-5 py-2.5 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] disabled:opacity-60 transition"
              >
                {aiLoading ? 'Searching...' : 'Search'}
              </button>
            </div>
          </form>

          {aiError && (
            <div className="mb-6 bg-white/80 backdrop-blur-xl border border-red-200 rounded-3xl p-4 text-red-700 shadow-xl">
              {aiError}
            </div>
          )}

          {aiResult && (
            <div className="mb-6 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-3xl p-5 shadow-xl">
              {aiResult.status === 'GENERATED' && aiResult.skill ? (
                <div>
                  <p className="text-sm text-gray-500 mb-1">AI-generated roadmap</p>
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

                  <button
                    type="button"
                    onClick={handleCreateGeneratedSkill}
                    disabled={creatingSkill}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] disabled:opacity-60 text-sm font-medium transition"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{creatingSkill ? 'Creating roadmap…' : 'Open roadmap'}</span>
                  </button>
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
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-2xl bg-white/80 backdrop-blur-xl border border-gray-200 shadow-xl flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-gray-700" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Trending Courses</h2>
            </div>

            {loading && (
              <div className="text-center py-12">
                <div className="inline-block w-8 h-8 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
                <p className="mt-4 text-gray-500">Loading courses...</p>
              </div>
            )}

            {error && (
              <div className="bg-white/80 backdrop-blur-xl border border-red-200 rounded-4xl p-6 text-center shadow-xl">
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {!loading && !error && filteredSkills.length === 0 && (
              <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-4xl p-12 text-center shadow-xl">
                <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No courses found</p>
              </div>
            )}

            {!loading && !error && filteredSkills.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredSkills.map((skill) => {
                  const completed = isSkillCompleted(skill._id);
                  
                  return (
                    <div
                      key={skill._id}
                      onClick={() => handleCourseClick(skill._id)}
                      className={`group backdrop-blur-xl border rounded-4xl p-6 hover:shadow-xl transition-all cursor-pointer ${
                        completed 
                          ? 'bg-linear-to-br from-blue-50 to-purple-50 border-purple-300 border-2' 
                          : 'bg-white/80 border-gray-200'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-14 h-14 rounded-3xl bg-linear-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center text-3xl shadow-sm">
                          {skill.icon}
                        </div>
                        <div className="flex items-center gap-2">
                          {completed && (
                            <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-linear-to-r from-blue-500 to-purple-600 text-white text-xs font-semibold shadow-lg">
                              <Award className="w-3.5 h-3.5" />
                              <span>Completed</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-sm text-gray-500">
                            <Users className="w-4 h-4" />
                            <span>{skill.enrollmentCount || 0}</span>
                          </div>
                        </div>
                      </div>

                    <h3 className="text-xl font-bold text-gray-900 mb-2">
                      {skill.name}
                    </h3>
                    <p className="text-gray-500 text-sm mb-4 line-clamp-2">
                      {skill.description}
                    </p>

                      <div className="flex items-center justify-between">
                        <span className="inline-block px-3 py-1.5 bg-slate-100 text-gray-700 text-xs font-medium rounded-full border border-gray-200">
                          {skill.category}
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
                          <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-[#416BB3] group-hover:translate-x-1 transition-all" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default SkillLearning;
