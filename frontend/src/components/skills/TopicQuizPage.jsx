import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, AlertTriangle, Trophy, XCircle, CheckCircle, Clock, RotateCcw, Circle, ChevronRight, History } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import apiClient from '../../api/axios';
import { fetchSkillById, selectCurrentSkill, selectSkillsLoading } from '../../store/slices/skillsSlice';
import {
  fetchSkillEnrollment,
  selectCurrentEnrollment,
  selectEnrollmentLoading,
} from '../../store/slices/levelEnrollmentSlice';
import { syncLearningProgress } from '../../store/slices/learningSlice';
import { useUser } from '@clerk/clerk-react';

const QUIZ_PASS_SCORE = 70;
const QUIZ_RETRY_MS = 5 * 60 * 1000;

const normalizeTopicId = (topicId) => String(topicId || '');

const TopicQuizPage = () => {
  const { id, topicId: rawTopicId } = useParams();
  const [searchParams] = useSearchParams();
  const level = searchParams.get('level') || 'beginner';
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user: clerkUser } = useUser();

  const topicId = normalizeTopicId(rawTopicId);

  const skill = useSelector(selectCurrentSkill);
  const skillLoading = useSelector(selectSkillsLoading);
  const enrollment = useSelector(selectCurrentEnrollment);
  const enrollmentLoading = useSelector(selectEnrollmentLoading);

  const [loadingQuiz, setLoadingQuiz] = useState(true);
  const [quizError, setQuizError] = useState('');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [passed, setPassed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [moduleId, setModuleId] = useState(null);
  const [retryAtMs, setRetryAtMs] = useState(null);
  const [cooldownNow, setCooldownNow] = useState(Date.now());
  const [gateHydrating, setGateHydrating] = useState(true);
  const inFlightQuizKeyRef = useRef(null);
  const quizStartedAtRef = useRef(null);
  
  // Quiz History State
  const [pastAttempts, setPastAttempts] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [reviewingAttemptId, setReviewingAttemptId] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    const hydrateGateState = async () => {
      setGateHydrating(true);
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

    hydrateGateState();
    return () => {
      isMounted = false;
    };
  }, [id, dispatch]);

  useEffect(() => {
    if (!retryAtMs) return undefined;

    const timer = setInterval(() => {
      const now = Date.now();
      setCooldownNow(now);
      if (now >= retryAtMs) {
        setRetryAtMs(null);
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [retryAtMs]);

  const orderedTopics = useMemo(() => {
    if (!skill) return [];

    const levelData = skill?.levels?.find((l) => (l.level || l.name) === level);

    if (!levelData) return [];

    const sortByOrder = (items = []) => {
      return [...items].sort((a, b) => {
        const aOrder = Number.isFinite(Number(a?.order)) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
        const bOrder = Number.isFinite(Number(b?.order)) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
        return aOrder - bOrder;
      });
    };

    if (Array.isArray(levelData.modules) && levelData.modules.length) {
      return sortByOrder(levelData.modules).flatMap((module) =>
        sortByOrder(module.topics || []).map((topic) => ({
          topic,
          topicId: normalizeTopicId(topic.id || topic._id),
          moduleId: normalizeTopicId(module.id || module._id),
        }))
      );
    }

    return sortByOrder(levelData.topics || []).map((topic) => ({
      topic,
      topicId: normalizeTopicId(topic.id || topic._id),
      moduleId: null,
    }));
  }, [skill, level]);

  const topicIndex = orderedTopics.findIndex((entry) => entry.topicId === topicId);
  const topicEntry = topicIndex >= 0 ? orderedTopics[topicIndex] : null;
  const nextTopicEntry = topicIndex >= 0 ? orderedTopics[topicIndex + 1] : null;

  const progressByTopicId = useMemo(() => {
    const map = {};
    (enrollment?.progress?.[level] || []).forEach((entry) => {
      map[normalizeTopicId(entry.topicId)] = entry;
    });
    return map;
  }, [enrollment, level]);

  const isTopicUnlocked = useMemo(() => {
    if (topicIndex < 0) return false;
    if (topicIndex === 0) return true;

    const previousTopicId = orderedTopics[topicIndex - 1]?.topicId;
    if (!previousTopicId) return false;

    const previousProgress = progressByTopicId[previousTopicId] || {};
    const previousPassed = Boolean(previousProgress.quizPassed || Number(previousProgress.bestQuizScore || 0) >= QUIZ_PASS_SCORE);
    return Boolean(previousProgress.completed && previousPassed);
  }, [topicIndex, orderedTopics, progressByTopicId]);

  const isTopicCompleted = Boolean(progressByTopicId[topicId]?.completed);

  const latestTopicAttempt = useMemo(() => {
    const attempts = (enrollment?.quizScores || [])
      .filter((attempt) => attempt.level === level && normalizeTopicId(attempt.topicId) === topicId)
      .sort((a, b) => new Date(b.attemptedAt || 0).getTime() - new Date(a.attemptedAt || 0).getTime());

    return attempts[0] || null;
  }, [enrollment, level, topicId]);

  useEffect(() => {
    if (!latestTopicAttempt) {
      setRetryAtMs(null);
      return;
    }

    const latestPercentage = Number(latestTopicAttempt.percentage);
    const latestAttemptTime = new Date(latestTopicAttempt.attemptedAt || 0).getTime();
    if (!latestAttemptTime || (Number.isFinite(latestPercentage) && latestPercentage >= QUIZ_PASS_SCORE)) {
      setRetryAtMs(null);
      return;
    }

    setRetryAtMs(latestAttemptTime + QUIZ_RETRY_MS);
  }, [latestTopicAttempt]);

  const cooldownRemainingMs = Math.max(0, (retryAtMs || 0) - cooldownNow);
  const cooldownActive = cooldownRemainingMs > 0;

  const cooldownText = useMemo(() => {
    if (!cooldownActive) return '';

    const totalSeconds = Math.ceil(cooldownRemainingMs / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }, [cooldownActive, cooldownRemainingMs]);

  const quizSessionKey = useMemo(() => {
    if (!id || !topicId) return '';
    return `topic-quiz:${id}:${topicId}:${level}`;
  }, [id, topicId, level]);

  const fetchQuiz = async ({ force = false } = {}) => {
    if (!topicId || !id) return;

    if (!force && quizSessionKey) {
      try {
        const cachedQuizRaw = sessionStorage.getItem(quizSessionKey);
        if (cachedQuizRaw) {
          const cachedQuiz = JSON.parse(cachedQuizRaw);
          if (Array.isArray(cachedQuiz?.questions) && cachedQuiz.questions.length > 0) {
            setQuestions(cachedQuiz.questions);
            setModuleId(cachedQuiz.moduleId || topicEntry?.moduleId || topicId);
            setAnswers({});
            setSubmitted(false);
            setScore(0);
            setPassed(false);
            setCorrectCount(0);
            setQuizError('');
            setLoadingQuiz(false);
            quizStartedAtRef.current = new Date().toISOString();
            return;
          }
        }
      } catch {
        // Ignore session cache parse errors and request a fresh quiz.
      }
    }

    if (inFlightQuizKeyRef.current === quizSessionKey) return;
    inFlightQuizKeyRef.current = quizSessionKey;

    setLoadingQuiz(true);
    setQuizError('');

    try {
      const response = await apiClient.post(`/skills/${id}/topics/${topicId}/quiz`, { level });
      const data = response.data?.data || {};

      setQuestions(data.questions || []);
      setModuleId(data.moduleId || topicEntry?.moduleId || topicId);
      setAnswers({});
      setSubmitted(false);
      setScore(0);
      setPassed(false);
      setCorrectCount(0);
      setLoadingQuiz(false);
      quizStartedAtRef.current = new Date().toISOString();
      if (quizSessionKey) {
        sessionStorage.setItem(
          quizSessionKey,
          JSON.stringify({
            questions: data.questions || [],
            moduleId: data.moduleId || topicEntry?.moduleId || topicId,
          })
        );
      }
    } catch (err) {
      const retryAfterSeconds = Number(err.response?.data?.retryAfterSeconds || 0);
      if (retryAfterSeconds > 0) {
        setRetryAtMs(Date.now() + retryAfterSeconds * 1000);
      }

      setQuizError(err.response?.data?.message || err.message || 'Failed to load quiz');
      setLoadingQuiz(false);
    } finally {
      inFlightQuizKeyRef.current = null;
    }
  };

  const fetchQuizHistory = async (targetPage = 1) => {
    if (!id || !topicId) return;
    setLoadingHistory(true);
    try {
      const response = await apiClient.get(`/skills/${id}/topics/${topicId}/quiz-history`, {
        params: { page: targetPage, limit: 5 }
      });
      if (response.data?.success) {
        const { attempts, hasMore, page } = response.data.data;
        if (targetPage === 1) {
          setPastAttempts(attempts || []);
        } else {
          setPastAttempts(prev => [...prev, ...(attempts || [])]);
        }
        setHasMoreHistory(hasMore);
        setHistoryPage(page);
      }
    } catch (err) {
      console.error('Failed to fetch quiz history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleLoadMoreHistory = () => {
    if (!loadingHistory && hasMoreHistory) {
      fetchQuizHistory(historyPage + 1);
    }
  };

  const handleViewAttemptDetail = async (attemptId) => {
    if (!id || !attemptId) return;
    setLoadingQuiz(true);
    setReviewingAttemptId(attemptId);
    setQuizError('');
    
    try {
      const response = await apiClient.get(`/skills/${id}/quiz-attempts/${attemptId}`);
      if (response.data?.success) {
        const attempt = response.data.data;
        
        // Map backend attempt structure to frontend quiz state
        const mappedQuestions = (attempt.answers || []).map(a => ({
          id: a.questionId,
          question: a.questionText,
          options: a.options,
          correctIndex: a.correctIndex,
          explanation: a.explanation
        }));
        
        const mappedAnswers = {};
        (attempt.answers || []).forEach((a, idx) => {
          mappedAnswers[idx] = a.selectedIndex;
        });

        setQuestions(mappedQuestions);
        setAnswers(mappedAnswers);
        setScore(attempt.percentage);
        setPassed(attempt.passed);
        setCorrectCount(attempt.score);
        setSubmitted(true);
        setShowHistory(false);
      }
    } catch (err) {
      console.error('Failed to fetch attempt detail:', err);
      setQuizError('Failed to load attempt details.');
    } finally {
      setLoadingQuiz(false);
    }
  };

  useEffect(() => {
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setScore(0);
    setPassed(false);
    setCorrectCount(0);
    setQuizError('');
    setLoadingQuiz(true);
    setHistoryPage(1);
    setHasMoreHistory(false);
    setPastAttempts([]);
    setReviewingAttemptId(null);
  }, [quizSessionKey]);

  useEffect(() => {
    if (!topicEntry || !enrollment || !isTopicUnlocked || !isTopicCompleted) return;
    if (skillLoading || enrollmentLoading) return;
    if (submitted) return;
    if (cooldownActive) return;
    if (questions.length) {
      setLoadingQuiz(false);
      return;
    }
    fetchQuiz();
    fetchQuizHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicEntry, enrollment, isTopicUnlocked, isTopicCompleted, topicId, level, id, cooldownActive, submitted, questions.length, skillLoading, enrollmentLoading]);

  const submitQuiz = async () => {
    if (!questions.length || submitted) return;

    const hasUnanswered = questions.some((_, idx) => typeof answers[idx] !== 'number');
    if (hasUnanswered) {
      setQuizError('Please answer every question before submitting.');
      return;
    }

    let correct = 0;
    questions.forEach((question, idx) => {
      if (answers[idx] === question.correctIndex) {
        correct += 1;
      }
    });

    const calculatedScore = Math.round((correct / questions.length) * 100);

    setSubmitted(true);
    setScore(calculatedScore);
    setPassed(calculatedScore >= QUIZ_PASS_SCORE);
    setCorrectCount(correct);

    try {
      const response = await apiClient.post(`/skills/${id}/modules/${moduleId || topicId}/quiz-score`, {
        level,
        topicId,
        score: calculatedScore,
        maxScore: 100,
        startedAt: quizStartedAtRef.current || null,
        questions: questions.map((q, idx) => ({
          questionId: q.id,
          questionText: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          selectedIndex: typeof answers[idx] === 'number' ? answers[idx] : -1,
          explanation: q.explanation || '',
        })),
      });

      const serverScore = Number(response.data?.assessment?.score ?? calculatedScore);
      const serverPassed = Boolean(response.data?.assessment?.passed ?? (calculatedScore >= QUIZ_PASS_SCORE));
      setScore(serverScore);
      setPassed(serverPassed);

      await dispatch(fetchSkillEnrollment({ skillId: id, forceRefresh: true }));
      fetchQuizHistory();
      if (clerkUser?.id) {
        dispatch(syncLearningProgress(clerkUser.id));
      }

      if (!serverPassed) {
        setRetryAtMs(Date.now() + QUIZ_RETRY_MS);
      } else {
        setRetryAtMs(null);
      }
    } catch (err) {
      const retryAfterSeconds = Number(err.response?.data?.retryAfterSeconds || 0);
      if (retryAfterSeconds > 0) {
        setRetryAtMs(Date.now() + retryAfterSeconds * 1000);
      }
      setQuizError(err.response?.data?.message || err.message || 'Failed to submit quiz score');
    }
  };

  const handleRetryQuiz = async () => {
    if (cooldownActive) return;
    if (quizSessionKey) {
      sessionStorage.removeItem(quizSessionKey);
    }
    await fetchQuiz({ force: true });
  };

  const loading = gateHydrating || (!skill && skillLoading) || (!enrollment && enrollmentLoading);

  const getTheme = () => {
    if (level === 'beginner') {
      return {
        bg: 'bg-emerald-700',
        text: 'text-emerald-700',
        lightBg: 'bg-emerald-50',
        border: 'border-emerald-200/50',
        badgeBg: 'bg-emerald-100',
        badgeText: 'text-emerald-900',
        dot: 'bg-emerald-600',
        ring: 'ring-emerald-300',
        progressBg: 'bg-emerald-600',
        cardBorder: 'border-emerald-100',
        iconBg: 'bg-emerald-100/80',
        iconText: 'text-emerald-800',
        gradientStart: 'from-emerald-600/20',
        gradientEnd: 'to-green-600/20',
        moduleBorderHover: 'group-hover/module:border-emerald-500'
      };
    } else if (level === 'intermediate') {
      return {
        bg: 'bg-amber-600',
        text: 'text-amber-700',
        lightBg: 'bg-amber-50',
        border: 'border-amber-200/50',
        badgeBg: 'bg-amber-100',
        badgeText: 'text-amber-900',
        dot: 'bg-amber-600',
        ring: 'ring-amber-300',
        progressBg: 'bg-amber-500',
        cardBorder: 'border-amber-100',
        iconBg: 'bg-amber-100/80',
        iconText: 'text-amber-800',
        gradientStart: 'from-amber-600/20',
        gradientEnd: 'to-orange-600/20',
        moduleBorderHover: 'group-hover/module:border-amber-500'
      };
    } else {
      return {
        bg: 'bg-rose-700',
        text: 'text-rose-700',
        lightBg: 'bg-rose-50',
        border: 'border-rose-200/50',
        badgeBg: 'bg-rose-100',
        badgeText: 'text-rose-900',
        dot: 'bg-rose-600',
        ring: 'ring-rose-300',
        progressBg: 'bg-rose-600',
        cardBorder: 'border-rose-100',
        iconBg: 'bg-rose-100/80',
        iconText: 'text-rose-800',
        gradientStart: 'from-rose-600/20',
        gradientEnd: 'to-pink-600/20',
        moduleBorderHover: 'group-hover/module:border-rose-500'
      };
    }
  };

  const theme = getTheme();

  if (loading) {
    return <TopicQuizPageSkeleton />;
  }

  if (!skill || !topicEntry) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Topic Quiz" />
        <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <button
            onClick={() => navigate(`/skills/${id}/learn?level=${level}`)}
            className="hidden lg:flex text-slate-600 hover:text-slate-900 mb-6 items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Level Learning</span>
          </button>
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
            <h2 className="text-xl font-bold text-slate-900 mb-2">Quiz Topic Not Found</h2>
            <p className="text-slate-600">This topic is missing from the selected level.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!isTopicUnlocked || !isTopicCompleted) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Topic Quiz" />
        <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
          <button
            onClick={() => navigate(`/skills/${id}/learn?level=${level}`)}
            className="hidden lg:flex text-slate-600 hover:text-slate-900 mb-6 items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Level Learning</span>
          </button>
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <XCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-xl font-bold text-slate-900 mb-2">Quiz Locked</h2>
            <p className="text-slate-600">
              Complete this topic and pass previous progression requirements to unlock the quiz.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Topic Quiz" />

      <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <button
          onClick={() => navigate(`/skills/${id}/learn?level=${level}`)}
          className="hidden lg:flex text-slate-600 hover:text-slate-900 mb-6 items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Level Learning</span>
        </button>

        <div className={`mb-6 relative overflow-hidden bg-white border ${theme.cardBorder} rounded-3xl p-6 lg:p-10 shadow-lg flex flex-col items-start gap-4`}>
          <div className={`absolute -top-32 -right-32 w-96 h-96 bg-gradient-to-br ${theme.gradientStart} ${theme.gradientEnd} rounded-full blur-3xl opacity-50 pointer-events-none`}></div>
          <div className={`absolute -bottom-32 -left-32 w-96 h-96 bg-gradient-to-br ${theme.gradientStart} ${theme.gradientEnd} rounded-full blur-3xl opacity-30 pointer-events-none`}></div>
          
          <div className="relative z-10 w-full">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${theme.badgeBg} border ${theme.border} text-xs font-bold ${theme.badgeText} uppercase tracking-widest shadow-sm mb-4`}>
              <span className={`w-1.5 h-1.5 rounded-full ${theme.dot}`}></span>
              {level} Level Quiz
            </div>
            
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight mb-2 capitalize drop-shadow-sm">
              {topicEntry.topic.title}
            </h1>
            <p className={`text-lg font-medium ${theme.text} opacity-90`}>
              Score at least {QUIZ_PASS_SCORE}% to pass and unlock next topic.
            </p>
          </div>
        </div>

        {cooldownActive && !submitted && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            <span className="text-sm font-medium">Retry available in {cooldownText}</span>
          </div>
        )}

        {quizError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
            {quizError}
          </div>
        )}

        {cooldownActive && !submitted ? (
          <div className="bg-white border border-amber-200 rounded-2xl p-8 text-center">
            <Clock className="w-10 h-10 text-amber-600 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Quiz Temporarily Locked</h3>
            <p className="text-slate-600">
              You can attempt this quiz again in <span className="font-semibold text-amber-700">{cooldownText}</span>.
            </p>
          </div>
        ) : loadingQuiz ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <div className="w-12 h-12 border-4 border-slate-200 border-t-slate-700 rounded-full animate-spin mx-auto mb-3" />
            <p className="text-slate-600">Preparing your quiz...</p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm">
            {questions.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-slate-600">Quiz is not available at the moment.</p>
              </div>
            ) : (
              <div className="space-y-7">
                {questions.map((question, qIndex) => (
                  <div key={question.id || `q-${qIndex}`}>
                    <h3 className="font-semibold text-slate-900 mb-3">
                      <span className={`${theme.text} mr-2`}>{qIndex + 1}.</span>
                      {question.question}
                    </h3>

                    <div className="space-y-2">
                      {question.options.map((option, optionIndex) => {
                        const isSelected = answers[qIndex] === optionIndex;
                        const showResult = submitted;
                        const isCorrect = question.correctIndex === optionIndex;

                        let optionClass = 'w-full text-left p-3.5 rounded-xl border transition-all duration-200 text-sm ';
                        if (showResult) {
                          if (isCorrect) optionClass += 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-[0_0_0_1px_rgba(16,185,129,0.15)]';
                          else if (isSelected) optionClass += 'bg-red-50 border-red-300 text-red-800 shadow-[0_0_0_1px_rgba(239,68,68,0.12)]';
                          else optionClass += 'bg-slate-50 border-slate-200 text-slate-500';
                        } else {
                          optionClass += isSelected
                            ? `bg-slate-100 border-slate-400 ring-2 ring-slate-300 text-slate-900 font-medium shadow-sm`
                            : `bg-white border-slate-200 hover:border-slate-400 hover:shadow-sm hover:-translate-y-[1px]`;
                        }

                        return (
                          <button
                            key={`${qIndex}-${optionIndex}`}
                            type="button"
                            disabled={submitted}
                            onClick={() => {
                              setQuizError('');
                              setAnswers((prev) => ({ ...prev, [qIndex]: optionIndex }));
                            }}
                            className={optionClass}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <span className="mt-0.5">
                                  {submitted ? (
                                    isCorrect ? (
                                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                                    ) : isSelected ? (
                                      <XCircle className="w-4 h-4 text-red-500" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-slate-300" />
                                    )
                                  ) : isSelected ? (
                                    <CheckCircle className="w-4 h-4 text-slate-700" />
                                  ) : (
                                    <Circle className="w-4 h-4 text-slate-300" />
                                  )}
                                </span>
                                <span className="leading-relaxed">{option}</span>
                              </div>
                              {submitted && isCorrect && (
                                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">Correct</span>
                              )}
                              {submitted && isSelected && !isCorrect && (
                                <span className="text-[11px] font-semibold text-red-700 bg-red-100/80 px-2 py-0.5 rounded-md">Your choice</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {submitted && (
                      <div className={`mt-3 p-3 rounded-lg border text-sm ${answers[qIndex] === question.correctIndex ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                        {answers[qIndex] === question.correctIndex ? (
                          <p className="inline-flex items-center gap-2 font-semibold"><CheckCircle className="w-4 h-4" /> You selected the correct answer.</p>
                        ) : (
                          <div className="space-y-1">
                            <p className="inline-flex items-center gap-2 font-semibold"><XCircle className="w-4 h-4" /> Your answer was incorrect.</p>
                            <p>Correct answer: <span className="font-semibold">{question.options[question.correctIndex]}</span></p>
                            <p>Your answer: <span className="font-semibold">{typeof answers[qIndex] === 'number' ? question.options[answers[qIndex]] : 'Not answered'}</span></p>
                          </div>
                        )}
                      </div>
                    )}

                    {submitted && question.explanation && (
                      <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
                        {question.explanation}
                      </div>
                    )}
                  </div>
                ))}

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                  {!submitted && (
                    <button
                      type="button"
                      onClick={submitQuiz}
                      className={`px-5 py-2.5 ${theme.bg} text-white rounded-xl hover:opacity-90 transition-opacity font-semibold text-sm shadow-sm`}
                    >
                      Submit Quiz
                    </button>
                  )}

                  {submitted && (
                    <div className={`px-4 py-2 rounded-lg text-sm font-semibold ${passed ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                      {passed ? (
                        <span className="inline-flex items-center gap-2"><Trophy className="w-4 h-4" /> Passed: {score}% ({correctCount}/{questions.length})</span>
                      ) : (
                        <span className="inline-flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Failed: {score}% ({correctCount}/{questions.length})</span>
                      )}
                    </div>
                  )}

                  {submitted && (
                    <div className="w-full p-4 border border-slate-200 rounded-xl bg-slate-50 text-sm text-slate-700">
                      <p className="font-semibold text-slate-900">Total Score: {score}%</p>
                      <p>Correct answers: {correctCount} / {questions.length}</p>
                      <p>Status: <span className={passed ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>{passed ? 'Passed' : 'Failed'}</span></p>
                    </div>
                  )}

                  {submitted && !passed && (
                    <button
                      type="button"
                      onClick={handleRetryQuiz}
                      disabled={cooldownActive}
                      className="px-5 py-2.5 border border-slate-300 rounded-xl hover:bg-slate-50 font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      {cooldownActive ? `Retry in ${cooldownText}` : 'Retry Quiz'}
                    </button>
                  )}

                  {submitted && passed && (
                    <>
                      {nextTopicEntry ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/skills/${id}/learn?level=${level}&topic=${nextTopicEntry.topicId}`)}
                          className={`px-5 py-2.5 ${theme.bg} text-white rounded-xl hover:opacity-90 font-semibold text-sm inline-flex items-center gap-2 transition-opacity shadow-sm`}
                        >
                          <CheckCircle className="w-4 h-4" />
                          Continue to Next Topic
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/skills/${id}/learn?level=${level}`)}
                          className="px-5 py-2.5 border border-slate-300 rounded-xl hover:bg-slate-50 font-semibold text-sm inline-flex items-center gap-2"
                        >
                          <CheckCircle className="w-4 h-4" />
                          Back to Level Learning
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recent Attempts Section */}
        {!loadingQuiz && pastAttempts.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-4 px-2">
              <History className="w-5 h-5 text-slate-500" />
              <h2 className="text-xl font-bold text-slate-900">Recent Attempts</h2>
            </div>
            
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="divide-y divide-slate-100">
                {pastAttempts.map((attempt) => (
                  <div key={attempt._id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${attempt.passed ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                        {attempt.passed ? <Trophy className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{attempt.percentage}% Score</div>
                        <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
                          <Clock className="w-3 h-3" />
                          {new Date(attempt.completedAt).toLocaleDateString()} at {new Date(attempt.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {attempt.durationSeconds && (
                            <>
                              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                              {Math.floor(attempt.durationSeconds / 60)}m {attempt.durationSeconds % 60}s
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => handleViewAttemptDetail(attempt._id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${reviewingAttemptId === attempt._id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'}`}
                    >
                      {reviewingAttemptId === attempt._id ? 'Reviewing' : 'Review'}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              
              {hasMoreHistory && (
                <div className="p-4 text-center border-t border-slate-100 bg-slate-50/50">
                  <button
                    onClick={handleLoadMoreHistory}
                    disabled={loadingHistory}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm disabled:opacity-50"
                  >
                    {loadingHistory ? (
                      <div className="w-4 h-4 border-2 border-slate-200 border-t-slate-600 rounded-full animate-spin" />
                    ) : (
                      <RotateCcw className="w-4 h-4" />
                    )}
                    Load More Attempts
                  </button>
                </div>
              )}
              
              {!hasMoreHistory && pastAttempts.length > 0 && (
                <div className="bg-slate-50 p-3 text-center border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-500 italic">No more attempts to load.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export const TopicQuizPageSkeleton = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans antialiased selection:bg-slate-200">
    <DashboardNavbar mobileTitle="Topic Quiz" />
    <main className="flex-1 max-w-4xl mx-auto px-4 lg:px-6 py-10 pt-20 lg:pt-10 w-full animate-pulse relative">
      <div className="hidden lg:flex text-slate-300 mb-6 items-center gap-2">
        <div className="w-4 h-4 rounded-full bg-slate-200"></div>
        <div className="h-4 w-32 bg-slate-200 rounded"></div>
      </div>
      
      {/* Header Skeleton */}
      <div className="mb-6 relative overflow-hidden bg-white border border-slate-200 rounded-3xl p-6 lg:p-10 shadow-lg flex flex-col items-start gap-4">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent z-0"></div>
        
        <div className="relative z-10 w-full">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 mb-4 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
            <span className="h-3 w-16 bg-slate-300 rounded"></span>
          </div>
          
          <div className="h-8 lg:h-12 w-3/4 bg-slate-200 rounded-lg mb-2"></div>
          <div className="h-5 w-1/2 bg-slate-100 rounded-md"></div>
        </div>
      </div>

      {/* Quiz Body Skeleton */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm">
         <div className="space-y-7 relative">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-50/50 to-transparent z-0 pointer-events-none"></div>

            {[1,2,3,4].map((q) => (
               <div key={q} className="relative z-10 space-y-4 pb-6">
                  <div className="flex gap-2 items-start mb-3">
                     <span className="h-6 w-6 bg-slate-200 rounded-full shrink-0"></span>
                     <div className="h-6 w-full flex-1 bg-slate-200 rounded-md"></div>
                  </div>
                  
                  <div className="space-y-2 pl-8">
                     {[1,2,3,4].map((opt) => (
                        <div key={opt} className="relative flex items-center p-3 sm:p-4 rounded-xl bg-white border-2 border-slate-100 shadow-sm group">
                           <div className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 md:w-5 md:h-5 rounded-full border-2 border-slate-200 bg-white"></div>
                           <div className="ml-8 md:ml-10 h-4 w-3/4 bg-slate-100 rounded flex-1"></div>
                        </div>
                     ))}
                  </div>
               </div>
            ))}
            
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3 relative z-10">
               <div className="h-10 w-32 bg-slate-200 rounded-xl px-5 py-2.5"></div>
            </div>
         </div>
      </div>
    </main>
  </div>
);

export default TopicQuizPage;
