import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Lock, CheckCircle, ChevronRight, Clock, BookOpen, 
  RotateCcw, Layers, X, FileText, Code, Lightbulb, Loader2,
  Brain, Wrench, AlertTriangle, Trophy, Zap
} from 'lucide-react';
import axios from '../../api/axios';

// --- Unit Type → Icon & Style Mapping ---
const UNIT_TYPE_CONFIG = {
  concept:  { icon: Brain,          color: 'text-blue-500',   bg: 'bg-blue-50',   label: 'Concept' },
  practice: { icon: Wrench,         color: 'text-green-500',  bg: 'bg-green-50',  label: 'Practice' },
  pattern:  { icon: Zap,            color: 'text-purple-500', bg: 'bg-purple-50', label: 'Pattern' },
  pitfall:  { icon: AlertTriangle,  color: 'text-amber-500',  bg: 'bg-amber-50',  label: 'Pitfall' },
  capstone: { icon: Trophy,         color: 'text-yellow-600', bg: 'bg-yellow-50', label: 'Capstone' },
};

const DIFFICULTY_CONFIG = {
  beginner:     { label: 'Beginner',     color: 'text-green-700',  bg: 'bg-green-100' },
  intermediate: { label: 'Intermediate', color: 'text-blue-700',   bg: 'bg-blue-100' },
  advanced:     { label: 'Advanced',     color: 'text-red-700',    bg: 'bg-red-100' },
};

