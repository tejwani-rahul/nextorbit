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
import { CheckCircle, Circle, Lock, Trophy, ArrowLeft, PlayCircle, XCircle, BookOpen, AlertTriangle, Navigation, ArrowRight } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import DownloadCertificate from '../certificates/DownloadCertificate';
import apiClient from '../../api/axios';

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

  const handleAttemptQuiz = async (topic) => {
    if (!topic?.id) return;

    const existing = topicQuizState[topic.id];
    if (existing && existing.questions && !existing.error) {
      setTopicQuizState((prev) => ({
        ...prev,
        [topic.id]: {
          ...existing,
          expanded: !existing.expanded,
        },
      }));
      return;
    }

    setTopicQuizState((prev) => ({
      ...prev,
      [topic.id]: {
        loading: true,
        error: '',
        questions: [],
        answers: {},
        submitted: false,
        score: 0,
        passed: false,
        expanded: true,
        moduleId: null,
      },
    }));

    try {
      const response = await apiClient.post(
        `/skills/${id}/topics/${topic.id}/quiz`,
        { level }
      );
      const payload = response.data?.data || {};

      setTopicQuizState((prev) => ({
        ...prev,
        [topic.id]: {
          ...prev[topic.id],
          loading: false,
          questions: payload.questions || [],
          moduleId: payload.moduleId || null,
        },
      }));
    } catch (err) {
      setTopicQuizState((prev) => ({
        ...prev,
        [topic.id]: {
          ...(prev[topic.id] || {}),
          loading: false,
          error: err.message || 'Failed to generate quiz for this topic',
        },
      }));
    }
  };

  const handleSubmitQuiz = async (topic) => {
    const state = topicQuizState[topic.id];
    if (!state || !state.questions || state.submitted) return;

    const total = state.questions.length;
    // Require an answer for every question before scoring
    const hasUnanswered = state.questions.some((_, idx) =>
      typeof state.answers?.[idx] !== 'number'
    );

    if (hasUnanswered) {
      setTopicQuizState((prev) => ({
        ...prev,
        [topic.id]: {
          ...prev[topic.id],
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
      [topic.id]: {
        ...prev[topic.id],
        submitted: true,
        score,
        passed,
        correct,
        total,
      },
    }));

    const moduleId = state.moduleId || topic.id;
    try {
      await apiClient.post(`/skills/${id}/modules/${moduleId}/quiz-score`, {
        level,
        topicId: topic.id,
        score,
        maxScore: 100,
      });
    } catch (err) {
      console.error('Failed to record quiz score:', err);
    }
  };

  const handleOpenTopicResources = async (topic) => {
    if (!topic?.id) return;

    setTopicEnrichment((prev) => ({
      ...prev,
      [topic.id]: {
        ...(prev[topic.id] || {}),
        loading: true,
        error: '',
      },
    }));

    try {
      const response = await apiClient.get(
        `/skills/${id}/topics/${topic.id}/enriched?expand=true&userLevel=${level}&includePractice=true`
      );
      setTopicEnrichment((prev) => ({
        ...prev,
        [topic.id]: {
          ...(prev[topic.id] || {}),
          loading: false,
          data: response.data?.data || null,
          error: '',
        },
      }));
    } catch (err) {
      setTopicEnrichment((prev) => ({
        ...prev,
        [topic.id]: {
          ...(prev[topic.id] || {}),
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
              <div className={`w-14 h-14 md:w-16 md:h-16 shrink-0 rounded-2xl flex items-center justify-center border shadow-sm ${
                isLevelCompleted() ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-blue-50 border-blue-100 text-blue-600'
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
                className={`h-full rounded-full transition-all duration-1000 ease-out relative ${
                  isLevelCompleted() ? 'bg-emerald-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'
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
          </div>
          
          <div className="relative before:absolute before:inset-0 before:ml-[1.95rem] md:before:ml-[2.85rem] before:-translate-x-px before:h-full before:w-1 before:bg-slate-100 before:rounded-full space-y-6 md:space-y-8 pl-2 md:pl-4">
            {topics.map((topic, index) => {
              const isCompleted = getTopicProgress(topic.id);
              const enrichmentState = topicEnrichment[topic.id] || {};
              const quizState = topicQuizState[topic.id] || {};

              return (
                <div key={topic.id} className="relative pl-12 md:pl-16 group">
                  {/* Timeline Node */}
                  <div
                    className={`absolute left-0 top-6 -translate-x-[50%] w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 z-10 border-[3.5px] border-white shadow-sm
                      ${
                      isCompleted 
                        ? 'bg-emerald-500 text-white shadow-emerald-500/30' 
                        : 'bg-slate-100 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-500'
                    }`}
                  >
                    {isCompleted ? <CheckCircle className="w-4 h-4 ml-px" /> : <span className="text-xs font-bold">{index + 1}</span>}
                  </div>

                  {/* Topic Card */}
                  <div
                    className={`p-6 md:p-8 rounded-[1.5rem] border transition-all duration-300 
                      ${
                      isCompleted
                        ? 'bg-emerald-50/20 border-emerald-100 hover:shadow-md'
                        : 'bg-white border-slate-200/60 hover:border-blue-200 hover:shadow-lg hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 mb-5">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-3">
                          <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            Phase 0{index + 1}
                          </span>
                        </div>
                        <h3 className={`text-xl font-bold mb-2 ${isCompleted ? 'text-emerald-950' : 'text-slate-900'}`}>
                          {topic.title}
                        </h3>
                        <p className={`text-[15px] leading-relaxed mb-4 ${isCompleted ? 'text-emerald-700/80' : 'text-slate-500'}`}>
                          {topic.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <button
                            onClick={() => handleAttemptQuiz(topic)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition duration-200"
                          >
                            <PlayCircle className="w-4 h-4" />
                            <span>{quizState.loading ? 'Loading...' : 'Check Knowledge'}</span>
                          </button>

                          <button
                            onClick={() => handleOpenTopicResources(topic)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl shadow-sm transition duration-200"
                          >
                            <BookOpen className="w-4 h-4" />
                            <span>Resources</span>
                          </button>
                        </div>
                      </div>

                      {/* Interactive Action */}
                      <button
                        onClick={() => handleTopicToggle(topic.id, isCompleted)}
                        className={`shrink-0 self-start lg:self-center flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all duration-200 border ${
                          isCompleted
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-900 border-slate-900 text-white hover:bg-blue-600 hover:border-blue-600 shadow-md'
                        }`}
                      >
                        {isCompleted ? (
                          <>
                            <CheckCircle className="w-4 h-4" />
                            <span>Done Check</span>
                          </>
                        ) : (
                          <>
                            <Circle className="w-4 h-4 opacity-50" />
                            <span>Mark Complete</span>
                          </>
                        )}
                      </button>
                    </div>
                    
                    {/* Inline AI Resources Panel */}
                    <div className="mt-4 space-y-3">
                      {enrichmentState.loading && (
                        <div className="animate-pulse flex items-center text-sm text-slate-500 gap-2 p-4 bg-slate-50 rounded-xl"><div className="w-4 h-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin"></div> Fetching resources...</div>
                      )}
                      {enrichmentState.error && (
                        <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm">{enrichmentState.error}</div>
                      )}
                      {!enrichmentState.loading && !enrichmentState.error && enrichmentState.data && (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-6 mt-6">
                          <p className="text-xs font-bold text-slate-500 mb-4 uppercase tracking-wide flex items-center gap-2"><BookOpen className="w-4 h-4"/> Recommended Study Materials</p>
                          <div className="grid gap-6 md:grid-cols-3">
                            <div>
                              <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-200 pb-2">Watch <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.videos || []).length})</span></p>
                              <div className="space-y-2">
                                {(enrichmentState.data.resources?.videos || []).slice(0, 3).map((item, i) => (
                                  <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-blue-600 hover:text-blue-700 hover:underline truncate">
                                    • {item.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-200 pb-2">Read <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.documentation || []).length})</span></p>
                              <div className="space-y-2">
                                {(enrichmentState.data.resources?.documentation || []).slice(0, 3).map((item, i) => (
                                  <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-blue-600 hover:text-blue-700 hover:underline truncate">
                                    • {item.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 mb-3 text-sm border-b border-slate-200 pb-2">Practice <span className="text-slate-400 font-normal">({(enrichmentState.data.resources?.tutorials || []).length})</span></p>
                              <div className="space-y-2">
                                {(enrichmentState.data.resources?.tutorials || []).slice(0, 3).map((item, i) => (
                                  <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer" className="block text-sm text-blue-600 hover:text-blue-700 hover:underline truncate">
                                    • {item.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Inline Quiz Panel */}
                    {quizState.expanded && !quizState.loading && (
                      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
                        {quizState.error && (
                          <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm">{quizState.error}</div>
                        )}
                        {!quizState.error && (!quizState.questions || quizState.questions.length === 0) && (
                          <div className="p-6 bg-slate-50 border border-slate-200 text-center rounded-xl">
                            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="text-sm font-medium text-slate-600">Quiz is not available right now. Please try again later.</p>
                          </div>
                        )}
                        {quizState.questions && quizState.questions.length > 0 && (
                          <div className="space-y-6">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                                  <Trophy className="w-4 h-4 text-blue-500"/>
                                </div>
                                Topic Checklist
                              </h4>
                              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">{quizState.questions.length} Questions</span>
                            </div>
                            {quizState.questions.map((q, qIndex) => (
                              <div key={q.id}>
                                <h5 className="text-[15px] font-semibold text-slate-900 mb-4 px-2 tracking-tight">
                                  <span className="text-blue-500 mr-2">{qIndex + 1}.</span> {q.question}
                                </h5>
                                <div className="space-y-2.5">
                                  {q.options.map((opt, optIndex) => {
                                    const selected = quizState.answers?.[qIndex];
                                    const isCorrect = optIndex === q.correctIndex;
                                    const showResult = quizState.submitted;

                                    let optionClasses = 'w-full text-left text-[14px] px-5 py-4 rounded-xl border transition-all duration-200 bg-white hover:bg-slate-50 ';
                                    if (showResult) {
                                      if (isCorrect) {
                                        optionClasses += 'border-emerald-500 bg-emerald-50/30 text-emerald-900 ring-1 ring-emerald-500 shadow-sm';
                                      } else if (selected === optIndex) {
                                        optionClasses += 'border-red-400 bg-red-50/30 text-red-900 opacity-70';
                                      } else {
                                        optionClasses += 'border-slate-100 text-slate-400';
                                      }
                                    } else if (selected === optIndex) {
                                      optionClasses += 'border-blue-600 bg-blue-50/30 text-blue-900 ring-1 ring-blue-600 shadow-sm font-medium hover:bg-blue-50/50 hover:border-blue-600';
                                    } else {
                                      optionClasses += 'border-slate-200 text-slate-700 hover:border-blue-300 hover:-translate-y-px hover:shadow-sm';
                                    }

                                    return (
                                      <button
                                        key={optIndex}
                                        type="button"
                                        disabled={quizState.submitted}
                                        onClick={() => {
                                          setTopicQuizState((prev) => ({
                                            ...prev,
                                            [topic.id]: {
                                              ...prev[topic.id],
                                              error: '',
                                              answers: {
                                                ...(prev[topic.id]?.answers || {}),
                                                [qIndex]: optIndex,
                                              },
                                            },
                                          }));
                                        }}
                                        className={optionClasses}
                                      >
                                        <div className="flex items-center gap-4">
                                          <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${showResult && isCorrect ? 'bg-emerald-500 border-emerald-500 text-white' : showResult && selected === optIndex ? 'bg-red-500 border-red-500 text-white' : selected === optIndex ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-slate-50'}`}>
                                            {(showResult && isCorrect) ? <CheckCircle className="w-3 h-3" /> : (showResult && selected === optIndex) ? <XCircle className="w-3 h-3" /> : selected === optIndex ? <div className="w-1.5 h-1.5 bg-white rounded-full"/> : null}
                                          </div>
                                          <span className="leading-snug">{opt}</span>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                                {quizState.submitted && q.explanation && (
                                  <div className="mt-4 p-4 bg-amber-50/50 rounded-xl border border-amber-100 flex items-start gap-3 shadow-sm">
                                    <div className="text-amber-500 shrink-0">💡</div>
                                    <p className="text-sm text-slate-700 leading-relaxed font-medium">{q.explanation}</p>
                                  </div>
                                )}
                              </div>
                            ))}

                            <div className="flex items-center justify-between pt-6 border-t border-slate-100">
                              {quizState.submitted && (
                                <div className={`flex items-center gap-3 px-5 py-3 rounded-xl text-sm font-bold shadow-sm ${quizState.passed ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                                  {quizState.passed ? <Trophy className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                                  <span>Score: {quizState.score}% ({quizState.correct}/{quizState.total})<span className="hidden sm:inline"> – {quizState.passed ? 'Passed!' : 'Try Again'}</span></span>
                                </div>
                              )}
                              {!quizState.submitted && quizState.questions && quizState.questions.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleSubmitQuiz(topic)}
                                  className="ml-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-xl hover:bg-slate-800 text-sm font-bold transition-all hover:shadow-lg shadow-sm"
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
              );
            })}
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
