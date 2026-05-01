import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Lock, CheckCircle, ChevronRight, ChevronDown, Clock, BookOpen,
  Play, Award, RotateCcw, Sparkles, TrendingUp, Trash2,
  Activity, Layers, X, FileText, Code, Lightbulb, Loader2, GripVertical, Unlock,
  ArrowRight, AlertTriangle, Navigation,PanelRightClose, MoreVertical
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from '../../api/axios';
import { useDispatch } from 'react-redux';
import { updateRoadmapProgressLocally, deleteCareerRoadmap } from '../../store/slices/careerRoadmapSlice';
import RoadmapDomainList from './RoadmapDomainList';
import RoadmapDomainDetail from './RoadmapDomainDetail';

const hasResourceLinks = (unitData) => {
  if (!unitData || typeof unitData !== 'object') return false;
  if (unitData.resourcesFetched === true) return true;

  const resources = unitData.resources || {};
  const videos = Array.isArray(resources.videos) ? resources.videos : [];
  const documentation = Array.isArray(resources.documentation) ? resources.documentation : [];
  const tutorials = Array.isArray(resources.tutorials) ? resources.tutorials : [];

  return videos.length > 0 || documentation.length > 0 || tutorials.length > 0;
};

const InteractiveRoadmap = ({ roadmap, onReset, blueprintId }) => {
  const navigate = useNavigate();
  const { enrollmentId: routeEnrollmentId, domainId: routeDomainId } = useParams();
  const [activeTopic, setActiveTopic] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetText, setResetText] = useState("");
  const [resetInput, setResetInput] = useState("");
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef(null);
  const dispatch = useDispatch();

  useEffect(() => {
    function handleClickOutside(event) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(event.target)) {
        setIsHeaderMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const resolvedEnrollmentId = blueprintId || routeEnrollmentId || null;
  const activeDomainId = routeDomainId || null;

  const buildBaseRoadmapPath = useCallback(() => {
    if (!resolvedEnrollmentId) return '/career-roadmap';
    return `/career-roadmap/${encodeURIComponent(resolvedEnrollmentId)}`;
  }, [resolvedEnrollmentId]);

  const buildDomainPath = useCallback((domainId) => {
    return `${buildBaseRoadmapPath()}/${encodeURIComponent(domainId)}`;
  }, [buildBaseRoadmapPath]);

  // Progress State
  const [completedUnits, setCompletedUnits] = useState(new Set()); // Stores IDs: "topicID-unit-0"
  const [isUpdating, setIsUpdating] = useState(false);
  const [quickCompletingTopicId, setQuickCompletingTopicId] = useState(null);

  // Sidebar State
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loadingContent, setLoadingContent] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(400);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);
  const contentAbortControllerRef = useRef(null);

  // Content Cache
  const [contentCache, setContentCache] = useState({});

  // --- 1. INITIAL LOAD: Fetch User Progress ---
  useEffect(() => {
    const controller = new AbortController();

    const fetchProgress = async () => {
      try {
        if (!resolvedEnrollmentId) return;
        const response = await axios.get(`/roadmap/enrollment/${resolvedEnrollmentId}`, {
          signal: controller.signal
        });

        if (response.data?.data?.progress?.completedUnits) {
          setCompletedUnits(new Set(response.data.data.progress.completedUnits));
        }
      } catch (error) {
        // Silent fail — this is a best-effort fetch.
        // 404 = not enrolled yet, auth errors, network issues — all just mean "no progress to show"
        if (error.name !== 'CanceledError') {
          console.debug("[InteractiveRoadmap] Progress fetch skipped:", error.message);
        }
      }
    };

    fetchProgress();

    return () => {
      controller.abort();
    };
  }, [resolvedEnrollmentId]);

  // --- GROUPING LOGIC ---
  const groupedRoadmap = useMemo(() => {
    if (!roadmap?.domains) return {};
    const groups = { 'Core Fundamentals': [], 'Uncategorized': [] };

    roadmap.domains.forEach(domain => {
      if (domain.id.includes('fundamentals')) {
        groups['Core Fundamentals'].push({ ...domain, displayName: domain.name });
        return;
      }
      if (domain.category) {
        if (!groups[domain.category]) groups[domain.category] = [];
        groups[domain.category].push({ ...domain, displayName: domain.tool || domain.name });
        return;
      }
      if (domain.name.includes(':')) {
        const [category, tool] = domain.name.split(':').map(s => s.trim());
        if (!groups[category]) groups[category] = [];
        groups[category].push({ ...domain, displayName: tool });
      } else {
        groups['Uncategorized'].push({ ...domain, displayName: domain.name });
      }
    });

    if (groups['Uncategorized'].length === 0) delete groups['Uncategorized'];
    if (groups['Core Fundamentals'].length === 0) delete groups['Core Fundamentals'];
    return groups;
  }, [roadmap]);

  const getModuleTitle = useCallback((topic) => {
    if (topic?.moduleTitle) return topic.moduleTitle;
    if (typeof topic?.description === 'string') {
      const match = topic.description.match(/^Module:\s*([^•]+)\s*•/i);
      if (match?.[1]) return match[1].trim();
    }
    return 'Module';
  }, []);

  const groupTopicsByModule = useCallback((topics = []) => {
    const map = new Map();
    topics.forEach((topic) => {
      const title = getModuleTitle(topic);
      if (!map.has(title)) map.set(title, []);
      map.get(title).push(topic);
    });
    return Array.from(map.entries()).map(([title, items]) => ({
      id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      title,
      topics: items
    }));
  }, [getModuleTitle]);

  // --- 2. LOGIC: Helper to generate consistent IDs ---
  const getUnitId = useCallback((topicId, index) => `${topicId}-unit-${index}`, []);

  // --- 3. LOGIC: Locking System ---
  // Flatten all units to determine linear order
  const allUnitsLinear = useMemo(() => {
    const units = [];
    if (!roadmap?.domains) return [];

    // Iterate in the exact order they are rendered
    // Note: This needs to match the rendering order of Object.entries(groupedRoadmap)
    // For simplicity, we assume linear order from domains array here, 
    // but strictly you should follow the grouped order if that's how user sees it.
    roadmap.domains.forEach(domain => {
      domain.topics.forEach(topic => {
        topic.units.forEach((unit, idx) => {
          units.push({
            id: getUnitId(topic.id, idx),
            title: unit.title,
            topicId: topic.id
          });
        });
      });
    });
    return units;
  }, [roadmap, getUnitId]);

  const isUnitLocked = useCallback((unitId) => {
    const currentIndex = allUnitsLinear.findIndex(u => u.id === unitId);
    if (currentIndex <= 0) return false; // First unit is always unlocked

    const prevUnitId = allUnitsLinear[currentIndex - 1].id;
    return !completedUnits.has(prevUnitId);
  }, [allUnitsLinear, completedUnits]);

  const findDomainById = useCallback((domainId) => {
    if (!domainId || !roadmap?.domains) return null;
    return roadmap.domains.find((domain) => domain.id === domainId) || null;
  }, [roadmap]);

  const handleDomainNavigation = useCallback((domainId, options = undefined) => {
    if (!domainId) {
      navigate(buildBaseRoadmapPath(), options);
      return;
    }
    navigate(buildDomainPath(domainId), options);
  }, [navigate, buildBaseRoadmapPath, buildDomainPath]);

  const handleCloseSidebar = useCallback(() => {
    setIsSidebarOpen(false);
    setSelectedUnit(null);
    if (activeDomainId) {
      handleDomainNavigation(activeDomainId);
    }
  }, [activeDomainId, handleDomainNavigation]);

  // --- HANDLERS ---

  // Sidebar Resize Logic (Kept same)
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
      if (e.key === 'Escape' && isSidebarOpen) {
        handleCloseSidebar();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen, handleCloseSidebar]);

  const ensureUnitContentLoaded = useCallback(async ({ unit, topic, domainId, unitId }) => {
    const cachedUnit = contentCache[unitId] || contentCache[unit.id] || contentCache[unit.title];
    const unitData = cachedUnit || unit;
    const hasDescription = Boolean(unitData.description && unitData.description.length > 0);
    const hasResources = hasResourceLinks(unitData);

    if (hasDescription && hasResources) {
      return;
    }

    if (!resolvedEnrollmentId) return;

    setLoadingContent(true);

    if (contentAbortControllerRef.current) {
      contentAbortControllerRef.current.abort();
    }
    contentAbortControllerRef.current = new AbortController();

    try {
      const response = await axios.post('/roadmap/content', {
        blueprintId: resolvedEnrollmentId,
        domainId,
        topicId: topic.id,
        unitId
      }, {
        signal: contentAbortControllerRef.current.signal
      });

      const result = response.data;
      setContentCache(prev => {
        const newCache = { ...prev };
        result.data.units.forEach(u => {
          const cacheKey = u.id || u.title;
          newCache[cacheKey] = u;
        });
        return newCache;
      });

    } catch (error) {
      if (error.name !== 'CanceledError') {
        console.error('Content Load Error:', error);
      }
    } finally {
      setLoadingContent(false);
    }
  }, [contentCache, resolvedEnrollmentId]);

  useEffect(() => {
    if (!activeDomainId) {
      return;
    }

    if (!roadmap?.domains?.length) {
      return;
    }

    if (!findDomainById(activeDomainId)) {
      handleDomainNavigation(null, { replace: true });
    }
  }, [activeDomainId, roadmap, findDomainById, handleDomainNavigation]);

  useEffect(() => {
    setSelectedUnit(null);
    setIsSidebarOpen(false);
  }, [activeDomainId]);

  const handleSetActiveDomainId = useCallback((nextDomainId) => {
    setActiveTopic(null);
    setSelectedUnit(null);
    setIsSidebarOpen(false);

    if (!nextDomainId) {
      handleDomainNavigation(null);
      return;
    }

    handleDomainNavigation(nextDomainId);
  }, [handleDomainNavigation]);

  // --- HANDLER: Navigate to next unit ---
  const handleGoToNextUnit = useCallback(() => {
    if (!selectedUnit || !roadmap?.domains?.length) return;
    const currentIdx = allUnitsLinear.findIndex(u => u.id === selectedUnit.id);
    if (currentIdx < 0 || currentIdx >= allUnitsLinear.length - 1) return;

    const nextUnitMeta = allUnitsLinear[currentIdx + 1];
    // Find the actual unit data from roadmap
    for (const domain of roadmap.domains) {
      for (const topic of domain.topics) {
        for (let i = 0; i < topic.units.length; i++) {
          if (getUnitId(topic.id, i) === nextUnitMeta.id) {
            // Expand the parent topic
            setActiveTopic(topic.id);
            // Simulate clicking the unit (without event)
            const unit = topic.units[i];
            const unitId = getUnitId(topic.id, i);
            const locked = isUnitLocked(unitId);
            setSelectedUnit({ ...unit, parentTopic: topic.name, id: unitId, isLocked: locked });
            setIsSidebarOpen(true);
            void ensureUnitContentLoaded({
              unit,
              topic,
              domainId: domain.id,
              unitId
            });
            return;
          }
        }
      }
    }
  }, [allUnitsLinear, selectedUnit, roadmap, getUnitId, isUnitLocked, ensureUnitContentLoaded]);

  // --- HANDLER: Unenroll from Roadmap ---
  const handleUnenrollClick = useCallback(async () => {
    if (!resolvedEnrollmentId) return;
    if (window.confirm("Are you sure you want to unenroll from this roadmap? All progress will be lost permanently.")) {
      try {
        await dispatch(deleteCareerRoadmap(resolvedEnrollmentId)).unwrap();
        navigate('/career/roadmaps', { replace: true });
      } catch (err) {
        alert(err || "Failed to unenroll.");
      }
    }
  }, [resolvedEnrollmentId, dispatch, navigate]);

  // --- HANDLER: Reset with confirmation ---
  const handleResetClick = useCallback(() => {
    if (activeDomainId) {
      const domain = roadmap?.domains?.find(d => d.id === activeDomainId);
      setResetText(`Reset progress for ${domain?.displayName || domain?.name || domain?.tool || 'this domain'}?`);
    } else {
      setResetText("Reset All Progress?");
    }
    setShowResetConfirm(true);
  }, [activeDomainId, roadmap]);

  const handleResetConfirm = useCallback(async () => {
    setShowResetConfirm(false);

    if (!resolvedEnrollmentId) {
      return;
    }

    try {
      if (activeDomainId) {
        // Find units for this specific domain
        const domain = roadmap?.domains?.find(d => d.id === activeDomainId);
        const domainUnitIds = [];
        if (domain?.topics) {
          domain.topics.forEach(topic => {
            topic.units?.forEach((_, idx) => {
              domainUnitIds.push(getUnitId(topic.id, idx));
            });
          });
        }

        await axios.patch(`/roadmap/enrollment/${resolvedEnrollmentId}/progress`, {
          removeUnitIds: domainUnitIds
        });
        console.log('✅ Domain progress reset on server');

        setCompletedUnits(prev => {
          const next = new Set(prev);
          domainUnitIds.forEach(id => next.delete(id));
          return next;
        });
        
        // Navigate back to domains view after domain reset (optional, based on review)
        handleDomainNavigation(null);
      } else {
        await axios.patch(`/roadmap/enrollment/${resolvedEnrollmentId}/progress`, {
          resetAll: true
        });
        console.log('✅ Full progress reset on server');

        // Clear local progress state
        setCompletedUnits(new Set());
        navigate('/career-roadmap');
      }
    } catch (err) {
      console.error('Failed to reset progress on server:', err);
    }

    setActiveTopic(null);
    setSelectedUnit(null);
    setIsSidebarOpen(false);
    setContentCache({});
    setResetInput(""); // Guarantee reset input clearing
    
    if (!activeDomainId && onReset) {
      onReset();
    }
  }, [resolvedEnrollmentId, activeDomainId, roadmap, getUnitId, onReset, navigate, handleDomainNavigation]);

  const handleUnitClick = useCallback(async (unit, topic, domainId, unitIndex, e) => {
    e.stopPropagation();

    const unitId = getUnitId(topic.id, unitIndex);
    const locked = isUnitLocked(unitId);

    setSelectedUnit({ ...unit, parentTopic: topic.name, id: unitId, isLocked: locked });
    setIsSidebarOpen(true);

    await ensureUnitContentLoaded({
      unit,
      topic,
      domainId,
      unitId
    });
  }, [getUnitId, isUnitLocked, ensureUnitContentLoaded]);

  // --- 4. PROGRESS HANDLER ---
  const handleToggleComplete = useCallback(async () => {
    if (!selectedUnit || isUpdating) return;
    if (!resolvedEnrollmentId) return;

    if (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id)) {
      alert("You must complete previous units first!");
      return;
    }

    const unitId = selectedUnit.id;
    const isNowComplete = !completedUnits.has(unitId);

    setIsUpdating(true);

    // 1. Optimistic Update
    setCompletedUnits(prev => {
      const next = new Set(prev);
      if (isNowComplete) next.add(unitId);
      else next.delete(unitId);
      return next;
    });

    try {
      // 2. API Call
      await axios.patch(`/roadmap/enrollment/${resolvedEnrollmentId}/progress`, {
        unitId: unitId,
        isCompleted: isNowComplete
      });

      // Update global cache so the list view is in sync
      dispatch(updateRoadmapProgressLocally({
        enrollmentId: resolvedEnrollmentId,
        unitId,
        isCompleted: isNowComplete
      }));

    } catch (error) {
      console.error("Progress update failed:", error);
      // Revert on failure
      setCompletedUnits(prev => {
        const next = new Set(prev);
        if (isNowComplete) next.delete(unitId);
        else next.add(unitId);
        return next;
      });
      alert("Failed to save progress. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  }, [selectedUnit, isUpdating, completedUnits, resolvedEnrollmentId, dispatch]);

  // Quick testing helper: mark all units in a topic as completed with one click.
  const handleQuickCompleteTopic = useCallback(async (topic, event) => {
    event.stopPropagation();

    if (!topic || !resolvedEnrollmentId || quickCompletingTopicId) {
      return;
    }

    const topicUnitIds = (topic.units || []).map((_, idx) => getUnitId(topic.id, idx));
    const pendingUnitIds = topicUnitIds.filter((id) => !completedUnits.has(id));

    if (pendingUnitIds.length === 0) {
      return;
    }

    setQuickCompletingTopicId(topic.id);

    // Optimistic local progress for fast testing UX.
    setCompletedUnits((prev) => {
      const next = new Set(prev);
      pendingUnitIds.forEach((unitId) => next.add(unitId));
      return next;
    });

    try {
      await Promise.all(
        pendingUnitIds.map((unitId) =>
          axios.patch(`/roadmap/enrollment/${resolvedEnrollmentId}/progress`, {
            unitId,
            isCompleted: true
          })
        )
      );

      pendingUnitIds.forEach((unitId) => {
        dispatch(updateRoadmapProgressLocally({
          enrollmentId: resolvedEnrollmentId,
          unitId,
          isCompleted: true
        }));
      });
    } catch (error) {
      console.error('[InteractiveRoadmap] Topic quick-complete failed:', error);

      // Roll back optimistic update on failure.
      setCompletedUnits((prev) => {
        const next = new Set(prev);
        pendingUnitIds.forEach((unitId) => next.delete(unitId));
        return next;
      });

      alert('Failed to quick-complete topic. Please try again.');
    } finally {
      setQuickCompletingTopicId(null);
    }
  }, [resolvedEnrollmentId, quickCompletingTopicId, getUnitId, completedUnits, dispatch]);

  // Helper to merge prop data with cache data
  const getUnitData = (unit) => {
    return contentCache[unit.id] || contentCache[unit.title] || unit;
  };

  // Stats Logic - Memoized to prevent recalculation on every progress toggle
  const { totalModules, totalHours } = useMemo(() => {
    if (!roadmap?.domains) return { totalModules: 0, totalHours: 0 };

    const modules = roadmap.domains.reduce(
      (sum, d) => sum + groupTopicsByModule(d.topics).length, 0
    );

    const hours = roadmap.domains.reduce(
      (sum, d) => sum + d.topics.reduce((s, t) => s + (t.estimatedHours || 0), 0), 0
    );

    return { totalModules: modules, totalHours: hours };
  }, [roadmap, groupTopicsByModule]);

  const totalUnits = allUnitsLinear.length;
  const calculatePercent = (done, total) => {
    if (total <= 0) return 0;
    return done >= total ? 100 : Math.floor((done / total) * 100);
  };
  const progressPercent = calculatePercent(completedUnits.size, totalUnits);

  // --- HELPER: Domain progress ---
  const getDomainProgress = (domain) => {
    let total = 0, done = 0;
    domain.topics.forEach(topic => {
      topic.units.forEach((_, idx) => {
        total++;
        if (completedUnits.has(getUnitId(topic.id, idx))) done++;
      });
    });
    return { total, done, percent: calculatePercent(done, total) };
  };

  // --- HELPER: Topic progress ---
  const getTopicProgress = (topic) => {
    let total = 0, done = 0;
    topic.units.forEach((_, idx) => {
      total++;
      if (completedUnits.has(getUnitId(topic.id, idx))) done++;
    });
    return { total, done, percent: calculatePercent(done, total) };
  };

  // Color palette for categories (Clean, professional, solid colors)
  const categoryColors = [
    { 
      name: 'indigo', accent: 'bg-indigo-600', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-100', icon: 'text-indigo-600',
      textDark: 'text-indigo-900', textMedium: 'text-indigo-600', borderActive: 'border-indigo-200', borderHeavy: 'border-indigo-600', ring: 'ring-indigo-100',
      stroke: 'stroke-indigo-500', progressFill: 'bg-indigo-500',
      hoverText: 'group-hover:text-indigo-700', hoverTextUnit: 'group-hover/unit:text-indigo-600', hoverBgUnit: 'group-hover/unit:bg-indigo-50', hoverBorderUnit: 'group-hover/unit:border-indigo-200', bgSoft: 'bg-indigo-50/50'
    },
    { 
      name: 'violet', accent: 'bg-violet-600', bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-100', icon: 'text-violet-600',
      textDark: 'text-violet-900', textMedium: 'text-violet-600', borderActive: 'border-violet-200', borderHeavy: 'border-violet-600', ring: 'ring-violet-100',
      stroke: 'stroke-violet-500', progressFill: 'bg-violet-500',
      hoverText: 'group-hover:text-violet-700', hoverTextUnit: 'group-hover/unit:text-violet-600', hoverBgUnit: 'group-hover/unit:bg-violet-50', hoverBorderUnit: 'group-hover/unit:border-violet-200', bgSoft: 'bg-violet-50/50'
    },
    { 
      name: 'emerald', accent: 'bg-emerald-600', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-100', icon: 'text-emerald-600',
      textDark: 'text-emerald-900', textMedium: 'text-emerald-600', borderActive: 'border-emerald-200', borderHeavy: 'border-emerald-600', ring: 'ring-emerald-100',
      stroke: 'stroke-emerald-500', progressFill: 'bg-emerald-500',
      hoverText: 'group-hover:text-emerald-700', hoverTextUnit: 'group-hover/unit:text-emerald-600', hoverBgUnit: 'group-hover/unit:bg-emerald-50', hoverBorderUnit: 'group-hover/unit:border-emerald-200', bgSoft: 'bg-emerald-50/50'
    },
    { 
      name: 'amber', accent: 'bg-amber-500', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-100', icon: 'text-amber-600',
      textDark: 'text-amber-900', textMedium: 'text-amber-600', borderActive: 'border-amber-200', borderHeavy: 'border-amber-500', ring: 'ring-amber-100',
      stroke: 'stroke-amber-500', progressFill: 'bg-amber-500',
      hoverText: 'group-hover:text-amber-700', hoverTextUnit: 'group-hover/unit:text-amber-600', hoverBgUnit: 'group-hover/unit:bg-amber-50', hoverBorderUnit: 'group-hover/unit:border-amber-200', bgSoft: 'bg-amber-50/50'
    },
    { 
      name: 'rose', accent: 'bg-rose-500', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-100', icon: 'text-rose-600',
      textDark: 'text-rose-900', textMedium: 'text-rose-600', borderActive: 'border-rose-200', borderHeavy: 'border-rose-500', ring: 'ring-rose-100',
      stroke: 'stroke-rose-500', progressFill: 'bg-rose-500',
      hoverText: 'group-hover:text-rose-700', hoverTextUnit: 'group-hover/unit:text-rose-600', hoverBgUnit: 'group-hover/unit:bg-rose-50', hoverBorderUnit: 'group-hover/unit:border-rose-200', bgSoft: 'bg-rose-50/50'
    },
  ];

  // Find active domain data for dynamic theming
  let activeDomainData = null;
  let activeCategoryColors = categoryColors[0]; // default to indigo
  let categoryName = "";
  
  if (activeDomainId) {
    Object.entries(groupedRoadmap).forEach(([catName, domains], catIdx) => {
      const found = domains.find(d => d.id === activeDomainId);
      if (found) {
        activeDomainData = found;
        activeCategoryColors = categoryColors[catIdx % categoryColors.length];
        categoryName = catName;
      }
    });
  }

  const isDomainView = Boolean(activeDomainId && activeDomainData);
  const domainProg = isDomainView ? getDomainProgress(activeDomainData) : null;
  const currentProgressPercent = isDomainView ? domainProg.percent : progressPercent;
  
  const ringRadius = isDomainView ? 32 : 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (currentProgressPercent / 100) * ringCircumference;

  // Derive gradient styles from the active category
  const themeGradients = {
    'indigo': 'from-indigo-600/20 to-violet-600/20',
    'violet': 'from-violet-600/20 to-fuchsia-600/20',
    'emerald': 'from-emerald-600/20 to-teal-600/20',
    'amber': 'from-amber-500/20 to-orange-500/20',
    'rose': 'from-rose-500/20 to-pink-500/20'
  };
  const gradientClass = themeGradients[activeCategoryColors.name] || themeGradients['indigo'];

  const handleSidebarVisibilityChange = useCallback((nextOpen) => {
    if (nextOpen) {
      setIsSidebarOpen(true);
      return;
    }
    handleCloseSidebar();
  }, [handleCloseSidebar]);

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-slate-50 lg:h-screen">

      {/* MAIN CONTENT AREA */}
      <div className="roadmap-scroll-area h-full flex-1 overflow-y-auto pt-20 transition-all duration-300 lg:pt-0">
        <div className="mx-auto max-w-6xl px-4 pb-24 pt-4 lg:py-10">

          {/* ═══════════════ HERO HEADER ═══════════════ */}
          <div className={`relative overflow-hidden border bg-white shadow-sm transition-all duration-500 ease-in-out ${isDomainView ? `${activeCategoryColors.borderActive} mb-10 rounded-3xl p-7 md:p-10` : 'mb-10 rounded-[2rem] border-slate-200 p-6 lg:p-10'}`}>
            
             {/* Decorative background blurs inside header */}
             <div className={`pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br ${gradientClass} opacity-45 blur-3xl`} />
             <div className={`pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-gradient-to-br ${gradientClass} opacity-25 blur-3xl`} />

             {/* Action Buttons (Top Right Absolute) */}
             <div className="absolute right-2 top-2 z-20 lg:right-4 lg:top-4" ref={headerMenuRef}>
               <button 
                 onClick={() => setIsHeaderMenuOpen(!isHeaderMenuOpen)} 
                 className="flex items-center justify-center rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                 aria-label="More options"
               >
                 <MoreVertical className="w-6 h-6" />
               </button>

               {isHeaderMenuOpen && (
                 <div className="animate-fadeIn absolute right-0 z-50 mt-2 w-52 origin-top-right overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-xl">
                   <button 
                     onClick={() => {
                       setIsHeaderMenuOpen(false);
                       handleResetClick();
                     }} 
                     className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-indigo-600"
                   >
                     <RotateCcw className="w-4 h-4 opacity-70" />
                     Reset Progress
                   </button>
                   
                   {!isDomainView && (
                     <button 
                       onClick={() => {
                         setIsHeaderMenuOpen(false);
                         handleUnenrollClick();
                       }} 
                       className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                     >
                       <Trash2 className="w-4 h-4 opacity-70" />
                       Unenroll
                     </button>
                   )}
                 </div>
               )}
             </div>

             <div className={`flex-1 relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6`}>
                
                <div className="flex-1 pr-12 lg:pr-16">
                  {!isDomainView ? (
                    <div className={`mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-widest shadow-sm ${activeCategoryColors.bg} ${activeCategoryColors.border} ${activeCategoryColors.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full bg-current`}></span>
                      Career Roadmap
                    </div>
                  ) : (
                    <p className={`text-[10px] uppercase tracking-[0.2em] ${activeCategoryColors.textMedium} font-semibold mb-1.5 animate-fadeIn`}>{roadmap.career}</p>
                  )}
                  
                  <h1 className={`font-extrabold tracking-tight text-slate-900 transition-all duration-300 ${isDomainView ? 'mb-1.5 text-2xl lg:text-4xl' : 'mb-3 text-3xl leading-[1.1] sm:text-4xl md:text-5xl lg:text-6xl capitalize'}`}>
                    {isDomainView ? activeDomainData.displayName : roadmap.career}
                  </h1>
                  
                  <p className={`font-semibold uppercase tracking-tight opacity-90 ${activeCategoryColors.text} ${isDomainView ? 'text-xs md:text-sm' : 'text-sm md:text-base'}`}>
                    {isDomainView 
                      ? `${groupTopicsByModule(activeDomainData.topics).length} modules · ${activeDomainData.topics.length} topics · ${domainProg.done} of ${domainProg.total} lessons completed`
                      : `${totalModules} modules · ${totalUnits} lessons · ~${(totalHours / 240) < 1 
                          ? `${Math.round((totalHours / 240) * 4)} weeks est.`
                          : `${Math.floor(totalHours / 240)} months est.` // Changed here to floor the integer
                        }`}
                  </p>

                  {/* Stat pills (only when not active domain) */}
                  {!isDomainView && (
                    <div className="animate-fadeIn mt-6 flex flex-wrap gap-3">
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/90 px-3.5 py-1.5 shadow-sm">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span className="text-slate-700 text-sm font-medium">{completedUnits.size} completed</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/90 px-3.5 py-1.5 shadow-sm">
                        <Activity className="w-4 h-4 text-emerald-500" />
                        <span className="text-slate-700 text-sm font-medium">{totalUnits - completedUnits.size} remaining</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/90 px-3.5 py-1.5 shadow-sm">
                        <Clock className="w-4 h-4 text-blue-500" />
                        <span className="text-slate-700 text-sm font-medium">
                          {(totalHours / 240) < 1
                            ? `${Math.floor((totalHours / 240) * 4)} weeks est.`
                            : `${Math.floor(totalHours / 240)} months est.`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline SVG Progress / Line Progress (Both Main & Domain) */}
                <div className={`relative z-10 flex w-full shrink-0 flex-col items-center justify-center transition-all duration-500 md:w-auto ${isDomainView ? 'mt-0 lg:pr-2' : 'mt-4 md:mt-0 md:pl-8'}`}>
                  {isDomainView ? (
                    <div className="animate-fadeIn flex w-full flex-col gap-4 rounded-2xl border border-slate-200/70 bg-white/90 px-5 py-4 shadow-sm backdrop-blur-md sm:w-auto sm:flex-row sm:items-center sm:py-3">
                      
                      {/* Mobile Horizontal Progress Bar */}
                      <div className="flex w-full flex-col gap-2 sm:hidden">
                        <div className="flex justify-between items-end">
                           <p className={`text-[10px] uppercase tracking-widest font-bold ${activeCategoryColors.textMedium} opacity-80`}>Progress</p>
                           <p className={`text-sm font-extrabold ${currentProgressPercent === 100 ? 'text-emerald-600' : 'text-slate-900'}`}>{currentProgressPercent}%</p>
                        </div>
                        <div className="h-2 w-full bg-slate-200/50 rounded-full overflow-hidden border border-slate-200/50">
                           <div className={`h-full ${activeCategoryColors.progressFill} transition-all duration-700 ease-out rounded-full`} style={{ width: `${currentProgressPercent}%` }} />
                        </div>
                      </div>

                      {/* Desktop Circular Progress */}
                      <div className="hidden text-right sm:block">
                        <p className={`text-base font-extrabold ${currentProgressPercent === 100 ? 'text-emerald-600' : 'text-slate-900'}`}>{currentProgressPercent}%</p>
                        <p className={`text-[10px] uppercase tracking-widest font-bold ${activeCategoryColors.textMedium} opacity-80`}>Progress</p>
                      </div>
                      <div className="relative hidden h-14 w-14 flex-shrink-0 sm:block">
                        <svg className="w-14 h-14 -rotate-90 drop-shadow-sm" viewBox="0 0 40 40">
                          <circle cx="20" cy="20" r="16" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                          <circle
                            cx="20" cy="20" r="16" fill="none"
                            className={currentProgressPercent === 100 ? 'stroke-emerald-500' : activeCategoryColors.stroke}
                            strokeWidth="4" strokeLinecap="round"
                            strokeDasharray={2 * Math.PI * 16}
                            strokeDashoffset={2 * Math.PI * 16 - (currentProgressPercent / 100) * 2 * Math.PI * 16}
                            style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
                          />
                        </svg>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Horizontal Progress Bar (Main View) */}
                      <div className="animate-fadeIn mt-2 flex w-full flex-col gap-2 rounded-xl border border-slate-200/60 bg-white/90 p-4 shadow-sm backdrop-blur-md sm:hidden">
                        <div className="flex justify-between items-end">
                           <p className="text-[10px] uppercase tracking-widest font-bold text-slate-500 opacity-80">Overall Progress</p>
                           <p className={`text-sm font-extrabold ${currentProgressPercent === 100 ? 'text-emerald-600' : 'text-slate-900'}`}>{currentProgressPercent}%</p>
                        </div>
                        <div className="h-2 w-full bg-slate-200/50 rounded-full overflow-hidden border border-slate-200/50">
                           <div className={`h-full ${activeCategoryColors.progressFill} transition-all duration-700 ease-out rounded-full`} style={{ width: `${currentProgressPercent}%` }} />
                        </div>
                      </div>

                      {/* Desktop Circular Progress (Main View) */}
                      <div className="hidden sm:flex flex-col items-center justify-center">
                        <div className="relative" style={{ width: '96px', height: '96px' }}>
                          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="#f1f5f9" strokeWidth="6" />
                            <circle
                              cx="50" cy="50" r={ringRadius} fill="none"
                              stroke="currentColor" strokeWidth="6" strokeLinecap="round"
                              strokeDasharray={ringCircumference} strokeDashoffset={ringOffset}
                              className={`${activeCategoryColors.textMedium} transition-all duration-1000 ease-out`}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className={`font-bold text-slate-800 text-xl md:text-2xl`}>{currentProgressPercent}%</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-3">Completed</span>
                      </div>
                    </>
                  )}
                </div>
             </div>

             {/* Bottom progress bar for active domain */}
             {isDomainView && (
               <div className="absolute bottom-0 left-0 z-10 w-full">
                 <div className="h-1 bg-slate-100 w-full">
                   <div className={`h-full ${activeCategoryColors.progressFill} transition-all duration-700 ease-out`} style={{ width: `${currentProgressPercent}%` }} />
                 </div>
               </div>
             )}
          </div>

          {/* ═══════════════ ROADMAP CONTENT ═══════════════ */}
          <div className="space-y-10 transition-all duration-300">
            {!isDomainView ? (
              <RoadmapDomainList
                groupedRoadmap={groupedRoadmap}
                categoryColors={categoryColors}
                getDomainProgress={getDomainProgress}
                groupTopicsByModule={groupTopicsByModule}
                setActiveDomainId={handleSetActiveDomainId}
                completedUnits={completedUnits}
              />
            ) : (
              <RoadmapDomainDetail
                activeDomainData={activeDomainData}
                categoryName={categoryName}
                activeCategoryColors={activeCategoryColors}
                domainProg={activeDomainData ? getDomainProgress(activeDomainData) : { total: 0, done: 0, percent: 0 }}
                groupTopicsByModule={groupTopicsByModule}
                getTopicProgress={getTopicProgress}
                completedUnits={completedUnits}
                isUnitLocked={isUnitLocked}
                getUnitId={getUnitId}
                selectedUnit={selectedUnit}
                activeTopic={activeTopic}
                setActiveTopic={setActiveTopic}
                handleUnitClick={handleUnitClick}
                handleToggleComplete={handleToggleComplete}
                handleQuickCompleteTopic={handleQuickCompleteTopic}
                quickCompletingTopicId={quickCompletingTopicId}
                isUpdating={isUpdating}
                handleGoToNextUnit={handleGoToNextUnit}
                allUnitsLinear={allUnitsLinear}
                loadingContent={loadingContent}
                getUnitData={getUnitData}
                hasResourceLinks={hasResourceLinks}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={handleSidebarVisibilityChange}
                sidebarWidth={sidebarWidth}
                isResizing={isResizing}
                handleMouseDown={handleMouseDown}
                handleDoubleClick={handleDoubleClick}
                setActiveDomainId={handleSetActiveDomainId}
              />
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════ RESET CONFIRMATION DIALOG ═══════════════ */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setShowResetConfirm(false); setResetInput(""); }} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4 animate-fadeIn">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{resetText || 'Reset Progress?'}</h3>
                <p className="text-sm text-gray-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              All selected completed units and progress will be permanently removed. You'll start these from the beginning.
            </p>
            {!activeDomainId && (
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Type <strong>RESET</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={resetInput}
                  onChange={(e) => setResetInput(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                  placeholder="RESET"
                />
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                onClick={() => { setShowResetConfirm(false); setResetInput(""); }}
                className="flex-1 py-2.5 text-sm font-medium text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleResetConfirm}
                disabled={!activeDomainId && resetInput !== 'RESET'}
                className={`flex-1 py-2.5 text-sm font-semibold text-white rounded-xl transition-colors shadow-sm ${
                  (!activeDomainId && resetInput !== 'RESET')
                    ? 'bg-red-400 cursor-not-allowed'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                Yes, Reset
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; max-height: 0; }
          to { opacity: 1; max-height: 2000px; }
        }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
        .roadmap-units-animate { animation: fadeIn 0.25s ease-out; }
        .roadmap-category-animate { animation: fadeIn 0.4s ease-out both; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        
        /* Hidden by default, visible on hover for main roadmap area */
        .roadmap-scroll-area {
          scrollbar-width: thin;
          scrollbar-color: transparent transparent;
          transition: scrollbar-color 0.3s ease;
        }
        .roadmap-scroll-area::-webkit-scrollbar {
          width: 6px;
          background-color: transparent;
        }
        .roadmap-scroll-area::-webkit-scrollbar-thumb {
          background-color: transparent;
          border-radius: 10px;
        }
        .roadmap-scroll-area:hover {
          scrollbar-color: #cbd5e1 transparent;
        }
        .roadmap-scroll-area:hover::-webkit-scrollbar-thumb {
          background-color: #cbd5e1;
        }
      `}</style>
    </div>
  );
};

export const InteractiveRoadmapSkeleton = () => (
  <div className="h-[100dvh] lg:h-screen w-full bg-slate-50 flex relative overflow-hidden">
    {/* MAIN CONTENT AREA SKELETON */}
    <div className="flex-1 h-full overflow-y-auto pt-20 lg:pt-0">
      <div className="max-w-5xl mx-auto px-4 py-8 lg:py-6 pb-24">
        
        {/* HERO HEADER SKELETON */}
        <div className="relative bg-white border border-slate-200 overflow-hidden shadow-sm p-8 mb-10 rounded-2xl block min-h-[220px]">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0"></div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-8 h-full">
            <div className="flex-1 w-full space-y-4">
              <div className="h-3 md:h-4 w-32 bg-slate-200/60 rounded-md"></div>
              <div className="h-8 md:h-10 w-2/3 bg-slate-200/70 rounded-lg"></div>
              <div className="h-4 w-48 bg-slate-200/50 rounded-md"></div>
              <div className="flex flex-wrap gap-3 mt-8">
                 {[1, 2, 3].map(i => (
                    <div key={i} className="h-8 w-28 bg-slate-100 rounded-lg border border-slate-200/50 block"></div>
                 ))}
              </div>
            </div>
            {/* SVG Progress Ring Skeleton */}
            <div className="w-[112px] h-[112px] rounded-full border-8 border-slate-100 bg-slate-50 relative overflow-hidden flex items-center justify-center shrink-0">
               <div className="h-8 w-12 bg-slate-200/60 rounded-md block"></div>
            </div>
          </div>
        </div>

        {/* DOMAINS LIST SKELETON */}
        <div className="space-y-6">
          {[1].map((domainIndex) => (
            <div key={`domain-skeleton-${domainIndex}`} className="mb-12 last:mb-0">
              {/* Domain Header Skeleton */}
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm relative overflow-hidden shrink-0">
                   <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/60 to-transparent"></div>
                </div>
                <div className="flex-1">
                   <div className="h-6 md:h-7 w-48 bg-slate-200/60 rounded-md relative overflow-hidden block mb-2">
                       <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent"></div>
                   </div>
                   <div className="h-4 w-64 bg-slate-100/80 rounded-md relative overflow-hidden block">
                       <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent"></div>
                   </div>
                </div>
              </div>

              {/* Topics Grid Skeleton */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5">
                {[1, 2, 3, 4].map((topicIndex) => (
                  <div key={`topic-skeleton-${domainIndex}-${topicIndex}`} className="relative bg-white border border-slate-200 rounded-xl p-5 shadow-sm overflow-hidden block min-h-[140px]">
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0"></div>
                    <div className="relative z-10 flex flex-col h-full space-y-4 pt-1">
                      <div className="h-5 w-1/2 bg-slate-100 rounded-md block"></div>
                      <div className="h-10 w-full bg-slate-50 border border-slate-100 rounded-lg block flex items-center px-3 gap-3">
                         <div className="w-4 h-4 bg-slate-200 rounded-full shrink-0"></div>
                         <div className="h-3 w-3/4 bg-slate-200/50 rounded block"></div>
                      </div>
                      <div className="h-10 w-full bg-slate-50 border border-slate-100 rounded-lg block flex items-center px-3 gap-3">
                         <div className="w-4 h-4 bg-slate-200/50 rounded-full shrink-0"></div>
                         <div className="h-3 w-1/2 bg-slate-200/50 rounded block"></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export default InteractiveRoadmap;