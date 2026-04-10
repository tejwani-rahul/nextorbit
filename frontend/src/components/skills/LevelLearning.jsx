import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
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
import { CheckCircle, Circle, Lock, Trophy, ArrowLeft, PlayCircle, XCircle, BookOpen, AlertTriangle, Navigation, ArrowRight, Clock, Layers, ChevronDown, Loader2, ChevronRight, ExternalLink, Terminal } from 'lucide-react';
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
  const [topicQuizState, setTopicQuizState] = useState({}); // { [topicId]: { loading, error, questions, answers, submitted, score, passed, moduleId, expanded } }
  const [topicUnitResources, setTopicUnitResources] = useState({}); // { [topicId]: { loading, error, source, units } }
  const [selectedUnitState, setSelectedUnitState] = useState(null); // { topicId, unitId, unitIndex, title, unit }
  const [expandedObjectivesByModule, setExpandedObjectivesByModule] = useState({});

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(400);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);

  const handleMouseDown = useCallback((e) => { e.preventDefault(); setIsResizing(true); }, []);
  const handleDoubleClick = useCallback(() => { setSidebarWidth(400); }, []);
  const handleMouseMove = useCallback((e) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    if (newWidth >= 320 && newWidth <= 900) setSidebarWidth(newWidth);
  }, [isResizing]);
  const handleMouseUp = useCallback(() => { setIsResizing(false); }, []);

  useEffect(() => {
    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isSidebarOpen) setIsSidebarOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  useEffect(() => {
    if (id) {
      dispatch(fetchSkillById(id));
      dispatch(fetchSkillEnrollment(id));
    }
  }, [id, dispatch]);

  useEffect(() => {
    setActiveTopicId(null);
    setSelectedUnitState(null);
    setIsSidebarOpen(false);
    setTopicUnitResources({});
    setTopicQuizState({});
  }, [id, level]);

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

  const handleObjectivesToggle = (moduleKey) => {
    setExpandedObjectivesByModule((prev) => ({
      ...prev,
      [moduleKey]: !prev[moduleKey],
    }));
  };

  const getUnitId = (topicId, unit, unitIndex) => {
    return normalizeTopicId(unit?.id || `${topicId}-unit-${unitIndex}`);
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

  const handleUnitClick = async (topic, unit, unitIndex, event) => {
    event?.stopPropagation?.();

    const topicId = getTopicId(topic);
    if (!topicId) return;

    const unitId = getUnitId(topicId, unit, unitIndex);
    setSelectedUnitState({
      topicId,
      unitId,
      unitIndex,
      title: unit?.title || `Unit ${unitIndex + 1}`,
      unit: unit,
      parentTopic: topic.title,
    });
    setIsSidebarOpen(true);

    const cachedTopicUnits = topicUnitResources[topicId];
    if (cachedTopicUnits?.units?.length) {
      return;
    }

    setTopicUnitResources((prev) => ({
      ...prev,
      [topicId]: {
        ...(prev[topicId] || {}),
        loading: true,
        error: '',
      },
    }));

    try {
      const response = await apiClient.post(`/skills/${id}/topics/${topicId}/unit-resources`);
      const units = response.data?.data?.units || [];

      setTopicUnitResources((prev) => ({
        ...prev,
        [topicId]: {
          loading: false,
          error: '',
          source: response.data?.data?.source || 'cache',
          units,
        },
      }));
    } catch (err) {
      setTopicUnitResources((prev) => ({
        ...prev,
        [topicId]: {
          ...(prev[topicId] || {}),
          loading: false,
          error: err.response?.data?.message || err.message || 'Failed to load unit resources',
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
    <div className="h-[100dvh] lg:h-screen w-full bg-slate-50 flex flex-col lg:flex-row relative overflow-hidden">
      <DashboardNavbar mobileTitle="Skill Learning" />

      <div className="flex-1 transition-all duration-300 h-full overflow-y-auto roadmap-scroll-area">
        <main className="max-w-5xl mx-auto px-4 lg:px-6 py-8 pt-20 lg:pt-8 pb-32">
        {/* Success Message */}
        {successMessage && (
          <div className="mb-8 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
              <span className="font-medium text-sm">{successMessage}</span>
            </div>
            <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-600 hover:text-emerald-900 transition-colors">
              X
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
              X
            </button>
          </div>
        )}

        {/* Back Button - Hidden on Mobile */}
        <button
          onClick={() => navigate(`/skills/${id}`)}
          className="group hidden lg:flex text-slate-400 hover:text-slate-800 mb-8 items-center space-x-2 transition-colors font-medium text-sm tracking-wide"
        >
          <span className="transform group-hover:-translate-x-1 transition-transform">&lt;-</span>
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
        {/* Curriculum Map */}
        <div className="bg-white border border-slate-200 rounded-[2rem] shadow-sm p-4 md:p-8">
          <div className="flex flex-col mb-8 md:mb-10 pl-2">
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center border border-blue-100 shrink-0">
                <Layers className="w-5 h-5 text-blue-600" />
              </div>
              Curriculum Map
            </h2>
            <p className="text-slate-500 mt-2 ml-14">Your learning journey for the {level} level</p>
            {moduleGroups.length > 0 && (
              <div className="ml-14 mt-3 flex flex-wrap gap-2">
                <span className="text-xs font-semibold bg-blue-50 text-blue-600 px-2.5 py-1 rounded-lg border border-blue-100">{moduleGroups.length} Modules</span>
                <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">{moduleGroups.reduce((sum, m) => sum + (m.topics?.length || 0), 0)} Topics</span>
                <span className="text-xs font-semibold bg-violet-50 text-violet-600 px-2.5 py-1 rounded-lg border border-violet-100">{moduleGroups.reduce((sum, m) => sum + (m.topics || []).reduce((ts, t) => ts + (t.subtopics?.length || 0), 0), 0)} Units</span>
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
              <div className="space-y-6">
                {moduleGroups.map((module, mIdx) => {
                  const moduleKey = module.id || `module-${mIdx}`;
                  const moduleTopics = sortByOrder(module.topics || []);
                  const moduleTopicCount = moduleTopics.length;
                  const moduleCompletedTopics = moduleTopics.filter(t => getTopicGate(getTopicId(t)).completed).length;
                  const hasObjectives = Array.isArray(module.learningObjectives) && module.learningObjectives.length > 0;
                  const objectivesExpanded = Boolean(expandedObjectivesByModule[moduleKey]);

                  return (
                    <div key={moduleKey} className="mb-10 last:mb-0">
                      {/* Modern Module Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center justify-center w-7 h-7 rounded border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold">
                            {mIdx + 1}
                          </span>
                          <h4 className="text-xs uppercase tracking-widest font-bold text-slate-500">
                            Module {mIdx + 1}
                          </h4>
                        </div>
                        <div className="flex-1 h-px bg-slate-100 hidden sm:block" />
                        <h3 className="text-lg md:text-xl font-bold text-slate-800">{module.title}</h3>
                        
                        <div className="flex items-center gap-3 shrink-0 ml-auto">
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-slate-50 px-2 py-1 rounded border border-slate-200">
                            <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                            {moduleTopicCount} Topics
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-slate-50 px-2 py-1 rounded border border-slate-200">
                            <CheckCircle className="w-3.5 h-3.5 text-blue-500" />
                            {moduleCompletedTopics}/{moduleTopicCount} Completed
                          </div>
                        </div>
                      </div>

                      {/* MODULE BODY */}
                      <div className="bg-white">
                        <div className="overflow-hidden">
                          <div className="pb-6 pt-2">
                            {hasObjectives && (
                              <div className="mb-6 bg-indigo-50/50 rounded-xl border border-indigo-100 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => handleObjectivesToggle(moduleKey)}
                                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-indigo-50 transition-colors"
                                >
                                  <div className="flex items-center gap-2">
                                    <p className="text-xs font-bold text-indigo-600 uppercase tracking-wide">Learning Objectives</p>
                                    <span className="text-[11px] font-semibold text-indigo-500 bg-indigo-100 px-2 py-0.5 rounded-full">
                                      {module.learningObjectives.length}
                                    </span>
                                  </div>
                                  <ChevronDown className={`w-4 h-4 text-indigo-500 transition-transform duration-200 ${objectivesExpanded ? 'rotate-180' : ''}`} />
                                </button>

                                <div className={`grid transition-all duration-300 ease-in-out ${objectivesExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                  <div className="overflow-hidden">
                                    <ul className="space-y-1.5 px-4 pb-4">
                                      {module.learningObjectives.slice(0, 5).map((obj, oi) => (
                                        <li key={oi} className="text-sm text-slate-700 flex items-start gap-2">
                                          <span className="text-indigo-400 mt-0.5 shrink-0">&#8226;</span>
                                          <span>{obj}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* TOPICS TIMELINE */}
                            <div className="relative border-l-2 border-slate-200 ml-4 space-y-5">
                              {moduleTopics.map((topic, tIdx) => {
                                const topicId = getTopicId(topic);
                                const isActive = activeTopicId === topicId;
                                const topicGate = getTopicGate(topicId);
                                const isUnlocked = topicGate.isUnlocked;
                                const isCompleted = topicGate.completed;
                                const isQuizPassed = topicGate.quizPassed;
                                const quizState = topicQuizState[topicId] || {};
                                const topicIndex = topicIndexById[topicId] ?? tIdx;
                                const units = sortByOrder(topic.subtopics || []);
                                const selectedUnitInTopic = selectedUnitState?.topicId === topicId ? selectedUnitState : null;

                                return (
                                  <div key={topicId || `t-${mIdx}-${tIdx}`} className="relative pl-8 md:pl-10">
                                    <div className={`absolute left-0 top-5 -translate-x-[50%] w-7 h-7 rounded-full border-[3px] flex items-center justify-center transition-colors shadow-sm ${!isUnlocked ? 'bg-slate-100 border-slate-300 text-slate-400' : isCompleted ? 'bg-emerald-50 border-emerald-500 text-emerald-600' : isActive ? 'bg-blue-50 border-blue-600 text-blue-700' : 'bg-white border-slate-300 text-slate-400'}`}>
                                      {!isUnlocked ? <Lock className="w-3.5 h-3.5" /> : isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> : <span className="text-[11px] font-bold">{topicIndex + 1}</span>}
                                    </div>
                                    <div
                                      onClick={() => isUnlocked && handleTopicClick(topicId)}
                                      className={`border rounded-xl transition-all duration-200 relative overflow-hidden ${!isUnlocked ? 'bg-slate-50 border-slate-200 opacity-75 cursor-not-allowed' : isActive ? 'bg-white border-slate-300 shadow-md ring-1 ring-slate-100 cursor-pointer' : isCompleted ? 'bg-emerald-50/30 border-emerald-100 hover:bg-emerald-50/60 cursor-pointer' : 'bg-white border-slate-200 hover:border-blue-200 hover:shadow-sm cursor-pointer'}`}
                                    >
                                      <div className="p-4 md:p-5 flex items-start justify-between gap-3">
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center gap-2 flex-wrap mb-1">
                                            <h5 className={`text-[15px] md:text-base font-semibold ${isActive ? 'text-slate-900' : isCompleted ? 'text-emerald-900' : 'text-slate-800'}`}>{topic.title}</h5>
                                            {isCompleted && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-100 text-emerald-700">Done</span>}
                                            {isQuizPassed && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-blue-100 text-blue-700">Quiz &#10003;</span>}
                                            {!isUnlocked && <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-slate-200 text-slate-600">Locked</span>}
                                          </div>
                                          <p className="text-sm text-slate-500 leading-relaxed line-clamp-2">{topic.description}</p>
                                          {!isUnlocked && <p className="text-xs text-slate-500 mt-1.5 font-medium">{topicGate.lockReason}</p>}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          {units.length > 0 && <span className="text-xs font-medium text-violet-600 bg-violet-50 px-2 py-1 rounded-md border border-violet-100">{units.length} units</span>}
                                          <div className="text-xs font-medium text-slate-500 bg-slate-50 px-2 py-1 rounded-md border border-slate-200 flex items-center gap-1"><Clock className="w-3 h-3" /> {topic.estimatedTime?.hours || 1}h</div>
                                          {isUnlocked && <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isActive ? 'rotate-180' : ''}`} />}
                                        </div>
                                      </div>

                                      {/* EXPANDED TOPIC */}
                                      <div onClick={(e) => e.stopPropagation()} className={`grid transition-all duration-300 ease-in-out ${isActive ? 'grid-rows-[1fr] opacity-100 border-t border-slate-200' : 'grid-rows-[0fr] opacity-0'}`}>
                                        <div className="overflow-hidden">
                                          <div className="p-4 md:p-5 space-y-5 bg-slate-50/30">
                                            {/* UNITS */}
                                            {units.length > 0 && (
                                              <div>
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-widest mb-3 pl-1">
                                                  <BookOpen className="w-3.5 h-3.5 text-slate-400" /> Learning Units
                                                </div>
                                                <div className="space-y-2">
                                                  {units.map((unit, uIdx) => (
                                                    (() => {
                                                      const unitId = getUnitId(topicId, unit, uIdx);
                                                      const isSelectedUnit = selectedUnitInTopic?.unitId === unitId;

                                                      return (
                                                    <div
                                                      key={unit.id || `u-${uIdx}`}
                                                      onClick={(e) => handleUnitClick(topic, unit, uIdx, e)}
                                                      className={`group/unit relative flex flex-col p-3 sm:px-4 text-sm rounded-lg border text-slate-700 shadow-sm transition-colors cursor-pointer ${
                                                        isSelectedUnit
                                                          ? 'bg-indigo-50/60 border-indigo-200 ring-1 ring-indigo-100'
                                                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300'
                                                      }`}
                                                    >
                                                      <div className="flex items-center">
                                                        <div className={`flex-shrink-0 w-8 h-8 rounded-md flex items-center justify-center mr-3 transition-colors ${
                                                          isSelectedUnit
                                                            ? 'text-indigo-700 bg-white border border-indigo-200'
                                                            : 'text-indigo-600 bg-indigo-50/50 group-hover/unit:text-indigo-600 group-hover/unit:bg-indigo-50 group-hover/unit:border-indigo-200'
                                                        }`}>
                                                          <PlayCircle className="w-4 h-4 text-indigo-500" />
                                                        </div>
                                                        <div className="flex-1 min-w-0 pr-3">
                                                          <h6 className={`truncate transition-colors text-[13px] font-medium ${isSelectedUnit ? 'text-indigo-900' : 'text-slate-700 group-hover/unit:text-indigo-600'}`}>
                                                            {unit.title}
                                                          </h6>
                                                        </div>
                                                        <div className="shrink-0 pl-1">
                                                          <div className={`w-7 h-7 rounded-md border flex items-center justify-center transition-all ${isSelectedUnit ? 'bg-indigo-600 text-white border-indigo-600 translate-x-0.5' : 'bg-white text-slate-300 border-slate-200 group-hover/unit:text-indigo-600 group-hover/unit:border-indigo-200 group-hover/unit:translate-x-0.5'}`}>
                                                            <ChevronRight className="w-4 h-4" />
                                                          </div>
                                                        </div>
                                                        {unit.estimatedTime?.hours > 0 && (
                                                          <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-auto whitespace-nowrap">
                                                            {unit.estimatedTime.hours}h
                                                          </span>
                                                        )}
                                                      </div>
                                                      <div className="ml-11">
                                                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{unit.description}</p>
                                                        {unit.keyPoints?.length > 0 && (
                                                          <div className="space-y-1.5 mt-2">
                                                            {unit.keyPoints.map((point, pi) => (
                                                              <div key={pi} className="flex items-start gap-2 text-xs text-slate-600">
                                                                <span className="text-indigo-400 mt-0.5 shrink-0">&#9656;</span>
                                                                <span className="leading-relaxed">{point}</span>
                                                              </div>
                                                            ))}
                                                          </div>
                                                        )}
                                                        {unit.tasks?.length > 0 && (
                                                          <div className="flex flex-wrap gap-1.5 mt-3">
                                                            {unit.tasks.map((task, ti) => {
                                                              const typeStyles = { theoretical: 'bg-blue-50 text-blue-700 border-blue-100', practical: 'bg-amber-50 text-amber-700 border-amber-100', project: 'bg-emerald-50 text-emerald-700 border-emerald-100', exercise: 'bg-orange-50 text-orange-700 border-orange-100', quiz: 'bg-indigo-50 text-indigo-700 border-indigo-100' };
                                                              const typeIcons = { theoretical: '\uD83D\uDCD6', practical: '\uD83D\uDD27', project: '\uD83C\uDFD7\uFE0F', exercise: '\u270F\uFE0F', quiz: '\uD83D\uDCDD' };
                                                              return (
                                                                <span key={task.id || ti} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${typeStyles[task.type] || 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                                                                  <span>{typeIcons[task.type] || '\uD83D\uDCC4'}</span>
                                                                  <span className="truncate max-w-[140px]">{task.title}</span>
                                                                </span>
                                                              );
                                                            })}
                                                          </div>
                                                        )}
                                                      </div>
                                                    </div>
                                                      );
                                                    })()
                                                  ))}
                                                </div>
                                              </div>
                                            )}

                                            {/* ACTION BUTTONS */}
                                            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200">
                                              <button onClick={() => handleAttemptQuiz(topic)} disabled={!isUnlocked || !topicGate.quizUnlocked || quizState.loading} className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed">
                                                <PlayCircle className="w-4 h-4 text-blue-500" />
                                                <span>{quizState.loading ? 'Generating...' : !isUnlocked ? 'Locked' : !topicGate.quizUnlocked ? 'Complete First' : 'Check Knowledge'}</span>
                                              </button>
                                              <div className="hidden md:block flex-1" />
                                              <button onClick={() => handleTopicToggle(topicId, isCompleted)} disabled={progressLoading || (!isUnlocked && !isCompleted)} className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all border shadow-sm ${isCompleted ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100' : 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'} disabled:opacity-50 disabled:cursor-not-allowed`}>
                                                {isCompleted ? (<><CheckCircle className="w-4 h-4" /><span>Completed</span></>) : (<><Circle className="w-4 h-4 opacity-70" /><span>{!isUnlocked ? 'Locked' : 'Mark Complete'}</span></>)}
                                              </button>
                                            </div>

                                            {/* QUIZ PANEL */}
                                            {quizState.expanded && !quizState.loading && (
                                              <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-5 space-y-4">
                                                {quizState.error && <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100">{quizState.error}</div>}
                                                {!quizState.error && (!quizState.questions || quizState.questions.length === 0) && (
                                                  <div className="p-6 bg-slate-50/50 border border-slate-200 text-center rounded-xl"><Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" /><p className="text-sm font-medium text-slate-600">Quiz not available right now.</p></div>
                                                )}
                                                {quizState.questions && quizState.questions.length > 0 && (
                                                  <div className="space-y-5">
                                                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                                      <h4 className="font-bold text-slate-900 flex items-center gap-2"><div className="w-7 h-7 rounded-full bg-indigo-50 flex items-center justify-center border border-indigo-100"><Trophy className="w-3.5 h-3.5 text-indigo-500" /></div>Knowledge Review</h4>
                                                      <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">{quizState.questions.length} Qs</span>
                                                    </div>
                                                    {quizState.questions.map((q, qIndex) => (
                                                      <div key={q.id || `q-${qIndex}`}>
                                                        <h5 className="text-sm font-semibold text-slate-900 mb-3 px-1"><span className="text-indigo-500 mr-1.5">{qIndex + 1}.</span>{q.question}</h5>
                                                        <div className="space-y-2">
                                                          {q.options.map((opt, optIndex) => {
                                                            const isSelected = quizState.answers?.[qIndex] === optIndex;
                                                            const showResult = quizState.submitted;
                                                            const isCorrect = q.correctIndex === optIndex;
                                                            let cls = 'w-full text-left p-3.5 rounded-xl text-[13px] font-medium transition-all border ';
                                                            if (showResult) { if (isCorrect) cls += 'bg-emerald-50 border-emerald-300 text-emerald-800'; else if (isSelected) cls += 'bg-red-50 border-red-200 text-red-800 opacity-80'; else cls += 'bg-slate-50 border-slate-200 opacity-50'; }
                                                            else { if (isSelected) cls += 'bg-indigo-50 border-indigo-300 text-indigo-800 ring-1 ring-indigo-100'; else cls += 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50'; }
                                                            return (
                                                              <button key={optIndex} disabled={showResult} onClick={(e) => { e.stopPropagation(); setTopicQuizState(prev => ({ ...prev, [topicId]: { ...prev[topicId], error: '', answers: { ...(prev[topicId]?.answers || {}), [qIndex]: optIndex } } })); }} className={cls}>
                                                                <div className="flex items-center gap-3">
                                                                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${showResult && isCorrect ? 'bg-emerald-500 border-emerald-500 text-white' : showResult && isSelected ? 'bg-red-500 border-red-500 text-white' : isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-slate-50'}`}>
                                                                    {(showResult && isCorrect) ? <CheckCircle className="w-2.5 h-2.5" /> : (showResult && isSelected) ? <XCircle className="w-2.5 h-2.5" /> : isSelected ? <div className="w-1.5 h-1.5 bg-white rounded-full" /> : null}
                                                                  </div>
                                                                  <span>{opt}</span>
                                                                </div>
                                                              </button>
                                                            );
                                                          })}
                                                        </div>
                                                        {quizState.submitted && q.explanation && (
                                                          <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-start gap-2"><BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" /><p className="text-xs text-slate-600 leading-relaxed">{q.explanation}</p></div>
                                                        )}
                                                      </div>
                                                    ))}
                                                    <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                                                      {quizState.submitted ? (
                                                        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm ${quizState.passed ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                                                          {quizState.passed ? <Trophy className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                                                          <span>{quizState.score}% ({quizState.correct}/{quizState.total}) {quizState.passed ? '- Passed!' : '- Try again'}</span>
                                                        </div>
                                                      ) : <div />}
                                                      {!quizState.submitted && quizState.questions?.length > 0 && (
                                                        <button onClick={(e) => { e.stopPropagation(); handleSubmitQuiz(topic); }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-indigo-600 text-sm font-bold transition-all shadow-sm ml-auto">Submit <ArrowRight className="w-4 h-4" /></button>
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

                            {/* MODULE PROJECT */}
                            {module.moduleProject && (
                              <div className="mt-6 p-4 bg-gradient-to-r from-indigo-50 to-violet-50 rounded-xl border border-indigo-100">
                                <div className="flex items-start gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center shrink-0"><Trophy className="w-4 h-4 text-indigo-600" /></div>
                                  <div>
                                    <p className="text-[10px] uppercase tracking-widest font-bold text-indigo-500 mb-1">Module Project</p>
                                    <h5 className="text-sm font-bold text-slate-900">{module.moduleProject.title}</h5>
                                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{module.moduleProject.description}</p>
                                    {module.moduleProject.requirements?.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5 mt-2">
                                        {module.moduleProject.requirements.slice(0, 4).map((req, ri) => (
                                          <span key={ri} className="text-[10px] font-medium bg-white text-indigo-600 px-2 py-0.5 rounded-md border border-indigo-100">{req}</span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* LEGACY FLAT TOPIC VIEW */
              <div className="relative before:absolute before:inset-0 before:ml-[1.125rem] before:-translate-x-px before:h-full before:w-0.5 before:bg-slate-200 space-y-6 pl-2">
                {topics.map((topic) => {
                  const topicId = getTopicId(topic);
                  const isActive = activeTopicId === topicId;
                  const topicGate = getTopicGate(topicId);
                  const isUnlocked = topicGate.isUnlocked;
                  const isCompleted = topicGate.completed;
                  const isQuizPassed = topicGate.quizPassed;
                  return (
                    <div key={topicId || topic.title} className="relative pl-10" onClick={() => isUnlocked && handleTopicClick(topicId)}>
                      <div className={`absolute left-0 top-5 -translate-x-[50%] w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white ${!isUnlocked ? 'border-slate-300 bg-slate-100' : isCompleted ? 'border-emerald-500' : isActive ? 'border-blue-500' : 'border-slate-300'}`}>
                        {!isUnlocked ? <Lock className="w-3 h-3 text-slate-400" /> : isCompleted ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <Circle className="w-2 h-2 fill-current text-slate-300" />}
                      </div>
                      <div className={`p-5 border rounded-xl transition-all cursor-pointer ${!isUnlocked ? 'bg-slate-50 border-slate-200 opacity-80' : isActive ? 'bg-white border-blue-300 shadow-sm ring-1 ring-blue-100' : isCompleted ? 'bg-emerald-50/30 border-emerald-200' : 'bg-white border-slate-200 hover:border-slate-300'}`}>
                        <h5 className="font-semibold text-slate-800">{topic.title}</h5>
                        <p className="text-sm text-slate-500 mt-1">{topic.description}</p>
                        {!isUnlocked && <p className="text-xs text-slate-500 mt-2 font-medium">{topicGate.lockReason}</p>}
                        {isQuizPassed && <p className="text-xs text-blue-600 mt-2 font-semibold">Quiz passed</p>}
                        <div className={`grid transition-all duration-300 ${isActive ? 'grid-rows-[1fr] opacity-100 mt-4' : 'grid-rows-[0fr] opacity-0'}`}>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-3">
                              <button disabled={!isUnlocked || !topicGate.quizUnlocked} onClick={(e) => { e.stopPropagation(); handleAttemptQuiz(topic); }} className="text-sm font-semibold flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"><PlayCircle className="w-4 h-4 text-blue-500" /> Quiz</button>
                              <button disabled={progressLoading || (!isUnlocked && !isCompleted)} onClick={(e) => { e.stopPropagation(); handleTopicToggle(topicId, isCompleted); }} className="ml-auto text-sm font-semibold px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50">{isCompleted ? 'Completed' : !isUnlocked ? 'Locked' : 'Mark Complete'}</button>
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
              <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm border border-slate-200"><Navigation className="w-6 h-6 text-slate-400" /></div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">No Content Listed</h3>
              <p className="text-slate-500">There are currently no topics available to display for this level.</p>
            </div>
          )}
        </div>
      </main>
      </div>

      {/* ═══════════════ SIDEBAR DRAWER ═══════════════ */}
      <div
        ref={sidebarRef}
        style={{ width: isSidebarOpen ? sidebarWidth : 0 }}
        className={`
          fixed top-0 right-0 h-full bg-white shadow-2xl transform z-[100] border-l border-slate-200 overflow-hidden text-slate-800
          ${isResizing ? '' : 'transition-all duration-300 ease-in-out'}
          ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        {/* Resize Handle */}
        <div
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          className={`
            group absolute left-0 top-0 h-full w-3 cursor-ew-resize z-10 flex items-center justify-center
            hover:bg-gradient-to-r hover:from-blue-500/20 hover:to-transparent
            ${isResizing ? 'bg-gradient-to-r from-blue-500/30 to-transparent' : ''}
          `}
          title="Drag to resize • Double-click to reset"
        >
          <div className={`flex flex-col gap-1 items-center transition-all duration-200 ${isResizing ? 'opacity-100 scale-110' : 'opacity-60 group-hover:opacity-100'}`}>
            <div className="w-1 h-1 rounded-full bg-slate-400 group-hover:bg-blue-500" />
            <div className="w-1 h-1 rounded-full bg-slate-400 group-hover:bg-blue-500" />
            <div className="w-1 h-1 rounded-full bg-slate-400 group-hover:bg-blue-500" />
          </div>
        </div>

        {/* Width indicator during resize */}
        {isResizing && (
          <div className="absolute top-4 left-6 bg-slate-900/80 text-white text-xs font-mono px-2 py-1 rounded z-20">
            {sidebarWidth}px
          </div>
        )}

        {/* Scrollable Content */}
        <div className="h-full overflow-y-auto relative roadmap-scroll-area">
          {/* Floating Sticky Close Button */}
          <div className="sticky top-0 right-0 z-[110] flex justify-end p-4 pointer-events-none">
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="w-9 h-9 flex items-center justify-center bg-white/90 hover:bg-slate-100 border border-slate-200 shadow-sm rounded-full text-slate-500 hover:text-slate-800 transition-all pointer-events-auto backdrop-blur-md"
              title="Close (ESC)"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>

          {selectedUnitState && selectedUnitState.unit ? (
            <div className="flex flex-col h-full -mt-10">
              {/* Sidebar Header */}
              <div className="px-5 md:px-6 pt-4 pb-4 border-b border-slate-100 bg-white/80 backdrop-blur-md sticky top-0 z-[100]">
                <div className="flex flex-col gap-2 relative">
                  <div className="inline-flex items-center gap-1.5 text-[10px] w-max font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100/50">
                    <BookOpen className="w-3.5 h-3.5" />
                    {selectedUnitState.parentTopic || 'Learning Unit'}
                  </div>
                  <h2 className="text-xl md:text-2xl font-bold text-slate-800 leading-snug pr-8 tracking-tight">
                    {selectedUnitState.title}
                  </h2>
                </div>
              </div>

              {/* Sidebar Body */}
              <div className="p-5 md:p-6 pt-5 pb-28">
                {(() => {
                  const unitResourceState = topicUnitResources[selectedUnitState.topicId] || {};
                  const isUnitResourcesLoading = Boolean(unitResourceState.loading);
                  const selectedUnitResource = (unitResourceState.units || []).find((unitItem, unitIndex) => {
                    const candidateUnitId = getUnitId(selectedUnitState.topicId, unitItem, unitIndex);
                    return candidateUnitId === selectedUnitState.unitId;
                  }) || null;

                  return (
                    <div className="space-y-8 roadmap-units-animate">
                      {/* Description */}
                      {selectedUnitState.unit.description && (
                        <div className="prose prose-slate prose-sm md:prose-base max-w-none">
                          <p className="text-slate-600 leading-relaxed text-[15px]">
                            {selectedUnitState.unit.description}
                          </p>
                        </div>
                      )}

                      {/* Content Loading State */}
                      {isUnitResourcesLoading ? (
                        <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-4 bg-slate-50 rounded-2xl border border-slate-100/50">
                          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                          <p className="text-sm font-medium text-slate-500">Curating resources...</p>
                        </div>
                      ) : unitResourceState.error ? (
                        <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100 flex items-start gap-3">
                          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold">Failed to load content.</p>
                            <p className="opacity-90">{unitResourceState.error}</p>
                          </div>
                        </div>
                      ) : selectedUnitResource ? (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                          {/* Key Points */}
                          {selectedUnitState.unit.keyPoints?.length > 0 && (
                            <div>
                              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
                                <span className="w-6 h-6 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm border border-indigo-100">
                                  <Layers className="w-3.5 h-3.5" />
                                </span>
                                Key Points
                              </h3>
                              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-1">
                                <ul className="divide-y divide-slate-100/60">
                                  {selectedUnitState.unit.keyPoints.map((point, idx) => (
                                    <li key={idx} className="p-3.5 text-[14px] text-slate-700 flex items-start gap-3 hover:bg-slate-50 transition-colors rounded-lg">
                                      <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                                      <span className="leading-relaxed">{point}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}

                          {/* Resources Grids */}
                          <div className="space-y-6">
                            {(selectedUnitResource.resources?.videos?.length > 0) && (
                              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-colors">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50 rounded-full blur-2xl -mr-8 -mt-8 pointer-events-none transition-transform group-hover:scale-150"></div>
                                <div className="relative">
                                  <h3 className="flex items-center gap-2.5 font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100/80">
                                    <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                                      <PlayCircle className="w-4 h-4 text-blue-600" />
                                    </div>
                                    Watch & Learn
                                  </h3>
                                  <div className="space-y-2.5">
                                    {selectedUnitResource.resources.videos.map((vid, vIdx) => (
                                      <a
                                        key={vIdx} href={vid.url} target="_blank" rel="noreferrer"
                                        className="flex items-center gap-3 p-3 rounded-xl hover:bg-blue-50/60 border border-transparent hover:border-blue-100 transition-all text-sm group/link"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 group-hover/link:bg-white shadow-sm border border-slate-200 group-hover/link:border-blue-200 transition-colors">
                                          <PlayCircle className="w-4 h-4 text-slate-400 group-hover/link:text-blue-500" />
                                        </div>
                                        <div className="flex-1 truncate">
                                          <p className="font-semibold text-slate-800 group-hover/link:text-blue-700 truncate">{vid.title}</p>
                                          {vid.platform && <p className="text-[11px] text-slate-400 font-medium uppercase mt-0.5">{vid.platform}</p>}
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-slate-300 group-hover/link:text-blue-500 opacity-0 group-hover/link:opacity-100 transition-opacity" />
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {(selectedUnitResource.resources?.documentation?.length > 0) && (
                              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-indigo-300 transition-colors">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-50 rounded-full blur-2xl -mr-8 -mt-8 pointer-events-none transition-transform group-hover:scale-150"></div>
                                <div className="relative">
                                  <h3 className="flex items-center gap-2.5 font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100/80">
                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center border border-indigo-100">
                                      <BookOpen className="w-4 h-4 text-indigo-600" />
                                    </div>
                                    Reading Material
                                  </h3>
                                  <div className="space-y-2.5">
                                    {selectedUnitResource.resources.documentation.map((doc, dIdx) => (
                                      <a
                                        key={dIdx} href={doc.url} target="_blank" rel="noreferrer"
                                        className="flex items-center gap-3 p-3 rounded-xl hover:bg-indigo-50/60 border border-transparent hover:border-indigo-100 transition-all text-sm group/link"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 group-hover/link:bg-white shadow-sm border border-slate-200 group-hover/link:border-indigo-200 transition-colors">
                                          <BookOpen className="w-4 h-4 text-slate-400 group-hover/link:text-indigo-500" />
                                        </div>
                                        <div className="flex-1 truncate">
                                          <p className="font-semibold text-slate-800 group-hover/link:text-indigo-700 truncate">{doc.title}</p>
                                          {doc.platform && <p className="text-[11px] text-slate-400 font-medium uppercase mt-0.5">{doc.platform}</p>}
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-slate-300 group-hover/link:text-indigo-500 opacity-0 group-hover/link:opacity-100 transition-opacity" />
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {(selectedUnitResource.resources?.tutorials?.length > 0) && (
                              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition-colors">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-full blur-2xl -mr-8 -mt-8 pointer-events-none transition-transform group-hover:scale-150"></div>
                                <div className="relative">
                                  <h3 className="flex items-center gap-2.5 font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100/80">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center border border-emerald-100">
                                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                                    </div>
                                    Practice & Code
                                  </h3>
                                  <div className="space-y-2.5">
                                    {selectedUnitResource.resources.tutorials.map((tut, tIdx) => (
                                      <a
                                        key={tIdx} href={tut.url} target="_blank" rel="noreferrer"
                                        className="flex items-center gap-3 p-3 rounded-xl hover:bg-emerald-50/60 border border-transparent hover:border-emerald-100 transition-all text-sm group/link"
                                      >
                                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 group-hover/link:bg-white shadow-sm border border-slate-200 group-hover/link:border-emerald-200 transition-colors">
                                          <Terminal className="w-4 h-4 text-slate-400 group-hover/link:text-emerald-500" /> {/* Ensure import if needed, or use Layers */}
                                        </div>
                                        <div className="flex-1 truncate">
                                          <p className="font-semibold text-slate-800 group-hover/link:text-emerald-700 truncate">{tut.title}</p>
                                          {tut.platform && <p className="text-[11px] text-slate-400 font-medium uppercase mt-0.5">{tut.platform}</p>}
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-slate-300 group-hover/link:text-emerald-500 opacity-0 group-hover/link:opacity-100 transition-opacity" />
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8 text-center -mt-10">
              <BookOpen className="w-16 h-16 text-slate-200 mb-4" />
              <p className="text-lg font-medium text-slate-500 mb-2">No unit selected</p>
              <p className="text-sm">Select a unit from the curriculum to view its content.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LevelLearning;
