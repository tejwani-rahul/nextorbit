import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Lock, CheckCircle, ChevronRight, Clock, BookOpen, 
  Play, Award, RotateCcw, Sparkles, TrendingUp, 
  Activity, Layers, X, FileText, Code, Lightbulb, Loader2, GripVertical
} from 'lucide-react';
import axios from '../../api/axios';

const InteractiveRoadmap = ({ roadmap, onReset, blueprintId }) => {
  const [completedTopics, setCompletedTopics] = useState(new Set());
  const [activeTopic, setActiveTopic] = useState(null); // Which module is expanded
  const [completedUnits, setCompletedUnits] = useState(new Set());
  
  // Sidebar State
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loadingContent, setLoadingContent] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(400); // Draggable width
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);

  // Sidebar resize handlers
  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  // Double-click to reset to default width
  const handleDoubleClick = useCallback(() => {
    setSidebarWidth(400);
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (!isResizing) return;
    const newWidth = window.innerWidth - e.clientX;
    // Constrain between 320px and 900px
    if (newWidth >= 320 && newWidth <= 900) {
      setSidebarWidth(newWidth);
    }
  }, [isResizing]);

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

  // Attach/detach mouse event listeners for resize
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
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  // Keyboard shortcut: ESC to close sidebar
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isSidebarOpen) {
        setIsSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  // Local state to store enriched descriptions so we don't re-fetch
  // Structure: { "unit_title": { description: "...", ... } }
  const [contentCache, setContentCache] = useState({});


  // Debug log to check data structure
  React.useEffect(() => {
    console.log('📍 InteractiveRoadmap received:', {
      hasRoadmapProp: !!roadmap,
      hasRoadmapData: !!roadmap?.roadmapData,
      hasDomains: !!roadmap?.domains,
      roadmapDataDomains: roadmap?.roadmapData?.domains?.length,
      directDomains: roadmap?.domains?.length,
      roadmapKeys: roadmap ? Object.keys(roadmap) : []
    });
  }, [roadmap]);

  // --- GROUPING LOGIC (Same as before) ---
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

  // --- HANDLERS ---

  const handleTopicClick = (topicId) => {
    // Just toggle expansion
    setActiveTopic(activeTopic === topicId ? null : topicId);
  };

  const handleUnitClick = async (unit, topic, domainId, e) => {
    e.stopPropagation(); // Stop module from collapsing
    
    setSelectedUnit({ ...unit, parentTopic: topic.name });
    setIsSidebarOpen(true);

    // Check Cache
    if (contentCache[unit.title] || (unit.description && unit.description.length > 0)) {
       // Data already exists (either in prop or local cache)
       return; 
    }

    // Fetch Content
    setLoadingContent(true);
    try {
      const finalBlueprintId = blueprintId || roadmap._id || roadmap.id;
      
      console.log('🔍 Sending request with:', {
        blueprintId: finalBlueprintId,
        domainId,
        topicId: topic.id
      });
      
      const response = await axios.post('/roadmap/content', {
        blueprintId: finalBlueprintId,
        domainId,
        topicId: topic.id
      });

      const result = response.data;
      
      // Update Cache with ALL units returned (Bulk update)
      const newCache = { ...contentCache };
      result.data.units.forEach(u => {
        newCache[u.title] = u;
      });
      setContentCache(newCache);
      
      console.log('✅ Content loaded:', result.data.source);

    } catch (error) {
      console.error("Content Load Error:", error.response?.data || error.message);
    } finally {
      setLoadingContent(false);
    }
  };

  // Helper to merge prop data with cache data
  const getUnitData = (unit) => {
    return contentCache[unit.title] || unit;
  };

  // Progress logic... (Same as before)
  const totalTopics = roadmap.domains.reduce((sum, d) => sum + d.topics.length, 0);
  const completedCount = completedTopics.size;
  const progressPercent = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;
  const totalHours = roadmap.domains.reduce(
      (sum, d) => sum + d.topics.reduce((s, t) => s + (t.estimatedHours || 0), 0), 0
  );

  return (
    <div className="min-h-screen bg-slate-50 flex relative overflow-hidden">
      
      {/* MAIN CONTENT AREA */}
      <div className={`flex-1 transition-all duration-300 ${isSidebarOpen ? 'mr-[400px]' : ''}`}>
        <div className="max-w-5xl mx-auto px-4 py-8 lg:py-12">
          
          {/* Header & Stats */}
          <div className="bg-white rounded-3xl p-8 mb-12 border border-slate-200 shadow-sm">
             <h1 className="text-4xl font-bold text-gray-900 mb-2">{roadmap.career}</h1>
             <p className="text-gray-500">Estimated Time: {totalHours} Hours</p>
             <div className="mt-6 flex flex-wrap gap-8">
               <div>
                 <div className="text-3xl font-bold text-blue-600">{totalTopics}</div>
                 <div className="text-sm text-gray-500">Modules</div>
               </div>
               <div>
                 <div className="text-3xl font-bold text-green-600">{completedCount}</div>
                 <div className="text-sm text-gray-500">Completed</div>
               </div>
               <div>
                 <div className="text-3xl font-bold text-purple-600">{progressPercent}%</div>
                 <div className="text-sm text-gray-500">Progress</div>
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
                  {domains.map((domain, index) => (
                    <div key={domain.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                      
                      {/* Domain Header */}
                      <div className="p-6 bg-slate-50 border-b border-slate-100">
                        <h3 className="text-xl font-semibold text-gray-900">{domain.displayName}</h3>
                        <p className="text-sm text-gray-500 mt-1">{domain.topics.length} Modules</p>
                      </div>

                      {/* Topics List */}
                      <div className="divide-y divide-slate-100">
                        {domain.topics.map((topic) => {
                          const isActive = activeTopic === topic.id;
                          return (
                            <div key={topic.id} className={`transition-colors ${isActive ? 'bg-blue-50/50' : 'bg-white'}`}>
                              
                              {/* Module Row (Click to Expand) */}
                              <div 
                                onClick={() => handleTopicClick(topic.id)}
                                className="p-4 flex items-center gap-4 cursor-pointer hover:bg-slate-50"
                              >
                                <div className={`p-2 rounded-lg ${isActive ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                                  {isActive ? <BookOpen className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                                </div>
                                <div className="flex-1">
                                  <h4 className="font-medium text-gray-900">{topic.name}</h4>
                                  <p className="text-xs text-gray-500 line-clamp-1">{topic.description}</p>
                                </div>
                                <div className="text-xs font-medium text-slate-400">
                                  {topic.estimatedHours}h
                                </div>
                              </div>

                              {/* Expanded Units List */}
                              {isActive && (
                                <div className="px-4 pb-4 pl-[4.5rem] space-y-2 animate-fadeIn">
                                  {topic.units?.map((unit, i) => {
                                    const unitId = unit.id || `${topic.id}-unit-${i}`;
                                    const isCompleted = completedUnits.has(unitId);
                                    
                                    return (
                                      <div 
                                        key={i}
                                        onClick={(e) => handleUnitClick(unit, topic, domain.id, e)}
                                        className={`
                                          group flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all
                                          ${selectedUnit?.title === unit.title 
                                            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500' 
                                            : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                          }
                                        `}
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className={`
                                            w-2 h-2 rounded-full 
                                            ${isCompleted ? 'bg-green-500' : 'bg-slate-300 group-hover:bg-blue-400'}
                                          `} />
                                          <span className={`text-sm ${isCompleted ? 'text-gray-400 line-through' : 'text-gray-700 font-medium'}`}>
                                            {unit.title}
                                          </span>
                                        </div>
                                        
                                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500" />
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
      </div>

      {/* SIDEBAR DRAWER */}
      <div 
        ref={sidebarRef}
        style={{ width: isSidebarOpen ? sidebarWidth : 0 }}
        className={`
          fixed top-0 right-0 h-full bg-white shadow-2xl transform z-[70] border-l border-slate-200 overflow-hidden
          ${isResizing ? '' : 'transition-all duration-300 ease-in-out'}
          ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        {/* Resize Handle - Enhanced with visual indicator */}
        <div 
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          className={`
            group absolute left-0 top-0 h-full w-3 cursor-ew-resize z-10
            flex items-center justify-center
            hover:bg-gradient-to-r hover:from-blue-500/20 hover:to-transparent
            ${isResizing ? 'bg-gradient-to-r from-blue-500/30 to-transparent' : ''}
          `}
          title="Drag to resize • Double-click to reset"
        >
          {/* Grip indicator - always visible */}
          <div className={`
            flex flex-col gap-1 items-center transition-all duration-200
            ${isResizing ? 'opacity-100 scale-110' : 'opacity-60 group-hover:opacity-100'}
          `}>
            <div className="w-1 h-1 rounded-full bg-slate-400 group-hover:bg-blue-500" />
            <div className="w-1 h-1 rounded-full bg-slate-400 group-hover:bg-blue-500" />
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
                {/* Close Button */}
                <button 
                  onClick={() => setIsSidebarOpen(false)}
                  className="group p-2 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
                  title="Close (ESC)"
                >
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
              <div className="space-y-8 animate-fadeIn">
                
                {/* Description */}
                {getUnitData(selectedUnit).description ? (
                  <>
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-3">
                        <FileText className="w-4 h-4 text-blue-500" />
                        Overview
                      </h3>
                      <p className="text-gray-600 text-sm leading-relaxed">
                        {getUnitData(selectedUnit).description}
                      </p>
                    </div>

                    {/* Key Takeaways */}
                    {getUnitData(selectedUnit).keyTakeaways && (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 mb-3">
                          <Lightbulb className="w-4 h-4 text-amber-500" />
                          Key Takeaways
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
                          <Code className="w-4 h-4 text-purple-500" />
                          Example
                        </h3>
                        <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
                          <pre className="text-xs text-slate-50 font-mono">
                            {getUnitData(selectedUnit).exampleCode}
                          </pre>
                        </div>
                      </div>
                    )}

                    {/* Action Button */}
                    <div className="pt-6 border-t border-slate-100">
                       <button className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all shadow-sm hover:shadow flex items-center justify-center gap-2">
                         <CheckCircle className="w-4 h-4" />
                         Mark Unit Complete
                       </button>
                    </div>
                  </>
                ) : (
                  // Fallback if API returned but no content found
                  <div className="text-center py-10 text-slate-500">
                    <p>No content available for this unit.</p>
                  </div>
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