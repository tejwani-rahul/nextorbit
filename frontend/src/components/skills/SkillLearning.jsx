import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Search, TrendingUp, BookOpen, Users, ArrowRight, Award } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import DownloadCertificate from '../certificates/DownloadCertificate';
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

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      // Filter skills by search query
      dispatch(fetchSkills());
    }
  };

  const filteredSkills = searchQuery.trim()
    ? skills.filter((skill) =>
        skill.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : skills;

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
          <form onSubmit={handleSearch} className="mb-8">
            <div className="relative">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for courses (Python, Java, Data Science...)"
                className="w-full pl-14 pr-5 py-4 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-gray-300 transition-all shadow-xl"
              />
            </div>
          </form>

          {/* Trending Courses Section */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-[16px] bg-white/80 backdrop-blur-xl border border-gray-200 shadow-xl flex items-center justify-center">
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
              <div className="bg-white/80 backdrop-blur-xl border border-red-200 rounded-[32px] p-6 text-center shadow-xl">
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {!loading && !error && filteredSkills.length === 0 && (
              <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] p-12 text-center shadow-xl">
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
                      className={`group backdrop-blur-xl border rounded-[32px] p-6 hover:shadow-xl transition-all cursor-pointer ${
                        completed 
                          ? 'bg-gradient-to-br from-blue-50 to-purple-50 border-purple-300 border-2' 
                          : 'bg-white/80 border-gray-200'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-14 h-14 rounded-[20px] bg-gradient-to-br from-slate-50 to-slate-100 border border-gray-200 flex items-center justify-center text-3xl shadow-sm">
                          {skill.icon}
                        </div>
                        <div className="flex items-center gap-2">
                          {completed && (
                            <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 text-white text-xs font-semibold shadow-lg">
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
