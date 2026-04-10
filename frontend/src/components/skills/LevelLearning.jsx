import React, { useEffect, useMemo, useState } from 'react';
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
import { CheckCircle, Circle, Lock, Trophy, ArrowLeft, PlayCircle, XCircle, BookOpen, AlertTriangle, Navigation, ArrowRight, Clock } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import DownloadCertificate from '../certificates/DownloadCertificate';
import apiClient from '../../api/axios';

const normalizeTopicId = (topicId) => String(topicId || '');
const getTopicId = (topic) => normalizeTopicId(topic?.id || topic?._id);

const LevelLearning = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const level = searchParams.get('level') || 'beginner';
  const highlightedTopicFromQuery = normalizeTopicId(searchParams.get('topic'));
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

  const [activeTopicId, setActiveTopicId] = useState(null); // Track the opened topic
  const [topicEnrichment, setTopicEnrichment] = useState({}); // { [topicId]: { loading, error, data } }
  const [topicQuizState, setTopicQuizState] = useState({}); // { [topicId]: { loading, error, questions, answers, submitted, score, passed, moduleId, expanded } }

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

  const sortByOrder = (items = []) => {
    return [...items].sort((a, b) => {
      const aOrder = Number.isFinite(Number(a?.order)) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
      const bOrder = Number.isFinite(Number(b?.order)) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder;
    });
  };

  const handleTopicClick = (topicId) => {
    setActiveTopicId((prev) => (prev === topicId ? null : topicId));
  };

  const handleTopicToggle = async (topicId, currentStatus) => {
    if (!currentStatus) {
      const gate = getTopicGate(topicId);
      if (!gate.isUnlocked) {
        alert('This topic is locked. Complete and pass the previous topic quiz first.');
        return;
      }
    }

    if (currentStatus) {
      const shouldReset = window.confirm(
        'Marking this topic as incomplete will reset this topic and all following topics in this level. Continue?'
      );
      if (!shouldReset) return;
    }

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

  const handleAttemptQuiz = async (topic) => {
    const topicId = getTopicId(topic);
    if (!topicId) return;

    const gate = getTopicGate(topicId);
    if (!gate.isUnlocked) {
      alert('This topic is locked. Complete and pass the previous topic quiz first.');
      return;
    }
    if (!gate.quizUnlocked) {
      alert('Mark this topic as completed to unlock its quiz.');
      return;
    }

    navigate(`/skills/${id}/learn/quiz/${topicId}?level=${level}`);
  };

  const handleSubmitQuiz = async (topic) => {
    const topicId = getTopicId(topic);
    if (!topicId) return;

    const state = topicQuizState[topicId];
    if (!state || !state.questions || state.submitted) return;

    const gate = getTopicGate(topicId);
    if (!gate.isUnlocked || !gate.quizUnlocked) {
      setTopicQuizState((prev) => ({
        ...prev,
        [topicId]: {
          ...(prev[topicId] || {}),
          error: 'This quiz is locked. Complete the required topic progression first.',
        },
      }));
      return;
    }

    const total = state.questions.length;
    // Require an answer for every question before scoring
    const hasUnanswered = state.questions.some((_, idx) =>
      typeof state.answers?.[idx] !== 'number'
    );

    if (hasUnanswered) {
      setTopicQuizState((prev) => ({
        ...prev,
        [topicId]: {
          ...prev[topicId],
          error: 'Please select an answer for every question before submitting the quiz.',
        },
      }));
      return;
    }

    let correct = 0;

    state.questions.forEach((q, idx) => {
      const selected = state.answers?.[idx];
      if (typeof selected === 'number' && selected === q.correctIndex) {
        correct += 1;
      }
    });

    const score = total > 0 ? Math.round((correct / total) * 100) : 0;
    const passed = score >= 70;

    setTopicQuizState((prev) => ({
      ...prev,
      [topicId]: {
        ...prev[topicId],
        submitted: true,
        score,
        passed,
        correct,
        total,
      },
    }));

    const moduleId = state.moduleId || topicId;
    try {
      const response = await apiClient.post(`/skills/${id}/modules/${moduleId}/quiz-score`, {
        level,
        topicId,
        score,
        maxScore: 100,
      });

      const passedOnServer = Boolean(response.data?.assessment?.passed ?? passed);
      setTopicQuizState((prev) => ({
        ...prev,
        [topicId]: {
          ...prev[topicId],
          passed: passedOnServer,
          score: Number(response.data?.assessment?.score ?? score),
        },
      }));

      dispatch(fetchSkillEnrollment(id));
      if (clerkUser?.id) {
        dispatch(syncLearningProgress(clerkUser.id));
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message || 'Failed to record quiz score';
      setTopicQuizState((prev) => ({
        ...prev,
        [topicId]: {
          ...prev[topicId],
          error: errorMessage,
        },
      }));
      console.error('Failed to record quiz score:', err);
    }
  };

  const handleOpenTopicResources = async (topic) => {
    const topicId = getTopicId(topic);
    if (!topicId) return;

    setTopicEnrichment((prev) => ({
      ...prev,
      [topicId]: {
        ...(prev[topicId] || {}),
        loading: true,
        error: '',
      },
    }));

    try {
      const response = await apiClient.get(
        `/skills/${id}/topics/${topicId}/enriched?expand=true&userLevel=${level}&includePractice=true`
      );
      setTopicEnrichment((prev) => ({
        ...prev,
        [topicId]: {
          ...(prev[topicId] || {}),
          loading: false,
          data: response.data?.data || null,
          error: '',
        },
      }));
    } catch (err) {
      setTopicEnrichment((prev) => ({
        ...prev,
        [topicId]: {
          ...(prev[topicId] || {}),
          loading: false,
          data: null,
          error: err.message || 'Failed to fetch enriched topic',
        },
      }));
    }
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
    // Prefer skill.levels (module-aware) over skill.roadmap (legacy flat)
    const levelFromLevels = skill?.levels?.find((l) => l.level === level || l.name === level);
    if (levelFromLevels) {
      if (levelFromLevels.topics?.length) {
        return sortByOrder(levelFromLevels.topics);
      }
      if (levelFromLevels.modules?.length) {
        return sortByOrder(levelFromLevels.modules).flatMap((module) => sortByOrder(module.topics || []));
      }
    }
    const levelFromRoadmap = skill?.roadmap?.find((r) => r.name === level || r.level === level);
    return sortByOrder(levelFromRoadmap?.topics || []);
  };

  // Get module grouping info for the curriculum map heading
  const getModuleGroups = () => {
    const levelData = skill?.levels?.find((l) => l.level === level || l.name === level);
    if (!levelData?.modules?.length) return [];
    return sortByOrder(levelData.modules);
  };

  const moduleGroups = getModuleGroups();

  const orderedTopics = useMemo(() => {
    const levelData = skill?.levels?.find((l) => l.level === level || l.name === level)
      || skill?.roadmap?.find((r) => r.name === level || r.level === level);

    if (!levelData) return [];

    if (levelData.modules?.length) {
      return sortByOrder(levelData.modules).flatMap((module) => sortByOrder(module.topics || []));
    }

    return sortByOrder(levelData.topics || []);
  }, [skill, level]);

  const topicIndexById = useMemo(() => {
    const map = {};
    orderedTopics.forEach((topic, index) => {
      map[getTopicId(topic)] = index;
    });
    return map;
  }, [orderedTopics]);

  const topicProgressMap = useMemo(() => {
    const progress = enrollment?.progress?.[level] || [];
    return progress.reduce((acc, topicProgress) => {
      acc[normalizeTopicId(topicProgress.topicId)] = topicProgress;
      return acc;
    }, {});
  }, [enrollment, level]);

  const quizStatsByTopic = useMemo(() => {
    const stats = {};
    (enrollment?.quizScores || []).forEach((attempt) => {
      if (attempt.level !== level) return;

      const topicId = normalizeTopicId(attempt.topicId);
      const percentage = Number(attempt.percentage);
      if (!Number.isFinite(percentage)) return;

      if (!stats[topicId]) {
        stats[topicId] = {
          bestScore: percentage,
          attempts: 1,
        };
        return;
      }

      stats[topicId].attempts += 1;
      stats[topicId].bestScore = Math.max(stats[topicId].bestScore, percentage);
    });
    return stats;
  }, [enrollment, level]);

  const getTopicQuizStatus = (topicId) => {
    const normalizedTopicId = normalizeTopicId(topicId);
    const topicProgress = topicProgressMap[normalizedTopicId] || {};
    const fallbackStats = quizStatsByTopic[normalizedTopicId] || {};

    const bestScore = Math.max(
      Number(topicProgress.bestQuizScore || 0),
      Number(fallbackStats.bestScore || 0)
    );
    const attempts = Math.max(
      Number(topicProgress.quizAttempts || 0),
      Number(fallbackStats.attempts || 0)
    );

    return {
      passed: Boolean(topicProgress.quizPassed || bestScore >= 70),
      bestScore,
      attempts,
    };
  };

  const getTopicGate = (topicId) => {
    const normalizedTopicId = normalizeTopicId(topicId);
    const topicIndex = topicIndexById[normalizedTopicId];

    if (topicIndex === undefined) {
      return {
        isUnlocked: false,
        quizUnlocked: false,
        completed: false,
        quizPassed: false,
        lockReason: 'Topic mapping not found for this level.',
      };
    }

    const currentProgress = topicProgressMap[normalizedTopicId] || {};
    const currentQuizStatus = getTopicQuizStatus(normalizedTopicId);

    if (topicIndex === 0) {
      return {
        isUnlocked: true,
        quizUnlocked: Boolean(currentProgress.completed),
        completed: Boolean(currentProgress.completed),
        quizPassed: currentQuizStatus.passed,
        lockReason: '',
      };
    }

    const previousTopic = orderedTopics[topicIndex - 1];
    const previousTopicId = getTopicId(previousTopic);
    const previousProgress = topicProgressMap[previousTopicId] || {};
    const previousQuizStatus = getTopicQuizStatus(previousTopicId);
    const isUnlocked = Boolean(previousProgress.completed && previousQuizStatus.passed);

    return {
      isUnlocked,
      quizUnlocked: isUnlocked && Boolean(currentProgress.completed),
      completed: Boolean(currentProgress.completed),
      quizPassed: currentQuizStatus.passed,
      lockReason: isUnlocked ? '' : 'Finish and pass the previous topic quiz (70%+) to unlock this topic.',
    };
  };

  const getProgressPercentage = () => {
    if (!orderedTopics.length) return 0;
    const completed = orderedTopics.filter((topic) => getTopicGate(getTopicId(topic)).completed).length;
    return Math.round((completed / orderedTopics.length) * 100);
  };

  const canCompleteLevel = Boolean(
    enrollment?.levels?.[level]
    && !enrollment.levels[level]?.completed
    && orderedTopics.length > 0
    && orderedTopics.every((topic) => {
      const topicGate = getTopicGate(getTopicId(topic));
      return topicGate.completed && topicGate.quizPassed;
    })
  );

  useEffect(() => {
    if (!highlightedTopicFromQuery) return;
    const existsInLevel = orderedTopics.some((topic) => getTopicId(topic) === highlightedTopicFromQuery);
    if (!existsInLevel) return;
    setActiveTopicId(highlightedTopicFromQuery);
  }, [highlightedTopicFromQuery, orderedTopics]);

  if (skillLoading || loading || (skill && skill._id !== id && skill.id !== id)) {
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

  if (!skill || (skill._id !== id && skill.id !== id)) {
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

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-12 text-center">
            <Lock className="w-20 h-20 text-gray-300 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              This Level is Locked
            </h2>
            <p className="text-gray-500 mb-6">
              Complete the previous level to unlock this content
            </p>
            <button
              onClick={() => navigate(`/skills/${id}`)}
              className="px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 transition shadow-sm"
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

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-12 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Not Enrolled in This Level
            </h2>
            <p className="text-gray-500 mb-6">
              Please enroll in the {level} level from the course overview page
            </p>
            <button
              onClick={() => navigate(`/skills/${id}`)}
              className="px-6 py-3 bg-gray-900 text-white rounded-full hover:bg-gray-800 transition shadow-sm"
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
          <div className="mb-8 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
              <span className="font-medium text-sm">{successMessage}</span>
            </div>
            <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-600 hover:text-emerald-900 transition-colors">
              ✕
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-8 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-3">
              <XCircle className="w-5 h-5 text-red-600" />
              <span className="font-medium text-sm">{error}</span>
            </div>
            <button onClick={() => dispatch(clearError())} className="text-red-600 hover:text-red-900 transition-colors">
              ✕
            </button>
          </div>
        )}

        {/* Back Button - Hidden on Mobile */}
        <button
          onClick={() => navigate(`/skills/${id}`)}
          className="group hidden lg:flex text-slate-400 hover:text-slate-800 mb-8 items-center space-x-2 transition-colors font-medium text-sm tracking-wide"
        >
          <span className="transform group-hover:-translate-x-1 transition-transform">←</span>
          <span>Course Overview</span>
        </button>

        {/* Premium Topic Header */}
        <div className="bg-white border border-slate-200 rounded-[2rem] shadow-sm p-8 md:p-12 mb-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-64 h-64 bg-blue-50/50 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-8">
            <div className="flex items-start gap-5">
              <div className={`w-14 h-14 md:w-16 md:h-16 shrink-0 rounded-2xl flex items-center justify-center border shadow-sm ${isLevelCompleted() ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-blue-50 border-blue-100 text-blue-600'
                }`}>
                {isLevelCompleted() ? <Trophy className="w-8 h-8" /> : <BookOpen className="w-8 h-8" />}
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight mb-2">
                  {skill.name} <span className="text-slate-300 font-light mx-1">|</span> {level.charAt(0).toUpperCase() + level.slice(1)}
                </h1>
                <p className="text-slate-500 text-lg">
                  {isLevelCompleted() ? "You have mastered this level!" : "Complete all topics to finish this level"}
                </p>
              </div>
            </div>
          </div>

          {/* Progress Bar Container */}
          <div className="mb-8 p-6 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="flex justify-between items-center text-sm font-bold text-slate-700 uppercase tracking-wide mb-3">
              <span>Overall Progress</span>
              <span className={isLevelCompleted() ? "text-emerald-600" : "text-blue-600"}>{progressPercentage}%</span>
            </div>
            <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ease-out relative ${isLevelCompleted() ? 'bg-emerald-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'
                  }`}
                style={{ width: `${progressPercentage}%` }}
              >
                <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite]"></div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4">
            {canCompleteLevel && (
              <button
                onClick={handleCompleteLevel}
                disabled={loading}
                className="flex-1 py-4 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition font-bold text-sm tracking-wide flex items-center justify-center space-x-2 shadow-lg shadow-slate-900/20"
              >
                <Trophy className="w-5 h-5" />
                <span>Complete {level.charAt(0).toUpperCase() + level.slice(1)} Level</span>
              </button>
            )}

            {!isLevelCompleted() && (
              <button
                onClick={handleUnenroll}
                disabled={loading}
                className="px-6 py-4 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 transition font-bold text-sm flex items-center justify-center space-x-2 shadow-sm"
              >
                <XCircle className="w-5 h-5" />
                <span>Unenroll</span>
              </button>
            )}
          </div>

          {/* Level Certificate */}
          {isLevelCompleted() && (
            <div className="mt-8 pt-8 border-t border-slate-100">
              <DownloadCertificate
                skillId={id}
                skillName={`${skill.name} - ${level.charAt(0).toUpperCase() + level.slice(1)} Level`}
                progress={progressPercentage}
                compact={false}
                level={level}
              />
            </div>
          )}
        </div>
        {/* Topics List Timeline */}
        <div className="bg-white border border-slate-200 rounded-[2rem] shadow-sm p-4 md:p-8">
          <div className="flex flex-col mb-8 md:mb-10 pl-2">
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center border border-blue-100 shrink-0">
                <BookOpen className="w-5 h-5 text-blue-600" />
              </div>
              Curriculum Map
            </h2>
            <p className="text-slate-500 mt-2 ml-14">Your journey step-by-step for the {level} level</p>

            {/* Module summary stats */}
            {moduleGroups.length > 0 && (
              <div className="ml-14 mt-3 flex flex-wrap gap-2">
                <span className="text-xs font-semibold bg-blue-50 text-blue-600 px-2.5 py-1 rounded-lg">
                  {moduleGroups.length} Modules
                </span>
                <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">
                  {topics.length} Topics
                </span>
                {moduleGroups.reduce((sum, m) => sum + (m.estimatedTime?.hours || 0), 0) > 0 && (
                  <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">
                    ~{moduleGroups.reduce((sum, m) => sum + (m.estimatedTime?.hours || 0), 0)}h estimated
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="relative">
            {moduleGroups?.length > 0 ? (
              // NEW NESTED MODULE-TOPIC VIEW
              <div className="space-y-12 pl-2">
                {moduleGroups.map((module, mIdx) => (
                  <div key={module.id || `module-${mIdx}`} className="mb-10 last:mb-0">

                    {/* Modern Module Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6 relative">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-sm font-bold shadow-sm">
                          {mIdx + 1}
                        </span>
                        <h4 className="text-sm uppercase tracking-widest font-bold text-slate-600">
                          Module {mIdx + 1}
                        </h4>
                      </div>
                      <div className="flex-1 h-px bg-slate-200 hidden sm:block" />
                      <h3 className="text-xl md:text-2xl font-bold text-slate-900">{module.title}</h3>
                    </div>

                    {/* Topics Timeline Wrapper */}
                    <div className="relative border-l-2 border-slate-200 ml-[1.125rem] md:ml-[1.125rem] space-y-6">

                      {sortByOrder(module.topics || []).map((topic, tIdx) => {
                        const topicId = getTopicId(topic);
                        const isActive = activeTopicId === topicId;
                        const topicGate = getTopicGate(topicId);
                        const isUnlocked = topicGate.isUnlocked;
                        const isCompleted = topicGate.completed;
                        const isQuizPassed = topicGate.quizPassed;
                        const enrichmentState = topicEnrichment[topicId] || {};
                        const quizState = topicQuizState[topicId] || {};
                        const topicIndex = topicIndexById[topicId] ?? tIdx;

                        return (
                          <div key={topicId || `topic-${mIdx}-${tIdx}`} className="relative pl-8 md:pl-10">
                            {/* Timeline Node */}
                            <div
                              className={`absolute left-0 top-6 -translate-x-[50%] w-7 h-7 rounded-full border-[3px] flex items-center justify-center transition-colors shadow-sm
                                ${!isUnlocked
                                  ? 'bg-slate-100 border-slate-300 text-slate-400'
                                  : isCompleted
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                                  : isActive
                                    ? 'bg-blue-50 border-blue-600 text-blue-700'
                                    : 'bg-white border-slate-300 text-slate-400'
                                }
                              `}
                            >
                              {!isUnlocked
                                ? <Lock className="w-3.5 h-3.5" />
                                : isCompleted
                                  ? <CheckCircle className="w-3.5 h-3.5" />
                                  : <span className="text-[11px] font-bold">{topicIndex + 1}</span>}
                            </div>

                            {/* Topic Interactive Card */}
                            <div
                              onClick={() => handleTopicClick(topicId)}
                              className={`
                                group border rounded-xl cursor-pointer transition-all duration-200 relative overflow-hidden
                                ${!isUnlocked
                                  ? 'bg-slate-50 border-slate-200 opacity-80'
                                  : isActive
                                  ? 'bg-white border-slate-300 shadow-md ring-1 ring-slate-100'
                                  : isCompleted
                                    ? 'bg-emerald-50/30 border-emerald-100 hover:bg-emerald-50/60 hover:border-emerald-200'
                                    : 'bg-white border-slate-200 hover:border-blue-200 hover:shadow-sm'
                                }
                              `}
                            >
                              {/* Topic Header Info */}
                              <div className={`p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-all`}>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2.5 mb-2">
                                    <h5 className={`text-[15px] md:text-lg font-semibold transition-colors ${isActive ? 'text-slate-900' : isCompleted ? 'text-emerald-900' : 'text-slate-800 group-hover:text-slate-900'}`}>
                                      {topic.title}
                                    </h5>
                                    {isCompleted && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-100 text-emerald-700">Done</span>}
                                    {isQuizPassed && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-blue-100 text-blue-700">Quiz Passed</span>}
                                    {!isUnlocked && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-slate-200 text-slate-700">Locked</span>}
                                  </div>
                                  <p className="text-sm text-slate-500 leading-relaxed pr-4">{topic.description}</p>
                                  {!isUnlocked && (
                                    <p className="text-xs text-slate-500 mt-2 font-medium">{topicGate.lockReason}</p>
                                  )}
                                </div>

                                {/* Stats pills inline */}
                                <div className="flex flex-row md:flex-col items-center md:items-end gap-2.5 shrink-0">
                                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    {topic.estimatedTime?.hours || 1}h est.
                                  </div>
                                </div>
                              </div>

                              {/* ══ EXPANDED ACTIONS & CONTENT ══ */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`grid transition-all duration-300 ease-in-out
                                ${isActive ? 'grid-rows-[1fr] opacity-100 border-t border-slate-200 bg-slate-50/50' : 'grid-rows-[0fr] opacity-0'}`}
                              >
                                <div className="overflow-hidden">
                                  <div className="p-5 md:p-6 space-y-6">
                                    {/* Action Buttons Row */}
                                    <div className="flex flex-wrap items-center gap-3">
                                      <button
                                        onClick={() => handleAttemptQuiz(topic)}
                                        disabled={!isUnlocked || !topicGate.quizUnlocked || quizState.loading}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                      >
                                        <PlayCircle className="w-4 h-4 text-blue-500" />
                                        <span>
                                          {quizState.loading
                                            ? 'Generating...'
                                            : !isUnlocked
                                              ? 'Locked'
                                              : !topicGate.quizUnlocked
                                                ? 'Complete Topic First'
                                                : 'Check Knowledge'}
                                        </span>
                                      </button>

                                      <button
                                        onClick={() => handleOpenTopicResources(topic)}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition duration-200"
                                      >
                                        <BookOpen className="w-4 h-4 text-emerald-500" />
                                        <span>External Resources</span>
                                      </button>

                                      <div className="hidden md:block flex-1" />

                                      <button
                                        onClick={() => handleTopicToggle(topicId, isCompleted)}
                                        disabled={progressLoading || (!isUnlocked && !isCompleted)}
                                        className={`shrink-0 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 border shadow-sm ${isCompleted
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                            : 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 hover:border-indigo-700'
                                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                                      >
                                        {isCompleted ? (
                                          <>
                                            <CheckCircle className="w-4 h-4" />
                                            <span>Completed</span>
                                          </>
                                        ) : (
                                          <>
                                            {!isUnlocked ? <Lock className="w-4 h-4" /> : <Circle className="w-4 h-4 opacity-70 border-white/50" />}
                                            <span>{!isUnlocked ? 'Locked' : 'Mark Complete'}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>

                                    {/* Inline AI Resources Panel */}
                                    {enrichmentState.loading && (
                                      <div className="animate-pulse flex items-center text-sm text-slate-500 gap-2 p-4 bg-white border border-slate-200 rounded-xl"><div className="w-4 h-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin"></div> Fetching resources...</div>
                                    )}
                                    {enrichmentState.error && (
                                      <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100">{enrichmentState.error}</div>
                                    )}
                                    {!enrichmentState.loading && !enrichmentState.error && enrichmentState.data && (
                                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                                        <p className="text-xs font-bold text-slate-500 mb-4 uppercase tracking-wide flex items-center gap-2">
                                          <BookOpen className="w-4 h-4 text-slate-400" /> Recommended Study Materials
                                        </p>
                                        <div className="grid gap-6 md:grid-cols-3">
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Watch <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.videos || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.videos || []).slice(0, 3).map((item, i) => (
                                                <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-blue-600 hover:text-blue-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Read <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.documentation || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.documentation || []).slice(0, 3).map((item, i) => (
                                                <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-indigo-600 hover:text-indigo-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                          <div>
                                            <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-100 pb-2">Practice <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.tutorials || []).length})</span></p>
                                            <div className="space-y-2">
                                              {(enrichmentState.data.resources?.tutorials || []).slice(0, 3).map((item, i) => (
                                                <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-emerald-600 hover:text-emerald-700 hover:underline truncate">
                                                  • {item.title}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {/* Inline Quiz Panel */}
                                    {quizState.expanded && !quizState.loading && (
                                      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
                                        {quizState.error && (
                                          <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100">{quizState.error}</div>
                                        )}
                                        {!quizState.error && (!quizState.questions || quizState.questions.length === 0) && (
                                          <div className="p-6 bg-slate-50/50 border border-slate-200 text-center rounded-xl">
                                            <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                            <p className="text-sm font-medium text-slate-600">Quiz is not available right now. Please try again later.</p>
                                          </div>
                                        )}
                                        {quizState.questions && quizState.questions.length > 0 && (
                                          <div className="space-y-6">
                                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center border border-indigo-100">
                                                  <Trophy className="w-4 h-4 text-indigo-500" />
                                                </div>
                                                Knowledge Review
                                              </h4>
                                              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">{quizState.questions.length} Questions</span>
                                            </div>

                                            {quizState.questions.map((q, qIndex) => (
                                              <div key={q.id}>
                                                <h5 className="text-[15px] font-semibold text-slate-900 mb-4 px-2 tracking-tight">
                                                  <span className="text-indigo-500 mr-2">{qIndex + 1}.</span> {q.question}
                                                </h5>
                                                <div className="space-y-2.5">
                                                  {q.options.map((opt, optIndex) => {
                                                    const isSelected = quizState.answers?.[qIndex] === optIndex;
                                                    const showResult = quizState.submitted;
                                                    const isCorrect = q.correctIndex === optIndex;

                                                    let optionClasses = 'w-full text-left p-4 rounded-xl text-[14px] font-medium transition-all duration-200 border text-slate-700 ';

                                                    if (showResult) {
                                                      if (isCorrect) optionClasses += 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-sm';
                                                      else if (isSelected) optionClasses += 'bg-red-50 border-red-200 text-red-800 opacity-80';
                                                      else optionClasses += 'bg-slate-50 border-slate-200 opacity-60';
                                                    } else {
                                                      if (isSelected) optionClasses += 'bg-indigo-50 border-indigo-300 text-indigo-800 shadow-md ring-1 ring-indigo-100 scale-[1.01]';
                                                      else optionClasses += 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50 hover:shadow-sm';
                                                    }

                                                    return (
                                                      <button
                                                        key={optIndex}
                                                        disabled={showResult}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setTopicQuizState((prev) => ({
                                                            ...prev,
                                                            [topicId]: {
                                                              ...prev[topicId],
                                                              error: '',
                                                              answers: {
                                                                ...(prev[topicId]?.answers || {}),
                                                                [qIndex]: optIndex,
                                                              },
                                                            },
                                                          }));
                                                        }}
                                                        className={optionClasses}
                                                      >
                                                        <div className="flex items-center gap-4">
                                                          <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${showResult && isCorrect ? 'bg-emerald-500 border-emerald-500 text-white' : showResult && isSelected ? 'bg-red-500 border-red-500 text-white' : isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-slate-50'}`}>
                                                            {(showResult && isCorrect) ? <CheckCircle className="w-3 h-3" /> : (showResult && isSelected) ? <XCircle className="w-3 h-3" /> : isSelected ? <div className="w-1.5 h-1.5 bg-white rounded-full" /> : null}
                                                          </div>
                                                          <span className="leading-snug">{opt}</span>
                                                        </div>
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                                {quizState.submitted && q.explanation && (
                                                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3 shadow-sm mx-1">
                                                    <div className="text-slate-400 shrink-0"><BookOpen className="w-4 h-4" /></div>
                                                    <p className="text-sm text-slate-700 leading-relaxed font-medium">{q.explanation}</p>
                                                  </div>
                                                )}
                                              </div>
                                            ))}

                                            <div className="flex items-center justify-between pt-6 border-t border-slate-100 mt-6">
                                              {quizState.submitted ? (
                                                <div className={`flex items-center gap-3 px-5 py-3 rounded-xl text-sm font-bold shadow-sm ${quizState.passed ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                                                  {quizState.passed ? <Trophy className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5 text-red-500" />}
                                                  <span>Score: {quizState.score}% ({quizState.correct}/{quizState.total})<span className="hidden sm:inline"> – {quizState.passed ? 'Passed!' : 'Review the material and try again'}</span></span>
                                                </div>
                                              ) : (
                                                <div /> // spacer
                                              )}
                                              {!quizState.submitted && quizState.questions && quizState.questions.length > 0 && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleSubmitQuiz(topic);
                                                  }}
                                                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-xl hover:bg-indigo-600 text-sm font-bold transition-all shadow-sm hover:shadow-md ml-auto"
                                                >
                                                  <span>Submit Answers</span>
                                                  <ArrowRight className="w-4 h-4" />
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              // LEGACY FLAT TOPIC VIEW (For older generated courses without modules)
              <div className="relative before:absolute before:inset-0 before:ml-[1.125rem] before:-translate-x-px before:h-full before:w-0.5 before:bg-slate-200 space-y-6 pl-2">
                <div className="text-sm font-medium text-slate-500 italic mb-4">Legacy Format View</div>
                {topics.map((topic) => {
                  const topicId = getTopicId(topic);
                  const isActive = activeTopicId === topicId;
                  const topicGate = getTopicGate(topicId);
                  const isUnlocked = topicGate.isUnlocked;
                  const isCompleted = topicGate.completed;
                  const isQuizPassed = topicGate.quizPassed;
                  return (
                    <div key={topicId || topic.title} className="relative pl-10 group" onClick={() => handleTopicClick(topicId)}>
                      <div className={`absolute left-0 top-5 -translate-x-[50%] w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white transition-colors group-hover:border-blue-400 cursor-pointer ${!isUnlocked ? 'border-slate-300 bg-slate-100' : isCompleted ? 'border-emerald-500' : isActive ? 'border-blue-500' : 'border-slate-300'}`}>
                        {!isUnlocked
                          ? <Lock className="w-3 h-3 text-slate-400" />
                          : isCompleted
                            ? <CheckCircle className="w-4 h-4 text-emerald-500" />
                            : <Circle className="w-2 h-2 fill-current text-slate-300 group-hover:text-blue-400 transition-colors" />}
                      </div>
                      <div className={`p-5 border rounded-xl transition-all duration-200 cursor-pointer ${!isUnlocked ? 'bg-slate-50 border-slate-200 opacity-80' : isActive ? 'bg-white border-blue-300 shadow-sm ring-1 ring-blue-100' : isCompleted ? 'bg-emerald-50/30 border-emerald-200' : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
                        <h5 className="font-semibold text-slate-800">{topic.title}</h5>
                        <p className="text-sm text-slate-500 mt-1">{topic.description}</p>
                        {!isUnlocked && <p className="text-xs text-slate-500 mt-2 font-medium">{topicGate.lockReason}</p>}
                        {isQuizPassed && <p className="text-xs text-blue-600 mt-2 font-semibold">Quiz passed (70%+)</p>}

                        <div className={`grid transition-all duration-300 ease-in-out ${isActive ? `grid-rows-[1fr] opacity-100 mt-4` : 'grid-rows-[0fr] opacity-0'}`}>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-3">
                              <button
                                disabled={!isUnlocked || !topicGate.quizUnlocked}
                                onClick={(e) => { e.stopPropagation(); handleAttemptQuiz(topic); }}
                                className="text-sm font-semibold flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                              ><PlayCircle className="w-4 h-4 text-blue-500" /> Quiz</button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleOpenTopicResources(topic); }}
                                className="text-sm font-semibold flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50"
                              ><BookOpen className="w-4 h-4 text-emerald-500" /> Resources</button>
                              <button
                                disabled={progressLoading || (!isUnlocked && !isCompleted)}
                                onClick={(e) => { e.stopPropagation(); handleTopicToggle(topicId, isCompleted); }}
                                className="ml-auto text-sm font-semibold px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
                              >{isCompleted ? 'Completed' : !isUnlocked ? 'Locked' : 'Mark Complete'}</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {topics.length === 0 && (
            <div className="text-center py-16 bg-slate-50/50 rounded-[1.5rem] border-2 border-slate-200 border-dashed m-4">
              <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm border border-slate-200">
                <Navigation className="w-6 h-6 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">No Content Listed</h3>
              <p className="text-slate-500">There are currently no topics available to display for this level.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default LevelLearning;
