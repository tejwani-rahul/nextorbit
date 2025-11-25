import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import { fetchSkillById, selectCurrentSkill, selectSkillsLoading } from '../../store/slices/skillsSlice';
import {
  fetchSkillEnrollment,
  selectCurrentEnrollment,
  selectEnrollmentLoading,
  selectProgressLoading,
  selectError,
  selectSuccessMessage,
  clearError,
  clearSuccessMessage,
  updateTopicProgress,
  completeLevel,
  unenrollFromLevel,
} from '../../store/slices/levelEnrollmentSlice';
import {
  syncLearningProgress,
} from '../../store/slices/learningSlice';
import { CheckCircle, Circle, Lock, Trophy, ArrowLeft, PlayCircle, XCircle } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const LevelLearning = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const level = searchParams.get('level') || 'beginner';
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user: clerkUser } = useUser();

  const skill = useSelector(selectCurrentSkill);
  const skillLoading = useSelector(selectSkillsLoading);
  const enrollment = useSelector(selectCurrentEnrollment);
  const loading = useSelector(selectEnrollmentLoading);
  const progressLoading = useSelector(selectProgressLoading);
  const error = useSelector(selectError);
  const successMessage = useSelector(selectSuccessMessage);

  const [canCompleteLevel, setCanCompleteLevel] = useState(false);

  useEffect(() => {
    if (id) {
      dispatch(fetchSkillById(id));
      dispatch(fetchSkillEnrollment(id));
    }
  }, [id, dispatch]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => {
        dispatch(clearSuccessMessage());
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [successMessage, dispatch]);

  useEffect(() => {
    // Check if all topics are completed
    if (enrollment && enrollment.progress && enrollment.progress[level]) {
      const allCompleted = enrollment.progress[level].every((t) => t.completed);
      setCanCompleteLevel(allCompleted && !enrollment.levels[level]?.completed);
    }
  }, [enrollment, level]);

  const handleTopicToggle = async (topicId, currentStatus) => {
    // Optimistic update - UI updates immediately, API call happens in background
    dispatch(
      updateTopicProgress({
        skillId: id,
        level: level,
        topicId,
        completed: !currentStatus,
      })
    ).unwrap()
      .then(() => {
        // Sync learning progress in background
        if (clerkUser?.id) {
          dispatch(syncLearningProgress(clerkUser.id));
        }
      })
      .catch((err) => {
        console.error('Failed to update progress:', err);
        // Revert UI by refreshing enrollment
        dispatch(fetchSkillEnrollment(id));
        alert(`Failed to update topic progress: ${err.message || err}`);
      });
  };

  const handleCompleteLevel = async () => {
    try {
      // Complete level via levelEnrollmentSlice
      await dispatch(completeLevel({ skillId: id, level })).unwrap();
      
      // Sync learning progress in background
      if (clerkUser?.id) {
        dispatch(syncLearningProgress(clerkUser.id));
      }
      
      // Navigate back to overview after completion
      setTimeout(() => {
        navigate(`/skills/${id}`);
      }, 2000);
    } catch (err) {
      console.error('Failed to complete level:', err);
    }
  };

  const handleUnenroll = async () => {
    if (!window.confirm(`Are you sure you want to unenroll from the ${level} level? Your progress will be lost.`)) {
      return;
    }
    
    try {
      await dispatch(unenrollFromLevel({ skillId: id, level })).unwrap();
      // Navigate back to overview after unenrolling
      setTimeout(() => {
        navigate(`/skills/${id}`);
      }, 1000);
    } catch (err) {
      console.error('Failed to unenroll from level:', err);
    }
  };

  const handleAttemptQuiz = (topicId, topicTitle) => {
    // Placeholder for quiz functionality
    alert(`Quiz for "${topicTitle}" is coming soon! 🎯`);
  };

  const isLevelLocked = () => {
    if (!enrollment) return level !== 'beginner';
    if (level === 'beginner') return false;
    if (level === 'intermediate') return !enrollment.levels?.beginner?.completed;
    if (level === 'advanced') return !enrollment.levels?.intermediate?.completed;
    return true;
  };

  const isEnrolledInLevel = () => {
    return enrollment?.levels?.[level]?.enrolled || false;
  };

  const isLevelCompleted = () => {
    return enrollment?.levels?.[level]?.completed || false;
  };

  const getLevelTopics = () => {
    const levelData = skill?.roadmap?.find((r) => r.name === level);
    return levelData?.topics || [];
  };

  const getTopicProgress = (topicId) => {
    const topicProgress = enrollment?.progress?.[level]?.find(
      (t) => t.topicId === topicId
    );
    return topicProgress?.completed || false;
  };

  const getProgressPercentage = () => {
    if (!enrollment || !enrollment.progress?.[level]) return 0;
    const topics = enrollment.progress[level];
    const completed = topics.filter((t) => t.completed).length;
    return topics.length > 0 ? Math.round((completed / topics.length) * 100) : 0;
  };

  const getLevelColor = () => {
    if (level === 'beginner') return 'green';
    if (level === 'intermediate') return 'blue';
    return 'purple';
  };

  const colorClass = getLevelColor();

  if ((skillLoading || loading) && !skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />
        <div className="flex-1 flex items-center justify-center pt-20 lg:pt-0">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!skill) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />
        <div className="flex-1 flex items-center justify-center pt-20 lg:pt-0">
          <p className="text-gray-600">Course not found</p>
        </div>
      </div>
    );
  }

  if (isLevelLocked()) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />

        <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <button
            onClick={() => navigate(`/skills/${id}`)}
            className="hidden lg:flex text-gray-600 hover:text-gray-900 mb-6 items-center space-x-2 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Course</span>
          </button>

          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-12 text-center">
            <Lock className="w-20 h-20 text-gray-300 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              This Level is Locked
            </h2>
            <p className="text-gray-500 mb-6">
              Complete the previous level to unlock this content
            </p>
            <button
              onClick={() => navigate(`/skills/${id}`)}
              className="px-6 py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition shadow-lg"
            >
              Go to Course Overview
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!isEnrolledInLevel()) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Skill Learning" />

        <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <button
            onClick={() => navigate(`/skills/${id}`)}
            className="hidden lg:flex text-gray-600 hover:text-gray-900 mb-6 items-center space-x-2 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Course</span>
          </button>

          <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-12 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Not Enrolled in This Level
            </h2>
            <p className="text-gray-500 mb-6">
              Please enroll in the {level} level from the course overview page
            </p>
            <button
              onClick={() => navigate(`/skills/${id}`)}
              className="px-6 py-3 bg-[#111827] text-white rounded-full hover:bg-[#1f2937] transition shadow-lg"
            >
              Go to Course Overview
            </button>
          </div>
        </main>
      </div>
    );
  }

  const topics = getLevelTopics();
  const progressPercentage = getProgressPercentage();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        {/* Success Message */}
        {successMessage && (
          <div className="mb-6 p-4 bg-white/80 backdrop-blur-xl border border-green-200 rounded-[32px] text-green-700 flex items-center justify-between shadow-xl">
            <span>{successMessage}</span>
            <button
              onClick={() => dispatch(clearSuccessMessage())}
              className="text-green-700 hover:text-green-900"
            >
              ✕
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-white/80 backdrop-blur-xl border border-red-200 rounded-[32px] text-red-700 flex items-center justify-between shadow-xl">
            <span>{error}</span>
            <button
              onClick={() => dispatch(clearError())}
              className="text-red-700 hover:text-red-900"
            >
              ✕
            </button>
          </div>
        )}

        {/* Back Button - Hidden on Mobile */}
        <button
          onClick={() => navigate(`/skills/${id}`)}
          className="hidden lg:flex text-gray-600 hover:text-gray-900 mb-6 items-center space-x-2 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back to Course Overview</span>
        </button>

        {/* Header */}
        <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-8 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                {skill.name} - {level.charAt(0).toUpperCase() + level.slice(1)}
              </h1>
              <p className="text-gray-500">
                Complete all topics to finish this level
              </p>
            </div>
            {isLevelCompleted() && (
              <Trophy className="w-12 h-12 text-[#416BB3]" />
            )}
          </div>

          {/* Progress Bar */}
          <div className="mb-4">
            <div className="flex justify-between text-sm text-gray-700 mb-2">
              <span>Progress</span>
              <span className="font-semibold">{progressPercentage}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-4 border border-gray-200">
              <div
                className="h-4 rounded-full bg-[#416BB3] transition-all duration-500"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            {canCompleteLevel && (
              <button
                onClick={handleCompleteLevel}
                disabled={loading}
                className="flex-1 py-3 bg-[#416BB3] text-white rounded-full hover:bg-[#35588f] transition font-medium flex items-center justify-center space-x-2 shadow-lg"
              >
                <Trophy className="w-5 h-5" />
                <span>Complete {level.charAt(0).toUpperCase() + level.slice(1)} Level</span>
              </button>
            )}
            
            {!isLevelCompleted() && (
              <button
                onClick={handleUnenroll}
                disabled={loading}
                className="px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-full hover:bg-gray-50 transition font-medium flex items-center justify-center space-x-2"
              >
                <XCircle className="w-5 h-5" />
                <span>Unenroll</span>
              </button>
            )}
          </div>
        </div>

        {/* Topics List */}
        <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-[32px] shadow-xl p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Topics</h2>
          <div className="space-y-4">
            {topics.map((topic, index) => {
              const isCompleted = getTopicProgress(topic.id);
              
              return (
                <div
                  key={topic.id}
                  className={`p-6 border rounded-[24px] transition-all duration-300 ${
                    isCompleted
                      ? 'border-[#416BB3] bg-blue-50/50'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <button
                      onClick={() => handleTopicToggle(topic.id, isCompleted)}
                      type="button"
                      className={`flex-shrink-0 w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-300 ease-out ${
                        isCompleted
                          ? 'bg-[#416BB3] border-[#416BB3] scale-110'
                          : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
                      } cursor-pointer hover:scale-110 active:scale-95`}
                      title={isCompleted ? 'Mark as incomplete' : 'Mark as complete'}
                    >
                      {isCompleted ? (
                        <CheckCircle className="w-5 h-5 text-white transition-transform duration-200" />
                      ) : (
                        <Circle className="w-5 h-5 text-gray-400 transition-transform duration-200" />
                      )}
                    </button>

                    <div className="flex-1">
                      <h3 className="text-lg font-bold mb-2 text-gray-900">
                        {index + 1}. {topic.title}
                      </h3>
                      <p className="text-gray-500 text-sm mb-3">
                        {topic.description}
                      </p>
                      
                      {/* Attempt Quiz Button */}
                      <button
                        onClick={() => handleAttemptQuiz(topic.id, topic.title)}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-gray-200 text-gray-700 text-sm font-medium rounded-full transition"
                      >
                        <PlayCircle className="w-4 h-4" />
                        <span>Attempt Quiz</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {topics.length === 0 && (
            <p className="text-center text-gray-500 py-8">
              No topics available for this level
            </p>
          )}
        </div>
      </main>
    </div>
  );
};

export default LevelLearning;
