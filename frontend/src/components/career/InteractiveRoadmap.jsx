import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Lock, CheckCircle, ChevronRight, ChevronDown, Clock, BookOpen,
  Play, Award, RotateCcw, Sparkles, TrendingUp,
  Activity, Layers, X, FileText, Code, Lightbulb, Loader2, GripVertical, Unlock,
  ArrowRight, AlertTriangle, Navigation,PanelRightClose 
} from 'lucide-react';
import axios from '../../api/axios';
import { useDispatch } from 'react-redux';
import { updateRoadmapProgressLocally } from '../../store/slices/careerRoadmapSlice';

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
  const [activeTopic, setActiveTopic] = useState(null);
  const [activeDomainId, setActiveDomainId] = useState(null);
  const [showJumpMenu, setShowJumpMenu] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const dispatch = useDispatch();

  // Progress State
  const [completedUnits, setCompletedUnits] = useState(new Set()); // Stores IDs: "topicID-unit-0"
  const [isUpdating, setIsUpdating] = useState(false);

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
        if (!blueprintId) return;
        const response = await axios.get(`/roadmap/enrollment/${blueprintId}`, {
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
  }, [blueprintId]);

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
      if (e.key === 'Escape' && isSidebarOpen) setIsSidebarOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);


  const handleTopicClick = useCallback((topicId) => {
    setActiveTopic(prev => prev === topicId ? null : topicId);
  }, []);

  // --- HANDLER: Navigate to next unit ---
  const handleGoToNextUnit = useCallback(() => {
    if (!selectedUnit) return;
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
            // Fetch content if not cached
            const cachedUnit = contentCache[unitId] || contentCache[unit.id] || contentCache[unit.title];
            const unitData = cachedUnit || unit;
            const hasDescription = Boolean(unitData.description && unitData.description.length > 0);
            const hasResources = hasResourceLinks(unitData);

            if (!(hasDescription && hasResources)) {
              setLoadingContent(true);

              if (contentAbortControllerRef.current) {
                contentAbortControllerRef.current.abort();
              }
              contentAbortControllerRef.current = new AbortController();

              axios.post('/roadmap/content', {
                blueprintId: blueprintId,
                domainId: domain.id,
                topicId: topic.id,
                unitId
              }, {
                signal: contentAbortControllerRef.current.signal
              }).then(response => {
                const result = response.data;
                setContentCache(prev => {
                  const newCache = { ...prev };
                  result.data.units.forEach(u => {
                    const cacheKey = u.id || u.title;
                    newCache[cacheKey] = u;
                  });
                  return newCache;
                });
              }).catch(err => {
                if (err.name !== 'CanceledError') {
                  console.error('Content Load Error:', err);
                }
              }).finally(() => setLoadingContent(false));
            }
            return;
          }
        }
      }
    }
  }, [allUnitsLinear, selectedUnit, roadmap.domains, getUnitId, isUnitLocked, contentCache, blueprintId]);

  // --- HANDLER: Reset with confirmation ---
  const handleResetClick = useCallback(() => {
    setShowResetConfirm(true);
  }, []);

  const handleResetConfirm = useCallback(async () => {
    setShowResetConfirm(false);

    // Call backend to clear progress in database
    try {
      await axios.patch(`/roadmap/enrollment/${blueprintId}/progress`, {
        resetAll: true
      });
      console.log('✅ Progress reset on server');
    } catch (err) {
      console.error('Failed to reset progress on server:', err);
    }

    // Clear local progress state
    setCompletedUnits(new Set());
    setActiveTopic(null);
    setSelectedUnit(null);
    setIsSidebarOpen(false);
    setContentCache({});
    if (onReset) onReset();
  }, [blueprintId, onReset]);

  const handleUnitClick = useCallback(async (unit, topic, domainId, unitIndex, e) => {
    e.stopPropagation();

    const unitId = getUnitId(topic.id, unitIndex);
    const locked = isUnitLocked(unitId);

    setSelectedUnit({ ...unit, parentTopic: topic.name, id: unitId, isLocked: locked });
    setIsSidebarOpen(true);

    // Check Cache
    const cachedUnit = contentCache[unitId] || contentCache[unit.id] || contentCache[unit.title];
    const unitData = cachedUnit || unit;
    const hasDescription = Boolean(unitData.description && unitData.description.length > 0);
    const hasResources = hasResourceLinks(unitData);

    if (hasDescription && hasResources) {
      return;
    }

    // Fetch Content
    setLoadingContent(true);

    if (contentAbortControllerRef.current) {
      contentAbortControllerRef.current.abort();
    }
    contentAbortControllerRef.current = new AbortController();

    try {
      const response = await axios.post('/roadmap/content', {
        blueprintId: blueprintId,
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
        console.error("Content Load Error:", error);
      }
    } finally {
      setLoadingContent(false);
    }
  }, [getUnitId, isUnitLocked, contentCache, blueprintId]);

  // --- 4. PROGRESS HANDLER ---
  const handleToggleComplete = useCallback(async () => {
    if (!selectedUnit || isUpdating) return;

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
      await axios.patch(`/roadmap/enrollment/${blueprintId}/progress`, {
        unitId: unitId,
        isCompleted: isNowComplete
      });

      // Update global cache so the list view is in sync
      dispatch(updateRoadmapProgressLocally({
        enrollmentId: blueprintId,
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
  }, [selectedUnit, isUpdating, completedUnits, blueprintId, dispatch]);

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
  const progressPercent = totalUnits > 0 ? Math.round((completedUnits.size / totalUnits) * 100) : 0;

  // --- HELPER: Domain progress ---
  const getDomainProgress = (domain) => {
    let total = 0, done = 0;
    domain.topics.forEach(topic => {
      topic.units.forEach((_, idx) => {
        total++;
        if (completedUnits.has(getUnitId(topic.id, idx))) done++;
      });
    });
    return { total, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  // --- HELPER: Topic progress ---
  const getTopicProgress = (topic) => {
    let total = 0, done = 0;
    topic.units.forEach((_, idx) => {
      total++;
      if (completedUnits.has(getUnitId(topic.id, idx))) done++;
    });
    return { total, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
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

  const ringRadius = activeDomainId ? 32 : 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPercent / 100) * ringCircumference;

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

  // Derive gradient styles from the active category
  const themeGradients = {
    'indigo': 'from-indigo-600/20 to-violet-600/20',
    'violet': 'from-violet-600/20 to-fuchsia-600/20',
    'emerald': 'from-emerald-600/20 to-teal-600/20',
    'amber': 'from-amber-500/20 to-orange-500/20',
    'rose': 'from-rose-500/20 to-pink-500/20'
  };
  const gradientClass = themeGradients[activeCategoryColors.name] || themeGradients['indigo'];

  return (
    <div className="h-[100dvh] lg:h-screen w-full bg-slate-50 flex relative overflow-hidden">

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 transition-all duration-300 h-full overflow-y-auto roadmap-scroll-area pt-20 lg:pt-0">
        <div className="max-w-5xl mx-auto px-4 py-8 lg:py-12 pb-24">

          {/* ═══════════════ HERO HEADER ═══════════════ */}
          <div className={`relative bg-white border ${activeDomainId ? activeCategoryColors.borderActive : 'border-indigo-100'} overflow-hidden shadow-lg shadow-slate-200/50 transition-all duration-500 ease-in-out ${activeDomainId ? 'p-10 md:p-12 mb-12 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6' : 'p-6 lg:p-10 mb-10 rounded-3xl flex flex-col lg:flex-row lg:items-end justify-between gap-10'}`}>
            
             {/* Decorative background blurs inside header */}
             <div className={`absolute -top-32 -right-32 w-96 h-96 bg-gradient-to-br ${gradientClass} rounded-full blur-3xl opacity-50 pointer-events-none`}></div>
             <div className={`absolute -bottom-32 -left-32 w-96 h-96 bg-gradient-to-br ${gradientClass} rounded-full blur-3xl opacity-30 pointer-events-none`}></div>

             {/* Reset Button (Top Right Absolute) */}
             <button onClick={handleResetClick} className="absolute top-4 right-4 lg:top-6 lg:right-6 z-20 flex items-center justify-center gap-2 px-3 py-1.5 bg-white/50 hover:bg-white/80 backdrop-blur-md border border-slate-200/60 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-800 transition-all shadow-sm">
               <RotateCcw className="w-3.5 h-3.5" />
               <span className="hidden sm:inline">Reset</span>
             </button>

             <div className={`flex-1 relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6`}>
                
                <div className="flex-1 pr-12 lg:pr-24">
                  {!activeDomainId ? (
                    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${activeCategoryColors.bg} border ${activeCategoryColors.border} text-xs font-bold ${activeCategoryColors.text} uppercase tracking-widest shadow-sm mb-4`}>
                      <span className={`w-1.5 h-1.5 rounded-full bg-current`}></span>
                      Career Roadmap
                    </div>
                  ) : (
                    <p className={`text-[10px] uppercase tracking-[0.2em] ${activeCategoryColors.textMedium} font-semibold mb-1.5 animate-fadeIn`}>Career Roadmap</p>
                  )}
                  
                  <h1 className={`font-extrabold tracking-tight text-slate-900 transition-all duration-300 drop-shadow-sm ${activeDomainId ? 'text-2xl lg:text-4xl mb-1.5' : 'text-3xl sm:text-4xl md:text-5xl lg:text-6xl leading-[1.1] mb-3 capitalize bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900'}`}>
                    {roadmap.career}
                  </h1>
                  
                  <p className={`font-semibold tracking-tight uppercase ${activeCategoryColors.text} opacity-90 ${activeDomainId ? 'text-xs md:text-sm' : 'text-sm md:text-md'}`}>
                    {totalModules} modules · {totalUnits} lessons · ~{totalHours} hours
                  </p>

                  {/* Stat pills (only when not active domain) */}
                  {!activeDomainId && (
                    <div className="flex flex-wrap gap-3 mt-6 animate-fadeIn">
                      <div className="flex items-center gap-2 bg-white/80 backdrop-blur-sm rounded-lg px-3.5 py-1.5 border border-slate-200/60 shadow-sm">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span className="text-slate-700 text-sm font-medium">{completedUnits.size} completed</span>
                      </div>
                      <div className="flex items-center gap-2 bg-white/80 backdrop-blur-sm rounded-lg px-3.5 py-1.5 border border-slate-200/60 shadow-sm">
                        <Activity className="w-4 h-4 text-emerald-500" />
                        <span className="text-slate-700 text-sm font-medium">{totalUnits - completedUnits.size} remaining</span>
                      </div>
                      <div className="flex items-center gap-2 bg-white/80 backdrop-blur-sm rounded-lg px-3.5 py-1.5 border border-slate-200/60 shadow-sm">
                        <Clock className="w-4 h-4 text-blue-500" />
                        <span className="text-slate-700 text-sm font-medium">{totalHours}h est.</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline SVG Progress Ring (Both Main & Domain) */}
                <div className={`flex flex-col items-center justify-center transition-all duration-500 relative z-10 shrink-0 ${activeDomainId ? 'mt-0 pr-4' : 'mt-4 md:mt-0 md:pl-10 mr-4 lg:mr-8'}`}>
                  <div className="relative" style={{ width: activeDomainId ? '76px' : '96px', height: activeDomainId ? '76px' : '96px' }}>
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
                      <span className={`font-bold text-slate-800 ${activeDomainId ? 'text-sm' : 'text-xl md:text-2xl'}`}>{progressPercent}%</span>
                    </div>
                  </div>
                  {!activeDomainId && (
                     <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-3">Completed</span>
                  )}
                </div>
             </div>

             {/* Bottom progress bar for active domain */}
             {activeDomainId && (
               <div className="absolute bottom-0 left-0 w-full z-10">
                 <div className="h-1 bg-slate-100 w-full">
                   <div className={`h-full ${activeCategoryColors.progressFill} transition-all duration-700 ease-out`} style={{ width: `${progressPercent}%` }} />
                 </div>
               </div>
             )}
          </div>

          {/* ═══════════════ FLOATING JUMP-TO NAV ═══════════════ */}
          {!activeDomainId && (
          <div className="sticky top-4 z-30 flex justify-end mb-6 -mt-2">
            <div className="relative">
              <button
                onClick={() => setShowJumpMenu(!showJumpMenu)}
                className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition-all text-sm font-medium text-gray-700"
              >
                <Navigation className="w-3.5 h-3.5 text-gray-500" />
                Jump to
                <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${showJumpMenu ? 'rotate-180' : ''}`} />
              </button>

              {showJumpMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowJumpMenu(false)} />
                  <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl border border-slate-200 shadow-xl z-30 py-2 animate-fadeIn max-h-72 overflow-y-auto">
                    {Object.entries(groupedRoadmap).map(([catName, domains], idx) => {
                      const colors = categoryColors[idx % categoryColors.length];
                      const catId = `cat-${catName.replace(/\s+/g, '-').toLowerCase()}`;
                      return (
                        <button
                          key={catName}
                          onClick={() => {
                            setShowJumpMenu(false);
                            document.getElementById(catId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors text-left"
                        >
                          <div className={`w-2 h-2 rounded-full ${colors.accent} flex-shrink-0`} />
                          <div className="flex-1 min-w-0">
                            <span className="text-sm font-medium text-gray-800 block truncate">{catName}</span>
                            <span className="text-[10px] text-gray-500">{domains.length} {domains.length === 1 ? 'domain' : 'domains'}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
          )}

          {/* ═══════════════ ROADMAP CONTENT ═══════════════ */}
          <div className="space-y-10">
            {!activeDomainId ? (
              // FOLDER VIEW: Show all domains grouped by category
              Object.entries(groupedRoadmap).map(([categoryName, domains], catIdx) => {
                const colors = categoryColors[catIdx % categoryColors.length];
                const catId = `cat-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;
                return (
                  <div key={categoryName} id={catId} className="roadmap-category-animate scroll-mt-20" style={{ animationDelay: `${catIdx * 100}ms` }}>
                    {/* Category Header */}
                    <div className="flex items-center gap-4 mb-6">
                      <div className={`w-1 h-8 rounded-full ${colors.accent}`} />
                      <div>
                        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                          <Layers className={`w-5 h-5 ${colors.icon}`} />
                          {categoryName}
                        </h2>
                        <p className="text-sm text-slate-500 mt-0.5">{domains.length} {domains.length === 1 ? 'domain' : 'domains'}</p>
                      </div>
                    </div>

                    {/* Domain Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-5">
                      {domains.map((domain, domIdx) => {
                        const domainProg = getDomainProgress(domain);
                        
                        return (
                          <div 
                            key={`${domain.id}-${domIdx}`} 
                            onClick={() => setActiveDomainId(domain.id)}
                            className="group bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 cursor-pointer flex flex-col"
                          >
                            <div className={`h-1 w-full ${colors.accent} rounded-t-xl`} />
                            
                            <div className="p-6 flex-1 flex flex-col">
                              <div className="flex justify-between items-start mb-4">
                                <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${colors.bg}`}>
                                  <svg className={`w-6 h-6 ${colors.icon}`} fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"></path></svg>
                                </div>
                                <div className="relative w-12 h-12 flex-shrink-0 bg-slate-50 rounded-full flex items-center justify-center">
                                  <svg className="absolute inset-0 w-12 h-12 -rotate-90" viewBox="0 0 40 40">
                                    <circle cx="20" cy="20" r="16" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                                    <circle
                                      cx="20" cy="20" r="16" fill="none"
                                      className={domainProg.percent === 100 ? 'stroke-emerald-500' : `stroke-indigo-500`}
                                      strokeWidth="3" strokeLinecap="round"
                                      strokeDasharray={2 * Math.PI * 16}
                                      strokeDashoffset={2 * Math.PI * 16 - (domainProg.percent / 100) * 2 * Math.PI * 16}
                                      style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                                    />
                                  </svg>
                                  <span className="text-[11px] font-bold text-slate-700 z-10">{domainProg.percent}%</span>
                                </div>
                              </div>
                              
                              <h3 className="text-lg font-bold text-slate-800 mb-2 group-hover:text-indigo-600 transition-colors">{domain.displayName}</h3>
                              
                              <div className="mt-auto pt-4 flex items-center gap-4 border-t border-slate-100">
                                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                                  <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                                  {groupTopicsByModule(domain.topics).length} Modules
                                </div>
                                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                                  <CheckCircle className="w-3.5 h-3.5 text-gray-400" />
                                  {domainProg.done}/{domainProg.total} Lessons
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              // INSIDE DOMAIN VIEW: Show modules, topics, units for the active domain
              (() => {
                if (!activeDomainData) return null;
                const domainProg = getDomainProgress(activeDomainData);

                return (
                  <div className="roadmap-category-animate bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    {/* Domain Drilldown Header */}
                    <div className="bg-white border-b border-slate-200 p-4 flex items-center justify-between sticky top-0 z-20 shadow-sm">
                      <button 
                        onClick={() => setActiveDomainId(null)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                      >
                        <ChevronRight className="w-4 h-4 rotate-180" /> Back to Domains
                      </button>
                      <div className={`px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-semibold ${activeCategoryColors.text} flex items-center gap-1.5`}>
                         <Layers className="w-3.5 h-3.5" />
                         {categoryName}
                      </div>
                    </div>
                    
                    <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-200 bg-slate-50/50">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${activeCategoryColors.bg} border ${activeCategoryColors.border}`}>
                          <svg className={`w-6 h-6 ${activeCategoryColors.icon}`} fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"></path></svg>
                        </div>
                        <div>
                          <h2 className="text-xl md:text-2xl font-bold text-slate-900">{activeDomainData.displayName}</h2>
                          <p className="text-sm text-slate-500 mt-0.5 flex items-center gap-2">
                            <span>{groupTopicsByModule(activeDomainData.topics).length} Modules</span>
                            <span className="text-slate-300">•</span>
                            <span>{domainProg.done} of {domainProg.total} lessons completed</span>
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4">
                        <div className="text-right hidden md:block">
                          <p className="text-sm font-bold text-slate-900">{domainProg.percent}%</p>
                          <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Progress</p>
                        </div>
                        <div className="relative w-12 h-12 flex-shrink-0">
                          <svg className="w-12 h-12 -rotate-90" viewBox="0 0 40 40">
                            <circle cx="20" cy="20" r="16" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                            <circle
                              cx="20" cy="20" r="16" fill="none"
                              className={domainProg.percent === 100 ? 'stroke-emerald-500' : activeCategoryColors.stroke}
                              strokeWidth="4" strokeLinecap="round"
                              strokeDasharray={2 * Math.PI * 16}
                              strokeDashoffset={2 * Math.PI * 16 - (domainProg.percent / 100) * 2 * Math.PI * 16}
                              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                            />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Modules Content - Clean UI */}
                    <div className="p-6 md:p-8 lg:p-10 pt-4 bg-white">
                      {groupTopicsByModule(activeDomainData.topics).map((module, mIdx) => (
                        <div key={module.id} className="mb-10 last:mb-0">
                          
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
                          </div>

                          {/* Topics List for this Module */}
                          <div className="flex flex-col gap-5">
                            {module.topics.map((topic, tIdx) => {
                              const isActive = activeTopic === topic.id;
                              const topicProg = getTopicProgress(topic);
                              const isCompleted = topicProg.percent === 100;

                              return (
                                <div key={topic.id} className={`relative rounded-[1.5rem] transition-all duration-300 border ${isActive ? `bg-white border-slate-200/80 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)]` : 'bg-white border-slate-200/80 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)] hover:border-slate-300'}`}>
                                  {/* Topic Interactive Card Header */}
                                  <div
                                    onClick={() => handleTopicClick(topic.id)}
                                    className="p-6 lg:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 cursor-pointer select-none group/topic transition-all relative overflow-hidden"
                                  >
                                     <div className="flex items-start gap-6 lg:gap-8 flex-1 w-full">
                                        <div className={`shrink-0 relative flex items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-full transition-colors ${isCompleted ? `${activeCategoryColors.bg} text-emerald-600` : isActive ? `${activeCategoryColors.bg} ${activeCategoryColors.text}` : 'bg-slate-50 text-slate-400 border border-slate-200'}`}>
                                           {isCompleted ? <CheckCircle className="w-5 h-5 md:w-6 md:h-6" /> : isActive ? <CheckCircle className="w-5 h-5 md:w-6 md:h-6" /> : <span className="font-bold text-sm">{tIdx + 1}</span>}
                                        </div>
                                        <div className="flex-1">
                                          <div className={`text-xs font-bold tracking-widest uppercase mb-1.5 flex flex-wrap items-center gap-3 ${activeCategoryColors.text} opacity-80`}>
                                             <span>Topic {tIdx + 1}</span>
                                             {isCompleted && (
                                               <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                                 <CheckCircle className="w-3 h-3" /> Done
                                               </span>
                                             )}
                                             <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${activeCategoryColors.bg} ${activeCategoryColors.textDark}`}>
                                                {topic.units.length} units
                                             </span>
                                          </div>
                                          <h3 className={`text-[17px] md:text-xl lg:text-2xl font-medium tracking-tight ${isActive ? 'text-black' : 'text-slate-900 group-hover/topic:text-black'}`}>
                                            {topic.name}
                                          </h3>
                                          <p className="text-sm text-slate-500 leading-relaxed mt-2 hidden md:block max-w-2xl">{topic.description}</p>
                                        </div>
                                     </div>
                                     <div className="flex flex-row md:flex-col w-full md:w-auto items-center md:items-end justify-between md:justify-center gap-3 shrink-0 mt-4 md:mt-0">
                                       <div className="flex items-center gap-4">
                                         <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
                                           <Clock className="w-3.5 h-3.5 text-slate-400" />
                                           {topic.estimatedHours}h est.
                                         </div>
                                         {topicProg.total > 0 && !isCompleted && (
                                           <div className={`text-xs font-semibold ${isActive ? activeCategoryColors.textDark : 'text-slate-400'}`}>
                                             {topicProg.done} / {topicProg.total} Lessons
                                           </div>
                                         )}
                                       </div>
                                       <ChevronDown className={`hidden md:block w-5 h-5 transition-transform duration-300 ${activeCategoryColors.textMedium} ${isActive ? 'rotate-180' : ''}`} />
                                     </div>
                                  </div>

                                    {/* Floating Progress Bar on Closed Tag */}
                                    {!isActive && topicProg.percent > 0 && topicProg.percent < 100 && (
                                       <div className="px-5 pb-5">
                                         <div className="flex items-center gap-3 bg-slate-50 p-1.5 rounded-lg border border-slate-100">
                                            <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                              <div className={`h-full ${activeCategoryColors.progressFill} rounded-full transition-all duration-700`} style={{width: `${topicProg.percent}%`}} />
                                            </div>
                                            <span className={`text-xs font-bold ${activeCategoryColors.text} pr-2`}>{topicProg.percent}%</span>
                                         </div>
                                       </div>
                                    )}

                                    {/* ══ EXPANDED UNITS ══ */}
                                    <div 
                                      className={`grid transition-all duration-300 ease-in-out
                                      ${isActive ? `grid-rows-[1fr] opacity-100 border-t border-slate-200 bg-slate-50/50` : 'grid-rows-[0fr] opacity-0'}`}
                                    >
                                      <div className="overflow-hidden">
                                        <div className="p-4 md:p-5 space-y-2">
                                          
                                          {/* Sub-header inside expanded */}
                                          <div className={`flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase tracking-widest mb-3 pl-1`}>
                                            <BookOpen className={`w-3.5 h-3.5 text-slate-400`} /> Lessons
                                          </div>

                                          {topic.units?.map((unit, i) => {
                                            const unitId = getUnitId(topic.id, i);
                                            const isComplete = completedUnits.has(unitId);
                                            const isLocked = isUnitLocked(unitId);
                                            const isSelected = selectedUnit?.id === unitId;

                                            return (
                                              <div
                                                key={i}
                                                // Prevent topic click from triggering when clicking inside
                                                onClick={(e) => { e.stopPropagation(); handleUnitClick(unit, topic, activeDomainData.id, i, e); }}
                                                className={`
                                                  group/unit relative flex items-center p-2.5 sm:px-3 text-sm rounded-lg cursor-pointer transition-colors border
                                                  ${isSelected
                                                      ? `${activeCategoryColors.bg} ${activeCategoryColors.borderActive} ${activeCategoryColors.textDark} shadow-sm ring-1 ${activeCategoryColors.ring}`
                                                      : isLocked
                                                        ? 'bg-transparent border-transparent hover:bg-slate-100/50 text-slate-400'
                                                        : isComplete
                                                          ? 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200 shadow-sm hover:border-emerald-200'
                                                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-sm hover:border-slate-300'
                                                    }
                                                `}
                                              >
                                                {/* Left Indicator for active lesson */}
                                                {isSelected && <div className={`absolute left-[-1px] top-1/2 -translate-y-1/2 w-1 h-6 ${activeCategoryColors.progressFill} rounded-r-md`} />}
                                                
                                                {/* Icon Block */}
                                                <div className={`
                                                  flex-shrink-0 w-8 h-8 rounded-md flex items-center justify-center mr-3 transition-colors
                                                  ${isSelected ? `${activeCategoryColors.textMedium} bg-white shadow-sm border ${activeCategoryColors.border}` :
                                                      isComplete ? 'text-emerald-500 bg-emerald-50' :
                                                        isLocked ? 'text-slate-300' :
                                                          `${activeCategoryColors.textMedium} ${activeCategoryColors.bgSoft} ${activeCategoryColors.hoverTextUnit} ${activeCategoryColors.hoverBgUnit}`}
                                                `}>
                                                    {isComplete ? <CheckCircle className="w-4 h-4" /> :
                                                      isLocked ? <Lock className="w-3.5 h-3.5" /> :
                                                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                                                </div>
                                                
                                                {/* Title */}
                                                <div className="flex-1 min-w-0 pr-3">
                                                  <h6 className={`truncate transition-colors text-[13px] font-medium
                                                    ${isSelected ? `${activeCategoryColors.textDark} font-semibold` :
                                                      isLocked ? 'text-slate-400' :
                                                      isComplete ? 'line-through decoration-slate-300 text-slate-500' : 
                                                      `text-slate-700 ${activeCategoryColors.hoverTextUnit}`}
                                                  `}>
                                                    {unit.title}
                                                  </h6>
                                                </div>

                                                {/* Go Arrow */}
                                                <div className="flex-shrink-0 pl-2">
                                                  {!isLocked && (
                                                    <div className={`
                                                      w-7 h-7 rounded-md flex items-center justify-center transition-all duration-300 border
                                                      ${isSelected ? `${activeCategoryColors.accent} text-white translate-x-1 ${activeCategoryColors.borderHeavy} shadow-sm` : `bg-white text-slate-300 ${activeCategoryColors.hoverTextUnit} group-hover/unit:translate-x-1 ${activeCategoryColors.hoverBorderUnit} group-hover/unit:shadow-sm border-slate-200`}
                                                    `}>
                                                      <ChevronRight className="w-4 h-4" />
                                                    </div>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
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
                  </div>
                );
              })()
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════ SIDEBAR DRAWER ═══════════════ */}
      <div
        ref={sidebarRef}
        style={{ width: isSidebarOpen ? sidebarWidth : 0 }}
        className={`
          fixed top-0 right-0 h-full bg-white shadow-2xl transform z-[70] border-l border-slate-200 overflow-hidden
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
        <div className="h-full overflow-y-auto relative">
          
          {/* Floating Sticky Close Button */}
          <div className="sticky top-0 right-0 z-50 flex justify-end p-4 pointer-events-none">
            <button 
              onClick={() => setIsSidebarOpen(false)} 
              className="w-9 h-9 flex items-center justify-center bg-white/90 hover:bg-slate-100 border border-slate-200 shadow-sm rounded-full text-slate-500 hover:text-slate-800 transition-all pointer-events-auto backdrop-blur-md" 
              title="Close (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedUnit ? (
            <div className="flex flex-col h-full -mt-14">
              {/* Sidebar Header (Normal scroll) */}
              <div className="px-5 md:px-6 pt-4 pb-4 border-b border-slate-100">
                <div className="flex flex-col gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[10px] w-max font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100/50">
                    <BookOpen className="w-3.5 h-3.5" />
                    {selectedUnit.parentTopic}
                  </div>
                  <h2 className="text-xl md:text-2xl font-bold text-slate-800 leading-snug pr-8">
                    {selectedUnit.title}
                  </h2>
                </div>
              </div>

              {/* Sidebar Body */}
              <div className="p-5 md:p-6 pt-5 pb-28">
                {/* Loading State */}
                {loadingContent ? (
                  <div className="space-y-8 py-4">
                    {/* Description Skeleton */}
                    <div className="space-y-3">
                      <div className="relative overflow-hidden h-4 w-full bg-slate-100/80 rounded block">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent"></div>
                      </div>
                      <div className="relative overflow-hidden h-4 w-5/6 bg-slate-100/80 rounded block">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent"></div>
                      </div>
                      <div className="relative overflow-hidden h-4 w-4/6 bg-slate-100/80 rounded block">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent"></div>
                      </div>
                    </div>
                    
                    {/* Resources Title Skeleton */}
                    <div className="relative overflow-hidden h-5 w-1/3 bg-slate-100/80 rounded block mt-8">
                      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent"></div>
                    </div>

                    {/* Content Item Skeletons */}
                    <div className="space-y-4 pt-2">
                      {[1, 2].map((i) => (
                        <div key={i} className="relative overflow-hidden h-20 w-full bg-slate-50 border border-slate-100 rounded-xl block p-4 shadow-sm">
                          <div className="flex gap-3 h-full">
                            <div className="w-10 h-10 rounded-lg bg-slate-200/50 shrink-0"></div>
                            <div className="flex-1 space-y-2 py-1">
                              <div className="h-4 w-3/4 bg-slate-200/50 rounded"></div>
                              <div className="h-3 w-1/2 bg-slate-200/50 rounded"></div>
                            </div>
                          </div>
                          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent"></div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-8 roadmap-units-animate">

                    {/* Status Banner */}
                    {selectedUnit.isLocked && !completedUnits.has(selectedUnit.id) && (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-4 text-slate-700 text-sm shadow-sm">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center flex-shrink-0">
                          <Lock className="w-4 h-4 text-slate-400" />
                        </div>
                        <p className="pt-2 font-medium">Please complete the preceding units to unlock this content.</p>
                      </div>
                    )}

                    {/* Description */}
                    {getUnitData(selectedUnit).description ? (
                      <>
                        <div className="prose prose-slate prose-sm md:prose-base max-w-none">
                          <p className="text-slate-600 leading-relaxed">
                            {getUnitData(selectedUnit).description}
                          </p>
                        </div>

                        {/* Key Takeaways */}
                        {getUnitData(selectedUnit).keyTakeaways && (
                          <div className="bg-emerald-50/50 p-5 md:p-6 rounded-2xl border border-emerald-100/50 relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-100/30 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />
                            <h3 className="relative flex items-center gap-2 text-xs font-bold text-emerald-800 uppercase tracking-widest mb-4">
                              <Lightbulb className="w-4 h-4 text-emerald-600" /> Key Takeaways
                            </h3>
                            <ul className="relative space-y-3">
                              {getUnitData(selectedUnit).keyTakeaways.map((point, idx) => (
                                <li key={idx} className="flex items-start gap-3 text-[15px] text-emerald-900/80">
                                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0 shadow-sm" />
                                  <span className="leading-relaxed">{point}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Code Snippet */}
                        {getUnitData(selectedUnit).exampleCode && (
                          <div className="mt-8">
                            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-widest mb-3">
                              <Code className="w-4 h-4 text-indigo-500" /> Code Example
                            </h3>
                            <div className="bg-[#0f111a] rounded-2xl p-5 overflow-x-auto border border-slate-800 shadow-xl shadow-slate-900/5">
                              <pre className="text-[13px] text-slate-300 font-mono leading-loose">
                                <code>{getUnitData(selectedUnit).exampleCode}</code>
                              </pre>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-center py-16">
                        <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-4">
                          <FileText className="w-6 h-6 text-slate-300" />
                        </div>
                        <p className="text-[15px] font-medium text-slate-600">No detailed content available for this unit yet.</p>
                      </div>
                    )}

                    {/* Resources */}
                    {(() => {
                      const unitData = getUnitData(selectedUnit);
                      const resources = unitData.resources || {};
                      const videos = Array.isArray(resources.videos) ? resources.videos : [];
                      const documentation = Array.isArray(resources.documentation) ? resources.documentation : [];
                      const tutorials = Array.isArray(resources.tutorials) ? resources.tutorials : [];
                      const shouldShowSection = hasResourceLinks(unitData);

                      if (!shouldShowSection) return null;

                      return (
                        <div className="mt-8 bg-slate-50 p-5 md:p-6 rounded-2xl border border-slate-200 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-100/30 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />
                          <h3 className="relative flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-widest mb-4">
                            <BookOpen className="w-4 h-4 text-indigo-600" /> Resources
                          </h3>

                          {(videos.length > 0 || documentation.length > 0 || tutorials.length > 0) ? (
                            <div className="relative grid gap-4 md:grid-cols-3">
                              <div>
                                <p className="font-semibold text-slate-900 mb-2 text-sm">Watch</p>
                                <div className="space-y-1.5">
                                  {videos.slice(0, 3).map((item, idx) => (
                                    <a
                                      key={`${item.url || item.title || 'video'}-${idx}`}
                                      href={item.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block text-xs text-[#416BB3] hover:underline"
                                    >
                                      {item.title || 'Video resource'}
                                    </a>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900 mb-2 text-sm">Read</p>
                                <div className="space-y-1.5">
                                  {documentation.slice(0, 3).map((item, idx) => (
                                    <a
                                      key={`${item.url || item.title || 'doc'}-${idx}`}
                                      href={item.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block text-xs text-[#416BB3] hover:underline"
                                    >
                                      {item.title || 'Documentation'}
                                    </a>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900 mb-2 text-sm">Practice</p>
                                <div className="space-y-1.5">
                                  {tutorials.slice(0, 3).map((item, idx) => (
                                    <a
                                      key={`${item.url || item.title || 'tutorial'}-${idx}`}
                                      href={item.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block text-xs text-[#416BB3] hover:underline"
                                    >
                                      {item.title || 'Tutorial'}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p className="relative text-sm text-slate-500">No external resources were found for this lesson yet.</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* ACTION FOOTER — sticky at bottom */}
              {!loadingContent && getUnitData(selectedUnit).description && (
                <div className="sticky bottom-0 left-0 w-full p-4 md:p-5 bg-white/90 backdrop-blur-md border-t border-slate-200 z-20 pl-7 mt-auto flex-shrink-0 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)]">
                  {completedUnits.has(selectedUnit.id) ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        onClick={handleToggleComplete}
                        disabled={isUpdating}
                        className="flex-1 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded-xl transition-all border border-emerald-200 shadow-sm flex items-center justify-center gap-2"
                      >
                        {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        Completed ✓
                      </button>
                      {/* Go to Next Unit */}
                      {allUnitsLinear.findIndex(u => u.id === selectedUnit.id) < allUnitsLinear.length - 1 && (
                        <button
                          onClick={handleGoToNextUnit}
                          className="flex-1 py-3 text-[15px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-200 rounded-xl transition-all flex items-center justify-center gap-2"
                        >
                          Next Unit <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={handleToggleComplete}
                      disabled={isUpdating || (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id))}
                      className={`w-full py-3.5 font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm
                        ${selectedUnit.isLocked
                          ? 'bg-slate-50 text-slate-400 cursor-not-allowed border border-slate-200'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 hover:shadow-md'
                        }
                      `}
                    >
                      {isUpdating ? <Loader2 className="w-5 h-5 animate-spin" /> :
                        selectedUnit.isLocked ? <Lock className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}
                      {selectedUnit.isLocked ? "Unit Locked" : "Mark as Complete"}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3 px-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-slate-300" />
              </div>
              <p className="text-sm text-center">Select a lesson to view its content</p>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════ RESET CONFIRMATION DIALOG ═══════════════ */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowResetConfirm(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4 animate-fadeIn">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Reset Progress?</h3>
                <p className="text-sm text-gray-500">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              All your completed units and progress will be permanently removed. You'll start from the beginning.
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-2.5 text-sm font-medium text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleResetConfirm}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors shadow-sm"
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