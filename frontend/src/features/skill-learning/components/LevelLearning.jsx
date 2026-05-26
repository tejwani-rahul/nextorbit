import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import { fetchSkillById, selectCurrentSkill, selectSkillsLoading } from '../store/skillsSlice';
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
} from '../store/levelEnrollmentSlice';
import {
  syncLearningProgress,
} from '../store/learningSlice';
import { CheckCircle, Circle, Lock, Trophy, ArrowLeft, PlayCircle, XCircle, BookOpen, AlertTriangle, Navigation, ArrowRight, Clock, Layers, ChevronDown, Loader2, ChevronRight, ExternalLink, Terminal } from 'lucide-react';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import DownloadCertificate from '../../certificates/components/DownloadCertificate';
import apiClient from '../../../api/axios';

const normalizeTopicId = (topicId) => String(topicId || '');
const getTopicId = (topic) => normalizeTopicId(topic?.id || topic?._id);
const getEnrollmentSkillId = (enrollment) => {
  if (!enrollment) return '';
  if (typeof enrollment.skillId === 'string') return enrollment.skillId;
  if (enrollment.skillId?._id) return String(enrollment.skillId._id);
  if (enrollment.skill?._id) return String(enrollment.skill._id);
  return '';
};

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

  const hasSkillForCurrentRoute = Boolean(skill && (skill._id === id || skill.id === id));
  const hasEnrollmentForCurrentRoute = Boolean(enrollment && getEnrollmentSkillId(enrollment) === id);
  const hasRenderableRouteData = hasSkillForCurrentRoute && hasEnrollmentForCurrentRoute;

  const [activeTopicId, setActiveTopicId] = useState(null); // Track the opened topic
  const [topicQuizState, setTopicQuizState] = useState({}); // { [topicId]: { loading, error, questions, answers, submitted, score, passed, moduleId, expanded } }
  const [topicUnitResources, setTopicUnitResources] = useState({}); // { [topicId]: { loading, error, source, units } }
  const [selectedUnitState, setSelectedUnitState] = useState(null); // { topicId, unitId, unitIndex, title, unit }
  const [expandedObjectivesByModule, setExpandedObjectivesByModule] = useState({});
  const [gateHydrating, setGateHydrating] = useState(() => !hasRenderableRouteData);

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
      let isMounted = true;
      const hydrate = async () => {
        if (!hasRenderableRouteData) {
          setGateHydrating(true);
        }
        try {
          await Promise.all([
            dispatch(fetchSkillById(id)),
            dispatch(fetchSkillEnrollment({ skillId: id, forceRefresh: true })),
          ]);
        } finally {
          if (isMounted) {
            setGateHydrating(false);
          }
        }
      };
      hydrate();
      return () => {
        isMounted = false;
      };
    }
    return undefined;
  }, [id, dispatch, hasRenderableRouteData]);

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

  const isUnitCompleted = (topicId, unitId) => {
    const topicProgress = topicProgressMap[normalizeTopicId(topicId)];
    const completedUnitIds = Array.isArray(topicProgress?.completedUnitIds)
      ? topicProgress.completedUnitIds.map((id) => normalizeTopicId(id))
      : [];
    return completedUnitIds.includes(normalizeTopicId(unitId));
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
        dispatch(fetchSkillEnrollment({ skillId: id, forceRefresh: true }));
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

      dispatch(fetchSkillEnrollment({ skillId: id, forceRefresh: true }));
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

  const handleUnitToggle = async (topic, unit, unitIndex, event, explicitUnitId) => {
    event?.stopPropagation?.();

    const topicId = getTopicId(topic);
    if (!topicId) return;

    const gate = getTopicGate(topicId);
    if (!gate.isUnlocked) {
      alert('This topic is locked. Complete and pass the previous topic quiz first.');
      return;
    }

    const unitId = normalizeTopicId(explicitUnitId || getUnitId(topicId, unit, unitIndex));
    const currentStatus = isUnitCompleted(topicId, unitId);

    if (currentStatus) {
      const shouldReset = window.confirm(
        'Marking this unit as incomplete will reset this topic quiz progress and lock following topics. Continue?'
      );
      if (!shouldReset) return;
    }

    dispatch(
      updateTopicProgress({
        skillId: id,
        level,
        topicId,
        unitId,
        completed: !currentStatus,
        totalUnits: sortByOrder(topic.subtopics || []).length,
      })
    ).unwrap()
      .then(() => {
        if (clerkUser?.id) {
          dispatch(syncLearningProgress(clerkUser.id));
        }
      })
      .catch((err) => {
        console.error('Failed to update unit progress:', err);
        dispatch(fetchSkillEnrollment({ skillId: id, forceRefresh: true }));
        alert(`Failed to update unit progress: ${err.message || err}`);
      });
  };

  const handleSidebarCompleteCurrentUnit = () => {
    if (!selectedTopic || !selectedUnitState) return;
    handleUnitToggle(
      selectedTopic,
      selectedUnitState.unit,
      selectedUnitState.unitIndex,
      undefined,
      selectedUnitState.unitId
    );
  };

  const handleSidebarNextUnit = () => {
    if (!selectedTopic || !selectedUnitState) return;
    const nextIndex = selectedUnitState.unitIndex + 1;
    const nextUnit = selectedTopicUnits[nextIndex];
    if (!nextUnit) return;
    handleUnitClick(selectedTopic, nextUnit, nextIndex);
  };

  const handleUnitClick = async (topic, unit, unitIndex, event) => {
    event?.stopPropagation?.();

    const topicId = getTopicId(topic);
    if (!topicId) return;

    const unitId = getUnitId(topicId, unit, unitIndex);
    const cachedTopicUnits = topicUnitResources[topicId];

    // If we already have the fetched unit resources in cache, use those.
    if (cachedTopicUnits?.units?.length) {
      const cachedUnit = cachedTopicUnits.units[unitIndex] || unit;
      setSelectedUnitState({
        topicId,
        unitId,
        unitIndex,
        title: cachedUnit?.title || unit?.title || `Unit ${unitIndex + 1}`,
        unit: cachedUnit,
        parentTopic: topic.title,
      });
      setIsSidebarOpen(true);
      return;
    }

    // Set initial state as fallback/loading state
    setSelectedUnitState({
      topicId,
      unitId,
      unitIndex,
      title: unit?.title || `Unit ${unitIndex + 1}`,
      unit: unit,
      parentTopic: topic.title,
    });
    setIsSidebarOpen(true);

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
      const fetchedUnits = response.data?.data?.units || [];

      setTopicUnitResources((prev) => ({
        ...prev,
        [topicId]: {
          loading: false,
          error: '',
          source: response.data?.data?.source || 'cache',
          units: fetchedUnits,
        },
      }));

      // Update the side panel if it's still showing the same unit we just fetched
      setSelectedUnitState((prev) => {
        if (prev?.topicId === topicId && prev?.unitIndex === unitIndex) {
          const updatedUnit = fetchedUnits[unitIndex] || prev.unit;
          return {
            ...prev,
            title: updatedUnit?.title || prev.title,
            unit: updatedUnit,
          };
        }
        return prev;
      });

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
    const levelFromLevels = skill?.levels?.find((l) => l.level === level || l.name === level);
    if (!levelFromLevels) {
      return [];
    }

    if (levelFromLevels.topics?.length) {
      return sortByOrder(levelFromLevels.topics);
    }

    if (levelFromLevels.modules?.length) {
      return sortByOrder(levelFromLevels.modules).flatMap((module) => sortByOrder(module.topics || []));
    }

    return [];
  };

  // Get module grouping info for the curriculum map heading
  const getModuleGroups = () => {
    const levelData = skill?.levels?.find((l) => l.level === level || l.name === level);
    if (!levelData?.modules?.length) return [];
    return sortByOrder(levelData.modules);
  };

  const moduleGroups = getModuleGroups();

  const orderedTopics = useMemo(() => {
    const levelData = skill?.levels?.find((l) => l.level === level || l.name === level);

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

  const selectedTopic = useMemo(() => {
    const selectedTopicId = normalizeTopicId(selectedUnitState?.topicId);
    if (!selectedTopicId) return null;
    return orderedTopics.find((topic) => getTopicId(topic) === selectedTopicId) || null;
  }, [orderedTopics, selectedUnitState]);

  const selectedTopicUnits = useMemo(() => {
    const selectedTopicId = normalizeTopicId(selectedUnitState?.topicId);
    if (!selectedTopicId || !selectedTopic) return [];

    const cachedUnits = topicUnitResources[selectedTopicId]?.units;
    if (Array.isArray(cachedUnits) && cachedUnits.length > 0) {
      return cachedUnits;
    }

    return sortByOrder(selectedTopic.subtopics || []);
  }, [selectedTopic, selectedUnitState, topicUnitResources]);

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

  const shouldShowInitialSkeleton = (!hasRenderableRouteData && gateHydrating)
    || (!hasSkillForCurrentRoute && skillLoading)
    || (!hasEnrollmentForCurrentRoute && loading);

  if (shouldShowInitialSkeleton || (skill && skill._id !== id && skill.id !== id)) {
    return <LevelLearningSkeleton />;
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

  // Determine theme colors based on level (matching CourseOverview Gamification)
  const getTheme = () => {
    if (level === 'beginner') {
      return {
        bg: 'bg-emerald-700',
        text: 'text-emerald-800',
        lightBg: 'bg-emerald-50',
        border: 'border-emerald-200',
        badgeBg: 'bg-emerald-100',
        badgeText: 'text-emerald-900',
        dot: 'bg-emerald-700',
        ring: 'ring-emerald-200',
        progressBg: 'bg-emerald-700',
        cardBorder: 'border-emerald-200',
        iconBg: 'bg-emerald-100',
        iconText: 'text-emerald-900',
        gradientStart: 'from-emerald-700/20',
        gradientEnd: 'to-emerald-200/20',
        moduleBorderHover: 'group-hover/module:border-emerald-500'
      };
    } else if (level === 'intermediate') {
      return {
        bg: 'bg-blue-800',
        text: 'text-blue-900',
        lightBg: 'bg-blue-50',
        border: 'border-blue-200',
        badgeBg: 'bg-blue-100',
        badgeText: 'text-blue-900',
        dot: 'bg-blue-800',
        ring: 'ring-blue-200',
        progressBg: 'bg-blue-800',
        cardBorder: 'border-blue-200',
        iconBg: 'bg-blue-100',
        iconText: 'text-blue-900',
        gradientStart: 'from-blue-700/20',
        gradientEnd: 'to-blue-200/20',
        moduleBorderHover: 'group-hover/module:border-blue-500'
      };
    } else {
      return {
        bg: 'bg-rose-900',
        text: 'text-rose-900',
        lightBg: 'bg-rose-50',
        border: 'border-rose-200',
        badgeBg: 'bg-rose-100',
        badgeText: 'text-rose-900',
        dot: 'bg-rose-900',
        ring: 'ring-rose-200',
        progressBg: 'bg-rose-900',
        cardBorder: 'border-rose-200',
        iconBg: 'bg-rose-100',
        iconText: 'text-rose-900',
        gradientStart: 'from-rose-800/20',
        gradientEnd: 'to-rose-200/20',
        moduleBorderHover: 'group-hover/module:border-rose-500'
      };
    }
  };

  const theme = getTheme();
  const isSidebarLoading = Boolean(
    selectedUnitState?.topicId && topicUnitResources[selectedUnitState.topicId]?.loading
  );

  return (
    <div className="min-h-screen bg-[#FDFDFD] text-slate-800 font-sans selection:bg-slate-200 antialiased flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle={`${level} Level`} />

      <div className="flex-1 w-full h-[100dvh] lg:h-screen overflow-y-auto custom-scrollbar relative flex flex-col items-center">
        
        {/* Top Header Section */}
        <div className="w-full bg-white border-b border-slate-100 flex shrink-0 justify-center relative overflow-hidden">
          <div className="w-full max-w-5xl px-6 lg:px-12 pb-10 lg:pb-14 pt-32 lg:pt-8">
            
            {(successMessage || error) && (
              <div className="space-y-4 mb-8">
                {successMessage && (
                  <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 flex items-start gap-4 shadow-sm">
                    <CheckCircle className="w-5 h-5 text-emerald-600 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{successMessage}</p>
                    </div>
                    <button onClick={() => dispatch(clearSuccessMessage())} className="text-emerald-400 hover:text-emerald-600 ml-2 transition z-10"><XCircle className="w-4 h-4" /></button>
                  </div>
                )}
                {error && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-800 flex items-start gap-4 shadow-sm">
                    <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{error}</p>
                    </div>
                    <button onClick={() => dispatch(clearError())} className="text-red-400 hover:text-red-600 ml-2 transition z-10"><XCircle className="w-4 h-4" /></button>
                  </div>
                )}
              </div>
            )}


            <div className={`mt-8 bg-white border ${theme.cardBorder} rounded-3xl p-6 lg:p-10 shadow-lg shadow-slate-200/50 relative overflow-hidden flex flex-col lg:flex-row lg:items-end justify-between gap-10`}>
               {/* Decorative background blurs inside header */}
               <div className={`absolute -top-32 -right-32 w-96 h-96 bg-gradient-to-br ${theme.gradientStart} ${theme.gradientEnd} rounded-full blur-3xl opacity-50 pointer-events-none`}></div>
               <div className={`absolute -bottom-32 -left-32 w-96 h-96 bg-gradient-to-br ${theme.gradientStart} ${theme.gradientEnd} rounded-full blur-3xl opacity-30 pointer-events-none`}></div>

               <div className="flex-1 space-y-5 relative z-10">
                  <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${theme.badgeBg} border ${theme.border} text-xs font-bold ${theme.badgeText} uppercase tracking-widest shadow-sm`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${theme.dot}`}></span>
                    {level}
                  </div>
                  <div>
                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1] mb-2 capitalize drop-shadow-sm">
                      {skill.name}
                    </h1>
                    <p className={`text-xl md:text-2xl font-semibold tracking-tight uppercase ${theme.text} opacity-90`}>
                        {level} Level
                    </p>
                  </div>
               </div>

               <div className={`w-full lg:w-[380px] bg-white/60 backdrop-blur-xl rounded-3xl p-6 md:p-8 border ${theme.cardBorder} shadow-sm shrink-0 relative z-10`}>
                  <div className="flex items-end justify-between mb-4">
                    <span className="text-xs font-extrabold text-slate-600 uppercase tracking-widest">Progress</span>
                    <span className="text-3xl font-medium tabular-nums tracking-tighter text-slate-900">{progressPercentage}%</span>
                  </div>
                  <div className="w-full bg-slate-200/60 rounded-full h-2.5 overflow-hidden flex mb-6 shadow-inner ring-1 ring-slate-900/5">
                     <div
                       className={`h-full rounded-full transition-all duration-1000 ease-out flex ${theme.bg} shadow-md`}
                       style={{ width: `${progressPercentage}%` }}
                     />
                  </div>
                  <div className="flex gap-3">
                     {!isLevelCompleted() && (
                         <button
                           onClick={handleUnenroll}
                           disabled={loading}
                           className="flex-1 py-3 px-4 bg-white border border-slate-200 text-slate-600 font-semibold text-sm rounded-xl hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 transition-colors shadow-sm"
                         >
                           Unenroll
                         </button>
                     )}
                     {canCompleteLevel && (
                         <button
                           onClick={handleCompleteLevel}
                           disabled={loading}
                           className={`flex-[2] py-3 px-4 ${theme.bg} text-white font-semibold text-sm rounded-xl hover:opacity-90 shadow-md shadow-[0_4px_14px_rgba(0,0,0,0.1)] transition-all flex justify-center items-center gap-2 hover:-translate-y-0.5`}
                         >
                           <Trophy className="w-4 h-4" />
                           Complete Level
                         </button>
                      )}
                  </div>
               </div>
            </div>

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
        </div>

        {/* Bottom Curriculum Section */}
        <div className="w-full bg-[#FDFDFD] flex-1 flex justify-center">
            <div className="w-full max-w-5xl px-6 lg:px-12 py-16 lg:py-24 pb-32">
                
                <div className="flex items-center justify-between gap-4 mb-10 border-b border-slate-100 pb-6">
                    <div className="flex items-center gap-4 text-sm font-medium text-slate-600 uppercase tracking-widest">
                    <Layers className="w-4 h-4 text-slate-600" />
                    Curriculum Map
                    </div>
                    {moduleGroups.length > 0 && (
                        <div className="flex flex-wrap gap-2 justify-end">
                        <span className={`text-[10px] font-semibold ${theme.lightBg} ${theme.text} px-2 py-1 rounded-lg border ${theme.border}`}>{moduleGroups.length} Modules</span>
                        <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-1 rounded-lg">{moduleGroups.reduce((sum, m) => sum + (m.topics?.length || 0), 0)} Topics</span>
                        </div>
                    )}
                </div>

                <div className="space-y-16">
                    {moduleGroups?.length > 0 ? moduleGroups.map((module, mIdx) => {
                    const moduleKey = module.id || `module-${mIdx}`;
                    const moduleTopics = sortByOrder(module.topics || []);
                    const hasObjectives = Array.isArray(module.learningObjectives) && module.learningObjectives.length > 0;
                    const objectivesExpanded = Boolean(expandedObjectivesByModule[moduleKey]);

                    return (
                        <div key={moduleKey} className="group/module relative">
                        
                        {/* Module Header */}
                        <div className={`mb-8 pl-4 border-l-2 border-slate-200/60 transition-colors ${theme.moduleBorderHover}`}>
                            <div className="flex items-baseline gap-4 mb-3">
                            <span className="text-sm font-bold tracking-widest text-slate-600 uppercase">Module {mIdx + 1}</span>
                            <h2 className="text-2xl lg:text-3xl font-medium tracking-tight text-slate-800">{module.title}</h2>
                            </div>

                            {/* Expandable Module Objectives */}
                            {hasObjectives && (
                            <div className="mt-4">
                                <button
                                onClick={() => handleObjectivesToggle(moduleKey)}
                                className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
                                >
                                    <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${objectivesExpanded ? 'rotate-180' : ''}`} />
                                    {objectivesExpanded ? 'Hide Objectives' : 'View Learning Objectives'}
                                </button>
                                {objectivesExpanded && (
                                <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 pl-4 animate-in fade-in slide-in-from-top-4 duration-300">
                                    {module.learningObjectives.slice(0, 5).map((obj, oi) => (
                                    <li key={oi} className="flex items-start gap-2.5 text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                        <span className={`w-1.5 h-1.5 rounded-full ${theme.dot} mt-1.5 shrink-0`} />
                                        <span className="leading-snug">{obj}</span>
                                    </li>
                                    ))}
                                </ul>
                                )}
                            </div>
                            )}
                        </div>

                        {/* Topics List for this Module */}
                        <div className="flex flex-col gap-5">
                            {moduleTopics.length === 0 ? (
                            <div className="p-8 text-center bg-slate-50 border border-slate-100 rounded-[2rem] text-slate-600">
                                No topics available for this module yet.
                            </div>
                            ) : (
                            moduleTopics.map((topic, tIdx) => {
                                const topicId = getTopicId(topic);
                                const isActive = activeTopicId === topicId;
                                const topicGate = getTopicGate(topicId);
                                const isUnlocked = topicGate.isUnlocked;
                                const isCompleted = topicGate.completed;
                                const isQuizPassed = topicGate.quizPassed;
                                const topicIndex = topicIndexById[topicId] ?? tIdx;
                                const units = sortByOrder(topic.subtopics || []);
                                
                                return (
                                <div 
                                    key={topicId || `t-${mIdx}-${tIdx}`} 
                                    className={`relative rounded-[1.5rem] transition-all duration-300 border ${isUnlocked || isActive ? `bg-white border-slate-200/80 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)] hover:${theme.cardBorder}` : 'bg-slate-50/50 border-slate-100 opacity-70 grayscale-[0.3]'}`}
                                >
                                    {/* Topic Header Row */}
                                    <div 
                                    className="p-6 lg:p-8 flex items-center justify-between gap-6 cursor-pointer select-none group/topic"
                                    onClick={() => isUnlocked && handleTopicClick(topicId)}
                                    >
                                    {/* Left Info */}
                                    <div className="flex items-center gap-6 lg:gap-8 flex-1">
                                        {/* Status Circle */}
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                isUnlocked && handleTopicToggle(topicId, isCompleted);
                                            }}
                                            disabled={!isUnlocked || progressLoading}
                                            className={`shrink-0 relative group p-1 transition-transform ${isUnlocked ? 'hover:scale-105' : 'cursor-not-allowed opacity-50'}`}
                                        >
                                            <div className={`absolute inset-0 rounded-full transition-colors ${isCompleted ? `${theme.badgeBg} scale-100` : 'bg-slate-100 scale-0 group-hover:scale-100'}`} />
                                            {isCompleted ? (
                                            <CheckCircle className={`w-8 h-8 ${theme.text} relative z-10`} />
                                            ) : isUnlocked ? (
                                            <Circle className="w-8 h-8 text-slate-400 relative z-10" />
                                            ) : (
                                            <Lock className="w-7 h-7 text-slate-600 relative z-10 m-0.5" />
                                            )}
                                        </button>

                                        {/* Titles */}
                                        <div className="flex-1">
                                            <div className={`text-xs font-bold tracking-widest uppercase mb-1.5 flex flex-wrap items-center gap-3 ${theme.text} opacity-80`}>
                                            <span>Topic {topicIndex + 1}</span>
                                            {isQuizPassed && (
                                                <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${theme.badgeBg} ${theme.badgeText}`}>
                                                    <Trophy className="w-3 h-3" /> Passed
                                                </span>
                                            )}
                                            {!isUnlocked && (
                                                <span className="flex items-center gap-1 text-[10px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                                                    Locked
                                                </span>
                                            )}
                                            <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${theme.badgeBg} ${theme.badgeText}`}>
                                                {units.length} units
                                            </span>
                                            </div>
                                            <h3 className={`text-xl lg:text-2xl font-medium tracking-tight ${isUnlocked ? 'text-slate-900 group-hover/topic:text-black' : 'text-slate-600'}`}>
                                                {topic.title}
                                            </h3>
                                        </div>
                                    </div>

                                    {/* Right Details/Toggle */}
                                    <div className="flex items-center gap-6 shrink-0">
                                        {topic.estimatedTime && (
                                            <div className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-slate-600">
                                            <Clock className="w-4 h-4" />
                                            {topic.estimatedTime?.hours || 1}h
                                            </div>
                                        )}
                                        <div className={`p-2 rounded-full transition-colors ${isUnlocked ? 'bg-slate-50 text-slate-600 group-hover:bg-slate-100' : 'text-slate-400'}`}>
                                            <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${isActive ? 'rotate-180 text-slate-800' : ''}`} />
                                        </div>
                                    </div>                             </div>

                                    {/* Expandable Topic Details Container */}
                                    {isActive && isUnlocked && (
                                    <div className="px-6 pb-8 lg:px-8 pt-2 animate-in fade-in slide-in-from-top-4 duration-300 border-t border-slate-100">
                                        <div className="text-slate-600 leading-relaxed text-base max-w-3xl mb-8 mt-6">
                                            {topic.description}
                                        </div>

                                        <div className="grid lg:grid-cols-2 gap-8">
                                            
                                            {/* Left Details Column: Resources Map */}
                                            <div>
                                                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                    <PlayCircle className="w-4 h-4 text-slate-600" /> Learning Units
                                                </h4>
                                                
                                                <div className="space-y-3">
                                                {units.length > 0 ? (
                                                    units.map((unit, uIdx) => {
                                                        const unitId = getUnitId(topicId, unit, uIdx);
                                                        const selectedUnitInTopic = selectedUnitState?.topicId === topicId ? selectedUnitState : null;
                                                        const isSelectedUnit = selectedUnitInTopic?.unitId === unitId;
                                                        const unitCompleted = isUnitCompleted(topicId, unitId);

                                                        return (
                                                        <div
                                                            key={unitId}
                                                            className={`w-full flex items-center justify-between gap-3 p-4 rounded-xl transition-colors border ${isSelectedUnit ? `${theme.badgeBg} border-transparent ${theme.text} shadow-md` : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-slate-50'}`}
                                                        >
                                                            <button
                                                                onClick={(e) => handleUnitToggle(topic, unit, uIdx, e)}
                                                                disabled={progressLoading}
                                                                className={`shrink-0 transition ${unitCompleted ? theme.text : isSelectedUnit ? 'text-white/80' : `text-slate-400 hover:${theme.text}`}`}
                                                                title={unitCompleted ? 'Mark unit incomplete' : 'Mark unit complete'}
                                                            >
                                                                {unitCompleted ? <CheckCircle className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                                                            </button>
                                                            <button
                                                                onClick={(e) => handleUnitClick(topic, unit, uIdx, e)}
                                                                className="flex-1 flex items-center justify-between gap-3 text-left"
                                                            >
                                                                <div className="flex items-center gap-3 font-medium">
                                                                    {isSelectedUnit ? <BookOpen className="w-4 h-4 ${theme.text}" /> : <BookOpen className="w-4 h-4 text-slate-600" />}
                                                                    {unit.title || `Unit ${uIdx + 1}`}
                                                                </div>
                                                                <ArrowRight className={`w-4 h-4 opacity-50 ${isSelectedUnit ? '' : 'group-hover:opacity-100'}`} />
                                                            </button>
                                                        </div>
                                                        )
                                                    })
                                                ) : (
                                                    <div className="flex flex-col items-center justify-center p-6 bg-slate-50 rounded-xl border border-slate-100 border-dashed">
                                                        <Loader2 className={`w-5 h-5 mb-2 text-slate-600 ${topicUnitResources[topicId]?.loading ? `animate-spin ${theme.text}` : ''}`} />
                                                        <p className="text-sm font-medium text-slate-600 text-center">
                                                        {topicUnitResources[topicId]?.loading ? 'Generating AI instructional materials...' : 'No learning materials are ready for this topic yet.'}
                                                        </p>
                                                    </div>
                                                )}
                                                </div>
                                            </div>

                                            {/* Right Details Column: Assessment */}
                                            <div>
                                                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                    <Trophy className="w-4 h-4 text-slate-600" /> Assessment
                                                </h4>

                                                <div className="bg-slate-50 rounded-xl border border-slate-100 p-6 flex flex-col items-start gap-4">
                                                    
                                                    <div className="flex items-start gap-3 w-full">
                                                        <div className={`p-2 rounded-lg mt-0.5 ${isQuizPassed ? `${theme.badgeBg} ${theme.text}` : 'bg-white border border-slate-200 text-slate-600'}`}>
                                                            {isQuizPassed ? <Trophy className="w-5 h-5" /> : <Terminal className="w-5 h-5" />}
                                                        </div>
                                                        <div className="flex-1">
                                                            <h5 className="text-base font-medium text-slate-900">Topic Challenge</h5>
                                                            <p className="text-sm text-slate-600 mt-1 max-w-sm">Test your knowledge to mark this topic as complete.</p>
                                                        </div>
                                                    </div>

                                                    <button
                                                    onClick={() => handleAttemptQuiz(topic)}
                                                    disabled={!topicGate.quizUnlocked}
                                                    className={`w-full py-3.5 px-4 font-semibold text-sm rounded-xl transition mt-2 flex justify-center items-center gap-2 ${
                                                        isQuizPassed 
                                                        ? `${theme.lightBg} border ${theme.border} ${theme.text} hover:opacity-90` 
                                                        : topicGate.quizUnlocked 
                                                        ? `${theme.bg} text-white hover:opacity-90 shadow-sm` 
                                                        : 'bg-slate-100 text-slate-600 border border-slate-200 cursor-not-allowed flex'
                                                    }`}
                                                    >
                                                        {isQuizPassed ? 'Retake Quiz' : 
                                                        topicGate.quizUnlocked ? 'Attempt Quiz' : 'Complete topic first'}
                                                        {topicGate.quizUnlocked && !isQuizPassed && <ArrowRight className="w-4 h-4 ml-1" />}
                                                        {!topicGate.quizUnlocked && <Lock className="w-4 h-4 ml-1" />}
                                                    </button>
                                                </div>
                                            </div>

                                        </div>
                                    </div>
                                    )}
                                </div>
                                );
                            })
                            )}
                        </div>
                        </div>
                    );
                    }) : (
                    <div className="text-center p-12 bg-slate-50 rounded-2xl border border-slate-100 border-dashed">
                        <Layers className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                        <p className="text-slate-600 font-medium">No modules mapped for this level yet.</p>
                    </div>
                    )}
                </div>
            </div>
        </div>

      </div> {/* end main scrolling container */}

      {/* Sidebar Overlay and Panel for Learning Unit */}
      {isSidebarOpen && selectedUnitState?.unit && (
        <>
          <div 
            className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 lg:hidden transition-opacity" 
            onClick={() => setIsSidebarOpen(false)}
          />
          <div
             ref={sidebarRef}
             style={{ width: `${sidebarWidth}px` }}
             className="fixed inset-y-0 right-0 z-50 bg-white border-l border-slate-200/80 shadow-2xl flex flex-col transform transition-transform duration-300 md:translate-x-0 w-full md:w-auto overflow-hidden sm:max-w-none"
          >
            {/* Grab Handle for Resize */}
            <div
              className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 z-10 hidden md:block"
              onMouseDown={handleMouseDown}
              onDoubleClick={handleDoubleClick}
            />
            
            {/* Header */}
            <div className="flex items-center gap-4 px-6 py-5 border-b border-slate-100 bg-[#FDFDFD]">
               <button
                 onClick={() => setIsSidebarOpen(false)}
                 className="p-2 -ml-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                 title="Close Sidebar"
               >
                  <ArrowRight className="w-5 h-5 mx-auto" />
               </button>
               <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-bold text-slate-600 uppercase tracking-widest truncate max-w-[80%] mb-1 flex items-center gap-2">
                     <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span> {selectedUnitState.parentTopic || 'Learning Unit'}
                  </div>
                  <h3 className="font-semibold text-slate-900 text-base lg:text-lg truncate">
                     {selectedUnitState.title}
                  </h3>
               </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto bg-white p-6 sm:p-8 lg:p-10 custom-scrollbar overscroll-contain">
              {isSidebarLoading ? (
               <SidebarUnitSkeleton />
              ) : (
               <div className="max-w-3xl space-y-6 mx-auto pb-20 prose prose-slate prose-headings:font-medium prose-h2:text-2xl prose-h3:text-xl prose-a:text-indigo-600 hover:prose-a:text-indigo-500">
                {selectedUnitState.unit.description && (
                  <p className="text-slate-600 leading-relaxed text-[15px]">{selectedUnitState.unit.description}</p>
                )}
                  
                {/* Key Points */}
                {selectedUnitState.unit.keyPoints && selectedUnitState.unit.keyPoints.length > 0 && (
                  <div className="mt-8">
                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-4">Key Takeaways</h4>
                    <ul className="space-y-3 p-0 list-none">
                      {selectedUnitState.unit.keyPoints.map((point, index) => (
                        <li key={index} className="flex items-start gap-3 p-0 m-0">
                          <div className={`w-1.5 h-1.5 rounded-full ${theme.dot} mt-2 shrink-0`}></div>
                          <span className="text-[15px] text-slate-700 leading-relaxed">{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Practical Tasks */}
                {selectedUnitState.unit.tasks && selectedUnitState.unit.tasks.length > 0 && (
                  <div className="mt-8">
                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-4">Practical Tasks</h4>
                    <ul className="space-y-3 p-0 list-none">
                      {selectedUnitState.unit.tasks.map((task, index) => (
                        <li key={index} className={`flex items-start gap-4 p-4 rounded-xl ${theme.lightBg} border ${theme.border} p-0 m-0`}>
                          <Terminal className={`w-5 h-5 ${theme.text} mt-0.5 shrink-0`} />
                          <span className={`text-[14px] ${theme.badgeText} leading-relaxed font-medium`}>{task}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Documentation / Tutorials */}
                {selectedUnitState.unit.resources && (selectedUnitState.unit.resources.documentation?.length > 0 || selectedUnitState.unit.resources.tutorials?.length > 0 || selectedUnitState.unit.resources.videos?.length > 0) && (
                  <div className="mt-10 pt-8 border-t border-slate-100">
                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-6">Learning Resources</h4>
                        
                    <div className="space-y-6">
                      {/* Videos */}
                      {selectedUnitState.unit.resources.videos && selectedUnitState.unit.resources.videos.length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">Videos</h5>
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-0 list-none m-0">
                            {selectedUnitState.unit.resources.videos.map((vid, index) => (
                              <li key={index} className="p-0 m-0">
                                <a href={vid.url} target="_blank" rel="noopener noreferrer" className="group flex flex-col gap-2 p-3 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all text-slate-700 hover:text-slate-900 no-underline h-full">
                                  {vid.thumbnail && <img src={vid.thumbnail} alt={vid.title} className="w-full h-32 object-cover rounded-xl bg-slate-100 mb-1" />}
                                  <div className="flex items-start gap-2">
                                    <div className="p-1.5 rounded-lg bg-red-50 text-red-500 shrink-0 mt-0.5">
                                      <PlayCircle className="w-4 h-4" />
                                    </div>
                                    <span className="block font-medium leading-snug no-underline text-sm line-clamp-2">{vid.title || vid.url}</span>
                                  </div>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Read/Documentation */}
                      {[(selectedUnitState.unit.resources.documentation || []), (selectedUnitState.unit.resources.tutorials || [])].flat().length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">Reading & Tutorials</h5>
                          <ul className="space-y-3 p-0 list-none m-0">
                            {[(selectedUnitState.unit.resources.documentation || []), (selectedUnitState.unit.resources.tutorials || [])].flat().map((link, index) => (
                              <li key={index} className="p-0 m-0">
                                <a href={link.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:border-slate-300 hover:shadow-sm transition-all text-slate-700 hover:text-slate-900 no-underline">
                                  <div className="p-2.5 rounded-xl bg-white border border-slate-100 text-slate-600 group-hover:text-slate-600 transition-colors mt-0.5 shrink-0">
                                    <ExternalLink className="w-4 h-4" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <span className="block font-medium mb-1 leading-snug no-underline text-[15px] truncate">{link.title || link.url}</span>
                                    {link.description && <span className="block text-[13px] text-slate-600 leading-relaxed font-normal no-underline line-clamp-2">{link.description}</span>}
                                  </div>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}
               </div>
              )}
            </div>

            <div className="border-t border-slate-100 bg-[#FDFDFD] px-6 py-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={handleSidebarCompleteCurrentUnit}
                  disabled={progressLoading || isSidebarLoading}
                  className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold transition ${
                    isUnitCompleted(selectedUnitState.topicId, selectedUnitState.unitId)
                      ? `${theme.lightBg} ${theme.text} border ${theme.border} hover:opacity-90`
                      : `${theme.bg} text-white hover:opacity-90 shadow-sm`
                  }`}
                >
                  {isSidebarLoading
                    ? 'Loading...'
                    : (isUnitCompleted(selectedUnitState.topicId, selectedUnitState.unitId) ? 'Completed' : 'Mark as Complete')}
                </button>
                {!isSidebarLoading && isUnitCompleted(selectedUnitState.topicId, selectedUnitState.unitId) && selectedTopicUnits[selectedUnitState.unitIndex + 1] && (
                  <button
                    onClick={handleSidebarNextUnit}
                    className="flex-1 py-3 px-4 rounded-xl text-sm font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
                  >
                    Next Unit
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export const LevelLearningSkeleton = () => (
  <div className="min-h-[100dvh] lg:h-[100dvh] w-full bg-slate-50 flex flex-col lg:flex-row relative overflow-hidden font-sans selection:bg-slate-200 antialiased">
    <DashboardNavbar mobileTitle="Skill Learning" />
    
    <main className="flex-1 transition-all duration-300 h-full overflow-y-auto pt-20 lg:pt-0 pb-24 relative w-full">
      <div className="max-w-4xl mx-auto px-4 py-6 lg:py-12 pb-24 animate-pulse">
        
        {/* Banner Skeleton */}
        <div className="relative mb-10 overflow-hidden bg-white border border-slate-200 rounded-3xl p-6 lg:p-10 shadow-sm">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent z-0"></div>
          <div className="relative z-10 w-full flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1 space-y-4">
               <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200">
                  <span className="h-2 w-2 rounded-full bg-slate-300"></span>
                  <span className="h-3 w-16 bg-slate-300 rounded"></span>
               </div>
               <div className="h-8 lg:h-12 w-3/4 bg-slate-200 rounded-lg"></div>
               <div className="h-5 w-1/2 bg-slate-100 rounded-md"></div>
            </div>
            
            {/* Progress Circle Skeleton */}
            <div className="flex-shrink-0 relative w-24 h-24 lg:w-32 lg:h-32 bg-slate-100 rounded-full flex items-center justify-center border-8 border-slate-200">
               <div className="h-6 w-10 bg-slate-200 rounded-md"></div>
            </div>
          </div>
        </div>

        {/* Modules Skeleton */}
        <div className="space-y-12">
          {[1,2,3].map((mod) => (
            <div key={mod} className="relative z-10 w-full">
              {/* Module Header */}
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-200 border-dashed">
                <div className="h-8 w-1/2 bg-slate-200 rounded-lg"></div>
                <div className="h-6 w-24 bg-slate-100 rounded-md hidden sm:block"></div>
              </div>
              
              {/* Module Topics */}
              <div className="space-y-4">
                {[1,2].map((topic) => (
                  <div key={topic} className="relative bg-white border border-slate-200 rounded-[1.25rem] shadow-sm overflow-hidden min-h-[140px] flex p-6 transition-all">
                     <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent"></div>
                     <div className="w-10 flex flex-col items-center mr-4 relative z-10">
                        <div className="w-10 h-10 rounded-full border-2 border-slate-200 bg-slate-100 flex items-center justify-center mb-3"></div>
                        <div className="w-0.5 bg-slate-100 flex-1 rounded-full"></div>
                     </div>
                     <div className="flex-1 min-w-0 pt-1 pb-2 relative z-10">
                        <div className="flex justify-between items-start mb-2 group">
                           <div className="h-6 w-2/3 bg-slate-200 rounded-md"></div>
                           <div className="h-6 w-16 bg-slate-100 rounded-full"></div>
                        </div>
                        <div className="h-4 w-5/6 bg-slate-100 rounded mt-2"></div>
                        <div className="h-4 w-3/4 bg-slate-100 rounded mt-2 mb-6"></div>
                        
                        <div className="space-y-3 mt-4 pt-4 border-t border-slate-100">
                           {[1,2,3].map((unit) => (
                              <div key={unit} className="w-full flex items-center justify-between p-3 lg:p-4 rounded-xl bg-slate-50 border border-slate-100 min-h-[4rem]">
                                 <div className="flex items-center gap-3">
                                    <div className="w-6 h-6 rounded-full bg-slate-200 shrink-0"></div>
                                    <div className="h-4 w-40 sm:w-64 bg-slate-200 rounded"></div>
                                 </div>
                                 <div className="h-4 w-12 bg-slate-200 rounded hidden sm:block"></div>
                              </div>
                           ))}
                        </div>
                     </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

      </div>
    </main>
  </div>
);

const SidebarUnitSkeleton = () => (
  <div className="max-w-3xl space-y-6 mx-auto pb-20 animate-pulse">
    <div className="h-4 w-2/3 bg-slate-200 rounded"></div>
    <div className="space-y-2">
      <div className="h-3 w-full bg-slate-100 rounded"></div>
      <div className="h-3 w-5/6 bg-slate-100 rounded"></div>
      <div className="h-3 w-2/3 bg-slate-100 rounded"></div>
    </div>

    <div className="mt-6 space-y-3">
      <div className="h-4 w-40 bg-slate-200 rounded"></div>
      {[1, 2, 3].map((row) => (
        <div key={row} className="h-10 w-full bg-slate-100 rounded-xl"></div>
      ))}
    </div>

    <div className="mt-6 space-y-3">
      <div className="h-4 w-44 bg-slate-200 rounded"></div>
      <div className="h-20 w-full bg-slate-100 rounded-xl"></div>
    </div>

    <div className="mt-6 space-y-3">
      <div className="h-4 w-48 bg-slate-200 rounded"></div>
      {[1, 2].map((row) => (
        <div key={row} className="h-16 w-full bg-slate-100 rounded-2xl"></div>
      ))}
    </div>
  </div>
);

export default LevelLearning;