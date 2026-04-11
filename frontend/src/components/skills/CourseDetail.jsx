import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  Lock,
  Trophy,
  Play,
  ArrowRight,
} from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import {
  fetchSkillById,
  selectCurrentSkill,
  selectSkillsLoading,
  selectSkillsError,
  clearCurrentSkill,
} from '../../store/slices/skillsSlice';
import {
  enrollInCourse,
  fetchCourseEnrollment,
  updateCourseProgress,
  selectCurrentEnrollment,
  selectEnrollmentLoading,
  selectEnrollmentError,
} from '../../store/slices/enrollmentSlice';
import { unenrollFromCourse } from '../../store/slices/learningSlice';

const CourseDetail = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id } = useParams();

  const skill = useSelector(selectCurrentSkill);
  const enrollment = useSelector(selectCurrentEnrollment);
  const skillsLoading = useSelector(selectSkillsLoading);
  const enrollmentLoading = useSelector(selectEnrollmentLoading);
  const error = useSelector(selectSkillsError) || useSelector(selectEnrollmentError);

  const loading = skillsLoading || enrollmentLoading;
  const [expandedLevel, setExpandedLevel] = useState('beginner');

  useEffect(() => {
    if (id) {
      console.log('[COURSE DETAIL] Fetching skill and enrollment data for:', id);
      // Force fresh fetch from backend to get accurate enrollment count
      dispatch(clearCurrentSkill());
      dispatch(fetchSkillById(id));
      dispatch(fetchCourseEnrollment(id));
    }

    return () => {
      dispatch(clearCurrentSkill());
    };
  }, [dispatch, id]);

  useEffect(() => {
    if (enrollment) {
      setExpandedLevel(enrollment.currentLevel);
    }
  }, [enrollment]);

  const handleEnroll = async () => {
    try {
      await dispatch(enrollInCourse(id)).unwrap();
      // Refresh enrollment data
      dispatch(fetchCourseEnrollment(id));
    } catch (err) {
      console.error('Enrollment failed:', err);
    }
  };

  const handleUnenroll = async () => {
    const confirmMessage = 'Are you sure you want to unenroll? All progress will be permanently deleted.';
      
    if (!window.confirm(confirmMessage)) {
      return;
    }
    
    try {
      await dispatch(unenrollFromCourse(id)).unwrap();
      
      // Enrollment deleted completely, navigate away
      navigate('/skills');
    } catch (err) {
      console.error('Unenroll failed:', err);
      alert('Failed to unenroll. Please try again.');
    }
  };

  const handleTopicComplete = async (topicId, isCompleted) => {
    try {
      if (isCompleted) {
        // Remove topic from completed (not implemented in backend yet, skip for now)
        console.log('Uncomplete not yet supported');
        return;
      }
      await dispatch(
        updateCourseProgress({ skillId: id, completedTopicId: topicId })
      ).unwrap();
      // Refresh enrollment to get updated progress
      dispatch(fetchCourseEnrollment(id));
    } catch (err) {
      console.error('Failed to update progress:', err);
    }
  };

  const isTopicCompleted = (topicId) => {
    if (!enrollment) return false;
    return Array.isArray(enrollment.completedTopics)
      && enrollment.completedTopics.includes(topicId);
  };

  const isLevelUnlocked = (levelName) => {
    if (!enrollment) return levelName === 'beginner';
    if (levelName === 'beginner') return true;
    if (levelName === 'intermediate')
      return ['intermediate', 'advanced'].includes(enrollment.currentLevel);
    if (levelName === 'advanced') return enrollment.currentLevel === 'advanced';
    return false;
  };

  const levelEntries = ['beginner', 'intermediate', 'advanced']
    .map((levelName) => {
      const levelData = (skill?.levels || []).find(
        (level) => (level.level || level.name) === levelName
      );
      if (!levelData) return null;

      const moduleTopics = (levelData.modules || []).flatMap((moduleItem) => moduleItem.topics || []);
      const directTopics = levelData.topics || [];

      return {
        ...levelData,
        name: levelName,
        topics: moduleTopics.length > 0 ? moduleTopics : directTopics,
      };
    })
    .filter(Boolean);

  const getLevelProgress = (levelName) => {
    if (!enrollment || !skill) return 0;
    const levelData = levelEntries.find((l) => l.name === levelName);
    if (!levelData) return 0;

    const totalTopics = levelData.topics.length;
    const completedCount = levelData.topics.filter((topic) =>
      Array.isArray(enrollment.completedTopics) && enrollment.completedTopics.includes(topic.id)
    ).length;

    return totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;
  };

  if (loading && !skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block w-12 h-12 border-4 border-[#111827] border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-gray-600 font-medium">Loading course specifics...</p>
        </div>
      </div>
    );
  }

  if (error && !skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-md shadow-sm">
          <p className="text-red-600 text-center font-medium">{error}</p>
          <button
            onClick={() => navigate('/skills')}
            className="mt-8 w-full py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 transition-all shadow-sm"
          >
            Back to Courses
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle={skill?.name || 'Skill Learning'} />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-5xl mx-auto">
          {/* Back Button - Hidden on Mobile */}
          <button
            onClick={() => navigate('/skills')}
            className="hidden lg:flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6 transition-colors group font-medium"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span>Back to Courses</span>
          </button>

          {skill && (
            <>
              {/* Course Header */}
              <div className="bg-white border border-slate-100 rounded-2xl p-8 mb-10 shadow-sm transition-shadow hover:shadow-md">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-5 mb-5">
                      <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-4xl shadow-sm text-white">
                        {skill.icon}
                      </div>
                      <div>
                        <h1 className="text-3xl font-bold text-gray-900">
                          {skill.name}
                        </h1>
                        <span className="inline-block mt-2 px-4 py-1 bg-slate-100 text-slate-700 text-sm font-medium rounded-full border border-slate-200">
                          {skill.category}
                        </span>
                      </div>
                    </div>
                    <p className="text-gray-600 mb-6 text-lg leading-relaxed">{skill.description}</p>

                    {enrollment && (
                      <div className="flex items-center gap-4 bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                        <div className="flex items-center gap-2">
                          <Trophy className="w-5 h-5 text-[#416BB3]" />
                          <span className="text-sm text-gray-700 font-bold">
                            {enrollment.progressPercentage}% Complete
                          </span>
                        </div>
                        <div className="flex-1 max-w-xs h-3 bg-slate-200/80 rounded-full overflow-hidden shadow-inner">
                          <div
                            className="h-full bg-gradient-to-r from-blue-500 to-[#416BB3] rounded-full transition-all duration-1000"
                            style={{ width: `${enrollment.progressPercentage}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    {!enrollment ? (
                      <button
                        onClick={handleEnroll}
                        disabled={loading}
                        className="px-8 py-3.5 bg-gray-900 text-white font-medium rounded-full hover:bg-gray-800 transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2 w-full md:w-auto"
                      >
                        {loading ? 'Enrolling...' : (
                          <>
                            <span>Enroll Now</span>
                            <ArrowRight className="w-5 h-5" />
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex flex-col gap-3 min-w-[200px]">
                        <div className="flex items-center justify-center gap-2 px-6 py-3 bg-green-50 text-green-700 rounded-full font-bold border border-green-200">
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Enrolled</span>
                        </div>
                        <button
                          onClick={handleUnenroll}
                          className="px-6 py-2.5 bg-white text-red-600 text-sm font-bold rounded-full hover:bg-red-50 border border-red-200 transition-colors shadow-sm"
                        >
                          Unenroll
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Roadmap */}
              <div className="space-y-6">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center">
                    <BookOpen className="w-6 h-6 text-gray-800" />
                  </div>
                  <h2 className="text-3xl font-bold text-gray-900">
                    Interactive Roadmap
                  </h2>
                </div>

                <div className="grid gap-6">
                {levelEntries.map((level, idx) => {
                  const unlocked = isLevelUnlocked(level.name);
                  const progress = getLevelProgress(level.name);
                  const isExpanded = expandedLevel === level.name;

                  return (
                    <div
                      key={level.name}
                      className={`bg-white border rounded-2xl overflow-hidden transition-all duration-300 ${
                        unlocked
                          ? isExpanded ? 'border-[#416BB3] shadow-md' : 'border-slate-200 shadow-sm hover:border-gray-300'
                          : 'border-slate-100 opacity-60 grayscale-[30%]'
                      }`}
                    >
                      <button
                        onClick={() =>
                          unlocked && setExpandedLevel(isExpanded ? null : level.name)
                        }
                        disabled={!unlocked}
                        className="w-full p-6 md:p-8 flex items-center justify-between bg-transparent hover:bg-slate-50/50 transition-colors disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center gap-6">
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center font-bold text-white shadow-sm text-xl ${
                              level.name === 'beginner'
                                ? 'bg-gradient-to-br from-emerald-500 to-green-600'
                                : level.name === 'intermediate'
                                ? 'bg-gradient-to-br from-blue-500 to-indigo-600'
                                : 'bg-gradient-to-br from-purple-500 to-pink-600'
                            }`}
                          >
                            {unlocked ? idx + 1 : <Lock className="w-6 h-6" />}
                          </div>
                          <div className="text-left">
                            <h3 className="text-2xl font-bold text-gray-900 capitalize mb-1">
                              {level.name} Level
                            </h3>
                            <div className="flex items-center gap-3 text-sm font-medium text-gray-500">
                              <span className="bg-slate-100 px-3 py-1 rounded-full">{level.topics.length} topics</span>
                              {enrollment && unlocked && (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
                                  <span className={progress === 100 ? 'text-green-600 font-bold' : 'text-[#416BB3]'}>{progress}% complete</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-6">
                          {unlocked && enrollment && (
                            <div className="hidden sm:block w-32 h-3 bg-slate-100 rounded-full overflow-hidden shadow-inner border border-slate-200/50">
                              <div
                                className={`h-full rounded-full transition-all duration-1000 ${progress === 100 ? 'bg-green-500' : 'bg-[#416BB3]'}`}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </button>

                      {isExpanded && unlocked && (
                        <div className="border-t border-gray-100 p-6 md:p-8 bg-slate-50/50">
                          <div className="space-y-4">
                            {level.topics.map((topic, topicIdx) => {
                              const completed = isTopicCompleted(topic.id);
                              return (
                                <div
                                  key={topic.id || topicIdx}
                                  className="bg-white border border-slate-200 rounded-2xl p-5 hover:shadow-sm transition-all"
                                >
                                  <div className="flex items-start gap-4">
                                    <button
                                      onClick={() =>
                                        enrollment &&
                                        handleTopicComplete(topic.id, completed)
                                      }
                                      disabled={!enrollment}
                                      className="flex-shrink-0 mt-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      {completed ? (
                                        <CheckCircle2 className="w-5 h-5 text-green-600" />
                                      ) : (
                                        <Circle className="w-5 h-5 text-gray-400" />
                                      )}
                                    </button>
                                    <div className="flex-1">
                                      <h4
                                        className={`font-semibold mb-1 ${
                                          completed
                                            ? 'text-gray-500 line-through'
                                            : 'text-gray-900'
                                        }`}
                                      >
                                        {topic.title}
                                      </h4>
                                      <p className="text-sm text-gray-600 mb-3">
                                        {topic.description}
                                      </p>
                                      <button
                                        disabled={!enrollment || !topic.quizId}
                                        className="flex items-center gap-2 px-4 py-1.5 bg-blue-50 text-blue-700 text-sm font-medium rounded-full hover:bg-blue-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                      >
                                        <Play className="w-3.5 h-3.5" />
                                        <span>{topic.quizId ? 'Attempt Quiz' : 'Quiz Coming Soon'}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default CourseDetail;
