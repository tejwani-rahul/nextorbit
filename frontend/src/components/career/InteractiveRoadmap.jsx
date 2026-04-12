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
  const [activeTopic, setActiveTopic] = useState(null);
  const [activeDomainId, setActiveDomainId] = useState(null);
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
        <div className="max-w-5xl mx-auto px-4 py-4 lg:py-12 pb-24">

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

          {/* ═══════════════ ROADMAP CONTENT ═══════════════ */}
          <div className="space-y-10">
            {!activeDomainId ? (
              <RoadmapDomainList
                groupedRoadmap={groupedRoadmap}
                categoryColors={categoryColors}
                getDomainProgress={getDomainProgress}
                groupTopicsByModule={groupTopicsByModule}
                setActiveDomainId={setActiveDomainId}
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
                isUpdating={isUpdating}
                handleGoToNextUnit={handleGoToNextUnit}
                allUnitsLinear={allUnitsLinear}
                loadingContent={loadingContent}
                getUnitData={getUnitData}
                hasResourceLinks={hasResourceLinks}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={setIsSidebarOpen}
                sidebarWidth={sidebarWidth}
                isResizing={isResizing}
                handleMouseDown={handleMouseDown}
                handleDoubleClick={handleDoubleClick}
                setActiveDomainId={setActiveDomainId}
              />
            )}
          </div>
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