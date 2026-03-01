import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Lock, CheckCircle, ChevronRight, ChevronDown, Clock, BookOpen,
  Play, Award, RotateCcw, Sparkles, TrendingUp,
  Activity, Layers, X, FileText, Code, Lightbulb, Loader2, GripVertical, Unlock,
  ArrowRight, AlertTriangle, Navigation
} from 'lucide-react';
import axios from '../../api/axios';
import { useDispatch } from 'react-redux';
import { updateRoadmapProgressLocally } from '../../store/slices/careerRoadmapSlice';

const InteractiveRoadmap = ({ roadmap, onReset, blueprintId }) => {
  const [activeTopic, setActiveTopic] = useState(null);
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
            if (!contentCache[unit.title] && !(unit.description && unit.description.length > 0)) {
              setLoadingContent(true);

              if (contentAbortControllerRef.current) {
                contentAbortControllerRef.current.abort();
              }
              contentAbortControllerRef.current = new AbortController();

              axios.post('/roadmap/content', {
                blueprintId: blueprintId,
                domainId: domain.id,
                topicId: topic.id
              }, {
                signal: contentAbortControllerRef.current.signal
              }).then(response => {
                const result = response.data;
                setContentCache(prev => {
                  const newCache = { ...prev };
                  result.data.units.forEach(u => newCache[u.title] = u);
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
    if (contentCache[unit.title] || (unit.description && unit.description.length > 0)) {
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
        topicId: topic.id
      }, {
        signal: contentAbortControllerRef.current.signal
      });

      const result = response.data;
      setContentCache(prev => {
        const newCache = { ...prev };
        result.data.units.forEach(u => newCache[u.title] = u);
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
    return contentCache[unit.title] || unit;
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

  // Color palette for categories
  const categoryColors = [
    { accent: 'from-blue-500 to-indigo-500', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', icon: 'text-blue-500' },
    { accent: 'from-purple-500 to-pink-500', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', icon: 'text-purple-500' },
    { accent: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', icon: 'text-emerald-500' },
    { accent: 'from-orange-500 to-amber-500', bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200', icon: 'text-orange-500' },
    { accent: 'from-rose-500 to-red-500', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', icon: 'text-rose-500' },
  ];

  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPercent / 100) * ringCircumference;

  return (
    <div className="min-h-full w-full bg-slate-50 flex relative overflow-x-hidden">

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 transition-all duration-300">
        <div className="max-w-5xl mx-auto px-4 py-8 lg:py-12">

          {/* ═══════════════ HERO HEADER ═══════════════ */}
          <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl p-8 mb-10 overflow-hidden shadow-lg">
            {/* Decorative pattern */}
            <div className="absolute inset-0 opacity-[0.04]" style={{
              backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
              backgroundSize: '24px 24px'
            }} />
            {/* Gradient orbs */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-blue-500/20 to-transparent rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-purple-500/15 to-transparent rounded-full blur-3xl" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
              <div className="flex-1">
                <p className="text-xs uppercase tracking-[0.4em] text-gray-400 mb-3">Career Roadmap</p>
                <h1 className="text-3xl lg:text-4xl font-bold text-white mb-2">{roadmap.career}</h1>
                <p className="text-gray-400 text-sm">
                  {totalModules} modules · {totalUnits} lessons · ~{totalHours} hours
                </p>

                {/* Stat pills */}
                <div className="flex flex-wrap gap-3 mt-6">
                  <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 border border-white/10">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span className="text-white text-sm font-medium">{completedUnits.size} completed</span>
                  </div>
                  <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 border border-white/10">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span className="text-white text-sm font-medium">{totalUnits - completedUnits.size} remaining</span>
                  </div>
                  <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 border border-white/10">
                    <Clock className="w-4 h-4 text-blue-400" />
                    <span className="text-white text-sm font-medium">{totalHours}h est.</span>
                  </div>
                </div>
              </div>

              {/* SVG Progress Ring */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative w-28 h-28">
                  <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
                    <circle
                      cx="50" cy="50" r={ringRadius} fill="none"
                      stroke="url(#progressGradient)" strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700 ease-out"
                    />
                    <defs>
                      <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="100%" stopColor="#a855f7" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-2xl font-bold text-white">{progressPercent}%</span>
                  </div>
                </div>
                <button onClick={handleResetClick} className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1 transition-colors">
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
            </div>

            {/* Bottom progress bar */}
            <div className="relative z-10 mt-8">
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* ═══════════════ FLOATING JUMP-TO NAV ═══════════════ */}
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
                          <div className={`w-2 h-2 rounded-full bg-gradient-to-r ${colors.accent} flex-shrink-0`} />
                          <div className="flex-1 min-w-0">
                            <span className="text-sm font-medium text-gray-800 block truncate">{catName}</span>
                            <span className="text-[10px] text-gray-400">{domains.length} {domains.length === 1 ? 'domain' : 'domains'}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ═══════════════ ROADMAP CONTENT ═══════════════ */}
          <div className="space-y-10">
            {Object.entries(groupedRoadmap)
              .map(([categoryName, domains], catIdx) => {
                const colors = categoryColors[catIdx % categoryColors.length];
                const catId = `cat-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;
                return (
                  <div key={categoryName} id={catId} className="roadmap-category-animate scroll-mt-20" style={{ animationDelay: `${catIdx * 100}ms` }}>
                    {/* Category Header */}
                    <div className="flex items-center gap-4 mb-6">
                      <div className={`w-1 h-10 rounded-full bg-gradient-to-b ${colors.accent}`} />
                      <div>
                        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                          <Layers className={`w-5 h-5 ${colors.icon}`} />
                          {categoryName}
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">{domains.length} {domains.length === 1 ? 'domain' : 'domains'}</p>
                      </div>
                    </div>

                    {/* Domain Cards */}
                    <div className="grid gap-5">
                      {domains.map((domain, domIdx) => {
                        const domainProg = getDomainProgress(domain);
                        return (
                          <div key={`${domain.id}-${domIdx}`} className="group bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden hover:shadow-md hover:border-slate-200 transition-all duration-200">
                            {/* Gradient top accent */}
                            <div className={`h-1 bg-gradient-to-r ${colors.accent}`} />

                            {/* Domain Header */}
                            <div className="p-5 pb-4 flex items-center justify-between">
                              <div>
                                <h3 className="text-lg font-semibold text-gray-900">{domain.displayName}</h3>
                                <div className="flex items-center gap-3 mt-1">
                                  <span className="text-xs text-gray-500">{groupTopicsByModule(domain.topics).length} Modules</span>
                                  <span className="text-xs text-gray-400">·</span>
                                  <span className="text-xs text-gray-500">{domainProg.done}/{domainProg.total} lessons</span>
                                </div>
                              </div>
                              {/* Mini progress circle */}
                              <div className="relative w-11 h-11 flex-shrink-0">
                                <svg className="w-11 h-11 -rotate-90" viewBox="0 0 40 40">
                                  <circle cx="20" cy="20" r="16" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                                  <circle
                                    cx="20" cy="20" r="16" fill="none"
                                    className={domainProg.percent === 100 ? 'stroke-emerald-500' : 'stroke-blue-500'}
                                    strokeWidth="3" strokeLinecap="round"
                                    strokeDasharray={2 * Math.PI * 16}
                                    strokeDashoffset={2 * Math.PI * 16 - (domainProg.percent / 100) * 2 * Math.PI * 16}
                                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                                  />
                                </svg>
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <span className="text-[10px] font-bold text-gray-600">{domainProg.percent}%</span>
                                </div>
                              </div>
                            </div>

                            {/* Modules */}
                            <div className="border-t border-slate-100">
                              {groupTopicsByModule(domain.topics).map((module, mIdx) => (
                                <div key={module.id}>
                                  {/* Module Header */}
                                  <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <span className="w-6 h-6 rounded-lg bg-gray-900 text-white text-[10px] font-bold flex items-center justify-center">{mIdx + 1}</span>
                                      <h4 className="text-sm font-semibold text-gray-800">{module.title}</h4>
                                    </div>
                                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${colors.bg} ${colors.text}`}>
                                      {module.topics.length} {module.topics.length === 1 ? 'topic' : 'topics'}
                                    </span>
                                  </div>

                                  {/* Topics */}
                                  {module.topics.map((topic) => {
                                    const isActive = activeTopic === topic.id;
                                    const topicProg = getTopicProgress(topic);

                                    return (
                                      <div key={topic.id}>
                                        {/* Topic Row */}
                                        <div
                                          onClick={() => handleTopicClick(topic.id)}
                                          className={`
                                          flex items-center gap-3 px-5 py-3.5 cursor-pointer transition-all duration-150
                                          border-l-[3px]
                                          ${isActive
                                              ? 'border-l-blue-500 bg-blue-50/60'
                                              : topicProg.percent === 100
                                                ? 'border-l-emerald-400 bg-emerald-50/30 hover:bg-emerald-50/50'
                                                : 'border-l-transparent hover:bg-slate-50 hover:border-l-slate-300'
                                            }
                                        `}
                                        >
                                          <div className={`
                                          w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
                                          ${isActive ? 'bg-blue-500 text-white' :
                                              topicProg.percent === 100 ? 'bg-emerald-100 text-emerald-600' :
                                                'bg-slate-100 text-slate-400 group-hover:bg-slate-200'}
                                        `}>
                                            {topicProg.percent === 100
                                              ? <CheckCircle className="w-4 h-4" />
                                              : isActive
                                                ? <BookOpen className="w-4 h-4" />
                                                : <ChevronRight className={`w-4 h-4 transition-transform ${isActive ? 'rotate-90' : ''}`} />
                                            }
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <h5 className={`text-sm font-medium truncate ${topicProg.percent === 100 ? 'text-emerald-800' : 'text-gray-900'}`}>
                                              {topic.name}
                                            </h5>
                                            <p className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">{topic.description}</p>
                                          </div>
                                          <div className="flex items-center gap-3">
                                            {topicProg.total > 0 && (
                                              <span className="text-[10px] font-medium text-gray-400 hidden sm:block">
                                                {topicProg.done}/{topicProg.total}
                                              </span>
                                            )}
                                            <span className="text-[11px] text-gray-400 font-medium tabular-nums">{topic.estimatedHours}h</span>
                                          </div>
                                        </div>

                                        {/* Expanded Units */}
                                        {isActive && (
                                          <div className="roadmap-units-animate px-5 py-3 bg-blue-50/30 border-l-[3px] border-l-blue-500">
                                            <div className="pl-6 space-y-1.5">
                                              {topic.units?.map((unit, i) => {
                                                const unitId = getUnitId(topic.id, i);
                                                const isCompleted = completedUnits.has(unitId);
                                                const isLocked = isUnitLocked(unitId);
                                                const isSelected = selectedUnit?.title === unit.title;

                                                return (
                                                  <div
                                                    key={i}
                                                    onClick={(e) => handleUnitClick(unit, topic, domain.id, i, e)}
                                                    className={`
                                                    group/unit flex items-center justify-between px-3.5 py-2.5 rounded-xl cursor-pointer transition-all duration-150
                                                    ${isSelected
                                                        ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
                                                        : isLocked
                                                          ? 'bg-white/60 text-gray-400 border border-slate-100'
                                                          : isCompleted
                                                            ? 'bg-white border border-emerald-100 hover:border-emerald-200'
                                                            : 'bg-white border border-slate-100 hover:border-blue-200 hover:shadow-sm'
                                                      }
                                                  `}
                                                  >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                      <div className={`
                                                      w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-colors
                                                      ${isSelected ? 'bg-white/20' :
                                                          isCompleted ? 'bg-emerald-100 text-emerald-600' :
                                                            isLocked ? 'bg-slate-100 text-slate-300' :
                                                              'bg-blue-50 text-blue-500'}
                                                    `}>
                                                        {isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> :
                                                          isLocked ? <Lock className="w-3 h-3" /> :
                                                            <Play className="w-3 h-3 fill-current" />}
                                                      </div>
                                                      <span className={`text-sm truncate ${isSelected ? 'font-medium' :
                                                        isCompleted ? 'text-emerald-700 line-through decoration-emerald-300' :
                                                          isLocked ? 'text-gray-400' :
                                                            'text-gray-700 font-medium'
                                                        }`}>
                                                        {unit.title}
                                                      </span>
                                                    </div>

                                                    {!isLocked && (
                                                      <ChevronRight className={`w-4 h-4 flex-shrink-0 transition-colors ${isSelected ? 'text-white/70' : 'text-slate-300 group-hover/unit:text-blue-500'
                                                        }`} />
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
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
        <div className="h-full overflow-y-auto pl-3">
          {selectedUnit ? (
            <div className="flex flex-col h-full">
              {/* Sidebar Gradient Header */}
              <div className="sticky top-0 z-10 bg-gradient-to-b from-white via-white to-white/0">
                <div className="p-6 pb-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0 pr-4">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-1 rounded-full mb-2">
                        <BookOpen className="w-3 h-3" />
                        {selectedUnit.parentTopic}
                      </div>
                      <h2 className="text-lg font-bold text-gray-900 leading-snug">
                        {selectedUnit.title}
                      </h2>
                    </div>
                    <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-red-50 rounded-xl text-slate-400 hover:text-red-500 transition-colors" title="Close (ESC)">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Sidebar Body */}
              <div className="p-6 pt-4 pb-28">
                {/* Loading State */}
                {loadingContent ? (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
                    <div className="relative">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                      </div>
                    </div>
                    <p className="text-sm font-medium text-gray-500">Generating learning guide...</p>
                  </div>
                ) : (
                  <div className="space-y-6 roadmap-units-animate">

                    {/* Status Banner */}
                    {selectedUnit.isLocked && !completedUnits.has(selectedUnit.id) && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3 text-amber-800 text-sm">
                        <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Lock className="w-4 h-4 text-amber-600" />
                        </div>
                        <p className="pt-1">Complete previous units to unlock this content.</p>
                      </div>
                    )}

                    {/* Description */}
                    {getUnitData(selectedUnit).description ? (
                      <>
                        <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-100">
                          <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
                            <FileText className="w-3.5 h-3.5 text-blue-500" /> Overview
                          </h3>
                          <p className="text-gray-600 text-sm leading-relaxed">
                            {getUnitData(selectedUnit).description}
                          </p>
                        </div>

                        {/* Key Takeaways */}
                        {getUnitData(selectedUnit).keyTakeaways && (
                          <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100">
                            <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
                              <Lightbulb className="w-3.5 h-3.5 text-amber-500" /> Key Takeaways
                            </h3>
                            <ul className="space-y-2">
                              {getUnitData(selectedUnit).keyTakeaways.map((point, idx) => (
                                <li key={idx} className="flex items-start gap-2.5 text-sm text-gray-600">
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                                  {point}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Code Snippet */}
                        {getUnitData(selectedUnit).exampleCode && (
                          <div>
                            <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
                              <Code className="w-3.5 h-3.5 text-purple-500" /> Example
                            </h3>
                            <div className="bg-gray-900 rounded-xl p-4 overflow-x-auto border border-gray-700">
                              <pre className="text-xs text-gray-100 font-mono leading-relaxed">
                                {getUnitData(selectedUnit).exampleCode}
                              </pre>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-center py-10">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
                          <FileText className="w-5 h-5 text-slate-400" />
                        </div>
                        <p className="text-sm text-slate-500">No content available for this unit.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ACTION FOOTER — sticky at bottom */}
              {!loadingContent && getUnitData(selectedUnit).description && (
                <div className="sticky bottom-0 left-0 w-full p-4 bg-white/95 backdrop-blur-sm border-t border-slate-100 z-20 pl-7 mt-auto flex-shrink-0">
                  {completedUnits.has(selectedUnit.id) ? (
                    <div className="space-y-2">
                      <button
                        onClick={handleToggleComplete}
                        disabled={isUpdating}
                        className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold rounded-xl transition-all border border-emerald-200 flex items-center justify-center gap-2"
                      >
                        {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        Completed ✓
                      </button>
                      {/* Go to Next Unit */}
                      {allUnitsLinear.findIndex(u => u.id === selectedUnit.id) < allUnitsLinear.length - 1 && (
                        <button
                          onClick={handleGoToNextUnit}
                          className="w-full py-2.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all flex items-center justify-center gap-1.5"
                        >
                          Next Unit <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={handleToggleComplete}
                      disabled={isUpdating || (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id))}
                      className={`w-full py-3 font-semibold rounded-xl transition-all flex items-center justify-center gap-2
                        ${selectedUnit.isLocked
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                          : 'bg-gray-900 hover:bg-gray-800 text-white shadow-sm hover:shadow-md'
                        }
                      `}
                    >
                      {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> :
                        selectedUnit.isLocked ? <Lock className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                      {selectedUnit.isLocked ? "Locked" : "Mark as Complete"}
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
      `}</style>
    </div>
  );
};

export default InteractiveRoadmap;