const InteractiveRoadmap = ({ roadmap, onReset, blueprintId }) => {
  const [activeTopic, setActiveTopic] = useState(null); 
  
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

  // Content Cache
  const [contentCache, setContentCache] = useState({});

  // --- 1. INITIAL LOAD: Fetch User Progress ---
  useEffect(() => {
    const fetchProgress = async () => {
      try {
        if (!blueprintId) return;
        // Assuming we have an endpoint that returns the enrollment details including progress
        // If blueprintId passed here is actually the ENROLLMENT ID:
        const response = await axios.get(`/roadmap/enrollment/${blueprintId}`);
        
        if (response.data?.data?.progress?.completedUnits) {
          setCompletedUnits(new Set(response.data.data.progress.completedUnits));
        }
      } catch (error) {
        console.error("Failed to load progress:", error);
      }
    };
    fetchProgress();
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

  const getModuleTitle = (topic) => {
    if (topic?.moduleTitle) return topic.moduleTitle;
    if (typeof topic?.description === 'string') {
      const match = topic.description.match(/^Module:\s*([^•]+)\s*•/i);
      if (match?.[1]) return match[1].trim();
    }
    return 'Module';
  };

  const groupTopicsByModule = (topics = []) => {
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
  };

  // --- 2. LOGIC: Helper to generate consistent IDs ---
  const getUnitId = (topicId, index) => `${topicId}-unit-${index}`;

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
  }, [roadmap]);

  const isUnitLocked = (unitId) => {
    const currentIndex = allUnitsLinear.findIndex(u => u.id === unitId);
    if (currentIndex <= 0) return false; // First unit is always unlocked

    const prevUnitId = allUnitsLinear[currentIndex - 1].id;
    return !completedUnits.has(prevUnitId);
  };

  const getNextPlayableUnit = () => {
    return allUnitsLinear.find(u => !completedUnits.has(u.id));
  };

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


  const handleTopicClick = (topicId) => {
    setActiveTopic(activeTopic === topicId ? null : topicId);
  };

  const handleUnitClick = async (unit, topic, domainId, unitIndex, e) => {
    e.stopPropagation();
    
    const unitId = getUnitId(topic.id, unitIndex);
    const locked = isUnitLocked(unitId);

    // OPTIONAL: Strict locking (prevent click)
    // if (locked) {
    //   alert("Please complete the previous lesson first!");
    //   return;
    // }

    setSelectedUnit({ ...unit, parentTopic: topic.name, id: unitId, isLocked: locked });
    setIsSidebarOpen(true);

    // Check Cache
    if (contentCache[unit.title] || (unit.description && unit.description.length > 0)) {
       return; 
    }

    // Fetch Content
    setLoadingContent(true);
    try {
      // Use blueprintId (which might be enrollment ID) for context
      const response = await axios.post('/roadmap/content', {
        blueprintId: blueprintId, 
        domainId,
        topicId: topic.id
      });

      const result = response.data;
      const newCache = { ...contentCache };
      result.data.units.forEach(u => newCache[u.title] = u);
      setContentCache(newCache);

    } catch (error) {
      console.error("Content Load Error:", error);
    } finally {
      setLoadingContent(false);
    }
  };

  // --- 4. PROGRESS HANDLER ---
  const handleToggleComplete = async () => {
    if (!selectedUnit || isUpdating) return;

    if (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id)) {
        alert("You must complete previous units first!");
        return;
    }

    const unitId = selectedUnit.id;
    const isNowComplete = !completedUnits.has(unitId);

    setIsUpdating(true);

    // 1. Optimistic Update (Immediate UI feedback)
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
      
      // 3. If completing, check if we should auto-advance or just notify
      if (isNowComplete) {
         // Optionally fetch fresh progress to ensure sync
      }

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
  };

  // Helper to merge prop data with cache data
  const getUnitData = (unit) => {
    return contentCache[unit.title] || unit;
  };

  // Stats Logic
  const totalModules = roadmap.domains.reduce(
    (sum, d) => sum + groupTopicsByModule(d.topics).length, 0
  );
  const totalUnits = allUnitsLinear.length;
  const progressPercent = totalUnits > 0 ? Math.round((completedUnits.size / totalUnits) * 100) : 0;
  const totalHours = roadmap.domains.reduce(
      (sum, d) => sum + d.topics.reduce((s, t) => s + (t.estimatedHours || 0), 0), 0
  );

  return (
    <div className="min-h-screen bg-slate-50 flex relative overflow-hidden">
      
      {/* MAIN CONTENT AREA */}
      <div className="flex-1 transition-all duration-300" style={{ marginRight: isSidebarOpen ? `${sidebarWidth}px` : 0 }}>
        <div className="max-w-5xl mx-auto px-4 py-8 lg:py-12">
          
          {/* Header & Stats */}
          <div className="bg-white rounded-3xl p-8 mb-12 border border-slate-200 shadow-sm">
             <div className="flex justify-between items-start">
                 <div>
                    <h1 className="text-4xl font-bold text-gray-900 mb-2">{roadmap.career}</h1>
                    <p className="text-gray-500">Estimated Time: {totalHours} Hours</p>
                 </div>
                 <div className="text-right">
                    <button onClick={onReset} className="text-sm text-slate-400 hover:text-slate-600 flex items-center gap-1">
                        <RotateCcw className="w-4 h-4" /> Reset Roadmap
                    </button>
                 </div>
             </div>
             
             {/* Progress Bar */}
             <div className="mt-8">
                <div className="flex justify-between text-sm font-medium text-slate-600 mb-2">
                    <span>Course Progress</span>
                    <span>{progressPercent}%</span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div 
                        className="h-full bg-blue-600 transition-all duration-500 ease-out"
                        style={{ width: `${progressPercent}%` }}
                    />
                </div>
             </div>

             <div className="mt-6 flex flex-wrap gap-8">
               <div>
                 <div className="text-3xl font-bold text-blue-600">{totalModules}</div>
                 <div className="text-sm text-gray-500">Modules</div>
               </div>
               <div>
                 <div className="text-3xl font-bold text-green-600">{completedUnits.size} / {totalUnits}</div>
                 <div className="text-sm text-gray-500">Units Completed</div>
               </div>
             </div>
          </div>

          {/* ROADMAP GRID */}
          <div className="space-y-12">
            {Object.entries(groupedRoadmap).map(([categoryName, domains]) => (
              <div key={categoryName}>
                <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-3">
                  <Layers className="w-6 h-6 text-blue-600" />
                  {categoryName}
                </h2>

                <div className="grid gap-6">
                  {domains.map((domain) => (
                    <div key={domain.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                      
                      {/* Domain Header */}
                      <div className="p-6 bg-slate-50 border-b border-slate-100">
                        <h3 className="text-xl font-semibold text-gray-900">{domain.displayName}</h3>
                        <p className="text-sm text-gray-500 mt-1">{groupTopicsByModule(domain.topics).length} Modules</p>
                      </div>

                      {/* Modules List */}
                      <div className="divide-y divide-slate-100">
                        {groupTopicsByModule(domain.topics).map((module) => (
                          <div key={module.id} className="bg-white">
                            <div className="px-6 py-4 border-b border-slate-100">
                              <div className="flex items-center justify-between">
                                <h4 className="font-semibold text-gray-900">{module.title}</h4>
                                <span className="text-xs text-slate-400">
                                  {module.topics.length} topics
                                </span>
                              </div>
                            </div>

                            {/* Topics List */}
                            <div className="divide-y divide-slate-100">
                              {module.topics.map((topic) => {
                                const isActive = activeTopic === topic.id;
                                return (
                                  <div key={topic.id} className={`transition-colors ${isActive ? 'bg-blue-50/50' : 'bg-white'}`}>
                                    {/* Topic Row */}
                                    <div 
                                      onClick={() => handleTopicClick(topic.id)}
                                      className="p-4 flex items-center gap-4 cursor-pointer hover:bg-slate-50"
                                    >
                                      <div className={`p-2 rounded-lg ${isActive ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                                        {isActive ? <BookOpen className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                                      </div>
                                      <div className="flex-1">
                                        <h5 className="font-medium text-gray-900">{topic.name}</h5>
                                        <p className="text-xs text-gray-500 line-clamp-1">{topic.description}</p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {topic.difficulty && DIFFICULTY_CONFIG[topic.difficulty] && (
                                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${DIFFICULTY_CONFIG[topic.difficulty].bg} ${DIFFICULTY_CONFIG[topic.difficulty].color}`}>
                                            {DIFFICULTY_CONFIG[topic.difficulty].label}
                                          </span>
                                        )}
                                        <span className="text-xs font-medium text-slate-400">
                                          {topic.estimatedHours}h
                                        </span>
                                      </div>
                                    </div>

                                    {/* Expanded Units List */}
                                    {isActive && (
                                      <div className="px-4 pb-4 pl-[4.5rem] space-y-2 animate-fadeIn">
                                        {topic.units?.map((unit, i) => {
                                          const unitId = getUnitId(topic.id, i);
                                          const isCompleted = completedUnits.has(unitId);
                                          const isLocked = isUnitLocked(unitId);
                                          const isNext = !isCompleted && !isLocked;
                                          
                                          return (
                                            <div 
                                              key={i}
                                              onClick={(e) => handleUnitClick(unit, topic, domain.id, i, e)}
                                              className={`
                                                group flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all
                                                ${selectedUnit?.title === unit.title 
                                                  ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500' 
                                                  : isLocked 
                                                      ? 'border-slate-100 bg-slate-50 opacity-70'
                                                      : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                                }
                                              `}
                                            >
                                              <div className="flex items-center gap-3">
                                                {/* Status Icon */}
                                                {(() => {
                                                  const typeConfig = UNIT_TYPE_CONFIG[unit.type] || UNIT_TYPE_CONFIG.concept;
                                                  const TypeIcon = typeConfig.icon;
                                                  
                                                  if (isCompleted) {
                                                    return (
                                                      <div className="w-5 h-5 rounded-full flex items-center justify-center bg-green-100 text-green-600">
                                                        <CheckCircle className="w-3.5 h-3.5" />
                                                      </div>
                                                    );
                                                  }
                                                  if (isLocked) {
                                                    return (
                                                      <div className="w-5 h-5 rounded-full flex items-center justify-center bg-slate-200 text-slate-400">
                                                        <Lock className="w-3.5 h-3.5" />
                                                      </div>
                                                    );
                                                  }
                                                  return (
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${unit.isCapstone ? 'bg-yellow-100 text-yellow-600' : typeConfig.bg + ' ' + typeConfig.color}`}>
                                                      {unit.isCapstone ? <Trophy className="w-3.5 h-3.5" /> : <TypeIcon className="w-3.5 h-3.5" />}
                                                    </div>
                                                  );
                                                })()}

                                                <span className={`text-sm ${isCompleted ? 'text-gray-500 line-through' : isLocked ? 'text-slate-400' : unit.isCapstone ? 'text-yellow-700 font-semibold' : 'text-gray-700 font-medium'}`}>
                                                  {unit.title}
                                                </span>
                                              </div>
                                              
                                              {!isLocked && <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500" />}
                                            </div>
                                          )
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SIDEBAR DRAWER (Draggable) */}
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
            <div className="p-6">
              {/* Sidebar Header */}
              <div className="flex items-start justify-between mb-6 sticky top-0 bg-white/95 backdrop-blur-sm pt-0 pb-4 -mx-6 px-6 border-b border-slate-100 z-10">
                <div className="flex-1 min-w-0 pr-4">
                  <div className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
                    {selectedUnit.parentTopic}
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 leading-tight">
                    {selectedUnit.title}
                  </h2>
                </div>
                <button onClick={() => setIsSidebarOpen(false)} className="group p-2 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors" title="Close (ESC)">
                  <X className="w-5 h-5" />
                </button>
              </div>

            {/* Loading State */}
            {loadingContent ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                <p className="text-sm font-medium">Generating learning guide...</p>
              </div>
            ) : (
              <div className="space-y-8 animate-fadeIn pb-20">
                
                {/* Status Banner */}
                {selectedUnit.isLocked && !completedUnits.has(selectedUnit.id) && (
                   <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-3 text-amber-800 text-sm">
                       <Lock className="w-4 h-4 mt-0.5 flex-shrink-0" />
                       <p>This unit is currently locked. Please complete the previous units to unlock this content.</p>
                   </div>
                )}

                {/* Description */}
                {getUnitData(selectedUnit).description ? (
                  <>
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-3">
                        <FileText className="w-4 h-4 text-blue-500" /> Overview
                      </h3>
                      <p className="text-gray-600 text-sm leading-relaxed">
                        {getUnitData(selectedUnit).description}
                      </p>
                    </div>

                    {/* Key Takeaways */}
                    {getUnitData(selectedUnit).keyTakeaways && (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-3">
                          <Lightbulb className="w-4 h-4 text-amber-500" /> Key Takeaways
                        </h3>
                        <ul className="space-y-2">
                          {getUnitData(selectedUnit).keyTakeaways.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm text-gray-600">
                              <span className="mt-1.5 w-1 h-1 rounded-full bg-slate-400 flex-shrink-0" />
                              {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Code Snippet */}
                    {getUnitData(selectedUnit).exampleCode && (
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-3">
                          <Code className="w-4 h-4 text-purple-500" /> Example
                        </h3>
                        <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
                          <pre className="text-xs text-slate-50 font-mono">
                            {getUnitData(selectedUnit).exampleCode}
                          </pre>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-10 text-slate-500">
                    <p>No content available for this unit.</p>
                  </div>
                )}
              </div>
            )}
            
            {/* ACTION FOOTER */}
            {!loadingContent && getUnitData(selectedUnit).description && (
                <div className="absolute bottom-0 left-0 w-full p-4 bg-white border-t border-slate-100 z-20 pl-7">
                    {completedUnits.has(selectedUnit.id) ? (
                        <button 
                            onClick={handleToggleComplete}
                            disabled={isUpdating}
                            className="w-full py-3 bg-green-50 hover:bg-green-100 text-green-700 font-semibold rounded-xl transition-all border border-green-200 flex items-center justify-center gap-2"
                        >
                            {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                            Completed
                        </button>
                    ) : (
                        <button 
                            onClick={handleToggleComplete}
                            disabled={isUpdating || (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id))}
                            className={`w-full py-3 font-semibold rounded-xl transition-all shadow-sm flex items-center justify-center gap-2
                                ${selectedUnit.isLocked 
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                                    : 'bg-blue-600 hover:bg-blue-700 hover:shadow text-white'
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
            <div className="h-full flex items-center justify-center text-slate-400">
              Select a unit to view details
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
      `}</style>
    </div>
  );
};

export default InteractiveRoadmap;