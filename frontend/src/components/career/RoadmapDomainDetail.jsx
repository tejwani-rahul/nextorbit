import React, { useRef } from 'react';
import {
  Lock, CheckCircle, ChevronRight, ChevronDown, Clock, BookOpen,
  Play, RotateCcw, Activity, Layers, X, FileText, Code, Lightbulb, Loader2, ArrowRight
} from 'lucide-react';

const RoadmapDomainDetail = ({
  activeDomainData,
  categoryName,
  activeCategoryColors,
  domainProg,
  groupTopicsByModule,
  getTopicProgress,
  completedUnits,
  isUnitLocked,
  getUnitId,
  selectedUnit,
  activeTopic,
  setActiveTopic,
  handleUnitClick,
  handleToggleComplete,
  isUpdating,
  handleGoToNextUnit,
  allUnitsLinear,
  loadingContent,
  getUnitData,
  hasResourceLinks,
  isSidebarOpen,
  setIsSidebarOpen,
  sidebarWidth,
  isResizing,
  handleMouseDown,
  handleDoubleClick,
  setActiveDomainId
}) => {
  return (
    <>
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
                <span>{activeDomainData.topics.length} Topics</span>
              </p>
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
              <div className="relative border-l-2 border-slate-100 ml-3.5 md:ml-4 space-y-6">
                {module.topics.map((topic, tIdx) => {
                  const isActive = activeTopic === topic.id;
                  const topicProg = getTopicProgress(topic);
                  const isCompleted = topicProg.percent === 100;

                  return (
                    <div key={topic.id} className="relative pl-8 md:pl-10">
                      {/* Timeline Node */}
                      <div 
                        className={`absolute left-0 top-5 -translate-x-[50%] w-7 h-7 rounded-full border-[3px] flex items-center justify-center transition-colors
                          ${isCompleted 
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-600' 
                              : isActive
                                ? `${activeCategoryColors.bg} ${activeCategoryColors.borderHeavy} ${activeCategoryColors.text}`
                                : 'bg-white border-slate-200 text-slate-400'
                          }
                        `}
                      >
                        {isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> : <span className="text-[11px] font-bold">{tIdx + 1}</span>}
                      </div>

                      {/* Topic Interactive Card */}
                      <div 
                        onClick={() => setActiveTopic(prev => prev === topic.id ? null : topic.id)}
                        className={`
                          group border rounded-2xl cursor-pointer transition-all duration-300 relative overflow-hidden
                          ${isActive 
                            ? `bg-white border-slate-300 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)]` 
                            : 'bg-white border-slate-200/80 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)] hover:border-slate-300'
                          }
                        `}
                      >
                        {/* Topic Header Info */}
                        <div className={`p-4 md:p-5 lg:p-6 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-all`}>
                          <div className="flex-1 w-full">
                            <div className={`text-[11px] font-bold tracking-widest uppercase mb-1.5 flex flex-wrap items-center gap-3 ${activeCategoryColors.text} opacity-80`}>
                               <span>Topic {tIdx + 1}</span>
                               {isCompleted && (
                                 <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                   <CheckCircle className="w-3 h-3" /> Done
                                 </span>
                               )}
                            </div>
                            <h3 className={`text-base md:text-lg lg:text-xl font-medium tracking-tight ${isActive ? 'text-black' : 'text-slate-900 group-hover:text-black'}`}>
                              {topic.name}
                            </h3>
                            <p className="text-[13px] text-slate-500 leading-relaxed mt-1.5 hidden md:block max-w-2xl line-clamp-2">{topic.description}</p>
                          </div>

                          {/* Stats pills */}
                          <div className="flex flex-row md:flex-col w-full md:w-auto items-center md:items-end justify-between md:justify-center gap-3 shrink-0 mt-4 md:mt-0">
                            <div className="flex items-center gap-4">
                              <button
                                onClick={(e) => handleQuickCompleteTopic(topic, e)}
                                disabled={isCompleted || Boolean(quickCompletingTopicId)}
                                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
                                  isCompleted
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 cursor-not-allowed'
                                    : quickCompletingTopicId === topic.id
                                      ? 'bg-slate-100 text-slate-600 border-slate-200 cursor-wait'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                                }`}
                                title="Quick complete topic for report testing"
                              >
                                {quickCompletingTopicId === topic.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle className="w-3.5 h-3.5" />
                                )}
                                <span>{isCompleted ? 'Completed' : 'Quick Complete'}</span>
                              </button>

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
                          <div className={`md:hidden absolute top-4 right-4 p-1.5 rounded-full transition-colors ${isActive ? `${activeCategoryColors.bg} ${activeCategoryColors.textMedium}` : 'bg-slate-50 text-slate-400'}`}>
                              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${isActive ? 'rotate-180' : ''}`} />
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
                                    {isSelected && <div className={`absolute left-[-1px] top-1/2 -translate-y-1/2 w-1 h-6 ${activeCategoryColors.progressFill} rounded-r-md`} />}
                                    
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
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ═══════════════ SIDEBAR DRAWER ═══════════════ */}
      <div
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
                <div className="sticky bottom-0 left-0 w-full p-4 md:p-5 bg-white/90 backdrop-blur-md border-t border-slate-200 z-20 pl-7 mt-auto flex-shrink-0 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)]">
                  {completedUnits.has(selectedUnit.id) ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        onClick={handleToggleComplete}
                        disabled={isUpdating || loadingContent}
                        className="flex-1 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded-xl transition-all border border-emerald-200 shadow-sm flex items-center justify-center gap-2"
                      >
                        {isUpdating || loadingContent ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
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
                      disabled={isUpdating || loadingContent || (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id))}
                      className={`w-full py-3.5 font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm
                        ${selectedUnit.isLocked
                          ? 'bg-slate-50 text-slate-400 cursor-not-allowed border border-slate-200'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 hover:shadow-md'
                        }
                      `}
                    >
                      {isUpdating || loadingContent ? <Loader2 className="w-5 h-5 animate-spin" /> :
                        selectedUnit.isLocked ? <Lock className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}
                      {selectedUnit.isLocked ? "Unit Locked" : "Mark as Complete"}
                    </button>
                  )}
                </div>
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
    </>
  );
};

export default RoadmapDomainDetail;