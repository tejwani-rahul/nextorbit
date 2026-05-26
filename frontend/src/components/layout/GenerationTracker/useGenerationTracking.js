import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  selectRoadmapGeneration,
  dismissRoadmapGeneration,
} from '../../../features/career-roadmap/store/careerRoadmapSlice';
import {
  selectSkillGeneration,
  dismissSkillGeneration,
} from '../../../features/skill-learning/store/skillsSlice';

// ─── Progress helpers ─────────────────────────────────────────────────────────

function getGenerationProgressPercent(progress) {
  if (!progress) return null;
  if (progress.phase === 'builder' && progress.total > 0) {
    return Math.round((progress.current / progress.total) * 100);
  }
  return null;
}

function getGenerationPhaseLabel(phase) {
  const map = {
    architect: 'Designing structure…',
    builder: 'Building curriculum…',
    integration: 'Analyzing connections…',
    complete: 'Finalizing…',
    starting: 'Initializing…',
  };
  return map[phase] || '';
}

function getSkillBadge(phase) {
  const map = {
    analyzing: 'Analyzing…',
    generating: 'Generating…',
    publishing: 'Publishing…',
  };
  return map[phase] || 'Working…';
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * useGenerationTracking
 *
 * Encapsulates all live-generation tracking logic for the sidebar/mobile navbar.
 * Returns structured data for both roadmap and skill trackers.
 *
 * @param {Function} closeMobileMenu - stable callback (useCallback) that closes
 *   the mobile sidebar when the user taps a tracker card.
 */
export function useGenerationTracking(closeMobileMenu) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const roadmapGeneration = useSelector(selectRoadmapGeneration);
  const skillGeneration = useSelector(selectSkillGeneration);

  // ── Page detection ──────────────────────────────────────────────────────────
  const isOnRoadmapPage = location.pathname === '/career-roadmap/create';
  const isOnSkillPage = location.pathname === '/skills';

  // ── Roadmap derived state ───────────────────────────────────────────────────
  const roadmapStatus = roadmapGeneration?.status || 'idle';
  const isRoadmapGenerating = roadmapStatus === 'generating';
  const isRoadmapCompleted = roadmapStatus === 'completed';
  const isRoadmapFailed = roadmapStatus === 'failed';

  // Show during active generation always;
  // show terminal states (completed/failed) only when user has left the generation page.
  const showRoadmap =
    isRoadmapGenerating ||
    ((isRoadmapCompleted || isRoadmapFailed) && !isOnRoadmapPage);

  const roadmapProgressPercent =
    isRoadmapGenerating && roadmapGeneration?.progress
      ? getGenerationProgressPercent(roadmapGeneration.progress)
      : null;
  const roadmapPhaseLabel =
    isRoadmapGenerating && roadmapGeneration?.progress
      ? getGenerationPhaseLabel(roadmapGeneration.progress?.phase)
      : '';
  const roadmapProgressLabel = isRoadmapGenerating
    ? roadmapGeneration.progress?.tool ||
      roadmapGeneration.progress?.message ||
      roadmapPhaseLabel
    : '';

  // Navigate target depends on state:
  //   generating → builder page (so user can see live progress)
  //   failed     → builder page (so user can see the error and retry)
  //   completed  → direct to the result via stored enrollmentId
  const roadmapNavTarget =
    isRoadmapGenerating || isRoadmapFailed
      ? '/career-roadmap/create'
      : roadmapGeneration?.enrollmentId
      ? `/career-roadmap/${roadmapGeneration.enrollmentId}`
      : '/career-roadmap/create';

  // ── Skill derived state ─────────────────────────────────────────────────────
  const skillStatus = skillGeneration?.status || 'idle';
  const isSkillGenerating = skillStatus === 'generating';
  const isSkillCompleted = skillStatus === 'completed';
  const isSkillFailed = skillStatus === 'failed';

  const showSkill =
    isSkillGenerating ||
    ((isSkillCompleted || isSkillFailed) && !isOnSkillPage);

  const skillProgressLabel = isSkillGenerating
    ? skillGeneration.message || skillGeneration.phase || 'Generating skill path…'
    : '';
  const skillBadge = isSkillGenerating ? getSkillBadge(skillGeneration.phase) : '';

  const skillNavTarget =
    isSkillGenerating || isSkillFailed
      ? '/skills'
      : skillGeneration?.targetUrl || '/skills';

  // ── Stable handlers ─────────────────────────────────────────────────────────
  // useCallback ensures the returned object's function references don't change
  // on every render, preventing unnecessary re-renders of GenerationTrackerCard.

  const handleNavigate = useCallback((path) => {
    navigate(path);
    closeMobileMenu?.();
  }, [navigate, closeMobileMenu]);

  const handleDismissRoadmap = useCallback((e) => {
    e?.stopPropagation();
    dispatch(dismissRoadmapGeneration());
  }, [dispatch]);

  const handleDismissSkill = useCallback((e) => {
    e?.stopPropagation();
    dispatch(dismissSkillGeneration());
  }, [dispatch]);

  // Pre-bind the nav handlers so the returned object has stable identity.
  //
  // For roadmap: CareerRoadmapBuilder has a useEffect that calls dismissRoadmapGeneration()
  // when it mounts and sees status==='completed', so the indicator auto-clears there.
  //
  // For skill: the skill detail page has no such effect, so we must dismiss explicitly
  // here when the user clicks a terminal-state (completed/failed) card. We do NOT
  // dismiss during 'generating' so the live card stays if the user navigates away and back.
  const onNavigateRoadmap = useCallback(
    () => handleNavigate(roadmapNavTarget),
    [handleNavigate, roadmapNavTarget],
  );
  const onNavigateSkill = useCallback(() => {
    if (isSkillCompleted) {
      dispatch(dismissSkillGeneration());
    }
    handleNavigate(skillNavTarget);
  }, [handleNavigate, skillNavTarget, isSkillCompleted, dispatch]);

  return {
    roadmap: {
      show: showRoadmap,
      status: roadmapStatus,
      isGenerating: isRoadmapGenerating,
      isCompleted: isRoadmapCompleted,
      isFailed: isRoadmapFailed,
      label: roadmapGeneration?.careerName || 'Career Roadmap',
      navTarget: roadmapNavTarget,
      progressPercent: roadmapProgressPercent,
      progressLabel: roadmapProgressLabel,
      phaseLabel: roadmapPhaseLabel,
      onNavigate: onNavigateRoadmap,
      onDismiss: handleDismissRoadmap,
    },
    skill: {
      show: showSkill,
      status: skillStatus,
      isGenerating: isSkillGenerating,
      isCompleted: isSkillCompleted,
      isFailed: isSkillFailed,
      label: skillGeneration?.skillName || 'Skill Learning',
      navTarget: skillNavTarget,
      progressLabel: skillProgressLabel,
      badge: skillBadge,
      onNavigate: onNavigateSkill,
      onDismiss: handleDismissSkill,
    },
    hasAny: showRoadmap || showSkill,
  };
}
