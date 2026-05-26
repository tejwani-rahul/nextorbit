import React from 'react';
import {
  Lock, CheckCircle, ChevronRight, ChevronDown, Clock, BookOpen,
  Play, Layers, X, FileText, Code, Lightbulb, Loader2, ArrowRight, ExternalLink, PanelRightClose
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
  handleQuickCompleteTopic,
  quickCompletingTopicId,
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
      <div className="roadmap-category-animate overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 p-4 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() => setActiveDomainId(null)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <ChevronRight className="h-4 w-4 rotate-180" />
              Back to Domains
            </button>
            <div className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold ${activeCategoryColors.text}`}>
              <Layers className="h-3.5 w-3.5" />
              {categoryName}
            </div>
          </div>
        </div>

        <div className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white p-6 md:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${activeCategoryColors.border} ${activeCategoryColors.bg}`}>
                <BookOpen className={`h-5 w-5 ${activeCategoryColors.icon}`} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 md:text-2xl">{activeDomainData.displayName}</h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                  <span>{groupTopicsByModule(activeDomainData.topics).length} Modules</span>
                  <span className="text-slate-300">•</span>
                  <span>{activeDomainData.topics.length} Topics</span>
                </p>
              </div>
            </div>
            <div className="w-full md:w-64">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span>Domain Progress</span>
                <span className={activeCategoryColors.text}>{domainProg.percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full ${activeCategoryColors.progressFill} transition-all duration-700`} style={{ width: `${domainProg.percent}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 pt-4 md:p-8 lg:p-10">
          {groupTopicsByModule(activeDomainData.topics).map((module, mIdx) => (
            <div key={module.id} className="mb-10 last:mb-0">
              <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                    {mIdx + 1}
                  </span>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500">
                    Module {mIdx + 1}
                  </h4>
                </div>
                <div className="hidden h-px flex-1 bg-slate-100 sm:block" />
                <h3 className="text-lg font-bold text-slate-800 md:text-xl">{module.title}</h3>
              </div>

              <div className="relative ml-3.5 space-y-6 border-l-2 border-slate-100 md:ml-4">
                {module.topics.map((topic, tIdx) => {
                  const isActive = activeTopic === topic.id;
                  const topicProg = getTopicProgress(topic);
                  const isCompleted = topicProg.percent === 100;

                  return (
                    <div key={topic.id} className="relative pl-8 md:pl-10">
                      <div
                        className={`absolute left-0 top-5 flex h-7 w-7 -translate-x-[50%] items-center justify-center rounded-full border-[3px] transition-colors ${
                          isCompleted
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-600'
                            : isActive
                              ? `${activeCategoryColors.bg} ${activeCategoryColors.borderHeavy} ${activeCategoryColors.text}`
                              : 'border-slate-200 bg-white text-slate-400'
                        }`}
                      >
                        {isCompleted ? <CheckCircle className="h-3.5 w-3.5" /> : <span className="text-[11px] font-bold">{tIdx + 1}</span>}
                      </div>

                      <div
                        onClick={() => setActiveTopic((prev) => (prev === topic.id ? null : topic.id))}
                        className={`group relative cursor-pointer overflow-hidden rounded-2xl border transition-all duration-300 ${
                          isActive
                            ? 'border-slate-300 bg-white shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)]'
                            : 'border-slate-200/80 bg-white shadow-[0_4px_20px_-4px_rgba(0,0,0,0.02)] hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.06)]'
                        }`}
                      >
                        <div className="flex flex-col justify-between gap-4 p-4 transition-all md:flex-row md:items-start md:p-5 lg:p-6">
                          <div className="w-full flex-1">
                            <div className={`mb-1.5 flex flex-wrap items-center gap-3 text-[11px] font-bold uppercase tracking-widest ${activeCategoryColors.text} opacity-80`}>
                              <span>Topic {tIdx + 1}</span>
                              {isCompleted && (
                                <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700">
                                  <CheckCircle className="h-3 w-3" /> Done
                                </span>
                              )}
                            </div>
                            <h3 className={`text-base font-medium tracking-tight md:text-lg lg:text-xl ${isActive ? 'text-black' : 'text-slate-900 group-hover:text-black'}`}>
                              {topic.name}
                            </h3>
                            <p className="mt-1.5 hidden max-w-2xl text-[13px] leading-relaxed text-slate-500 line-clamp-2 md:block">{topic.description}</p>
                          </div>

                          <div className="mt-4 flex w-full shrink-0 flex-row items-center justify-between gap-3 md:mt-0 md:w-auto md:flex-col md:items-end md:justify-center">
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
                            <ChevronDown className={`hidden h-5 w-5 transition-transform duration-300 md:block ${activeCategoryColors.textMedium} ${isActive ? 'rotate-180' : ''}`} />
                          </div>
                          <div className={`absolute right-4 top-4 rounded-full p-1.5 transition-colors md:hidden ${isActive ? `${activeCategoryColors.bg} ${activeCategoryColors.textMedium}` : 'bg-slate-50 text-slate-400'}`}>
                            <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${isActive ? 'rotate-180' : ''}`} />
                          </div>
                        </div>

                        {!isActive && topicProg.percent > 0 && topicProg.percent < 100 && (
                          <div className="px-5 pb-5">
                            <div className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 p-1.5">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                                <div className={`h-full rounded-full ${activeCategoryColors.progressFill} transition-all duration-700`} style={{ width: `${topicProg.percent}%` }} />
                              </div>
                              <span className={`pr-2 text-xs font-bold ${activeCategoryColors.text}`}>{topicProg.percent}%</span>
                            </div>
                          </div>
                        )}

                        <div className={`grid transition-all duration-300 ease-in-out ${isActive ? 'grid-rows-[1fr] border-t border-slate-200 bg-slate-50/50 opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                          <div className="overflow-hidden">
                            <div className="space-y-2 p-4 md:p-5">
                              <div className="mb-3 flex items-center gap-1.5 pl-1 text-xs font-bold uppercase tracking-widest text-slate-600">
                                <BookOpen className="h-3.5 w-3.5 text-slate-400" /> Lessons
                              </div>

                              {topic.units?.map((unit, i) => {
                                const unitId = getUnitId(topic.id, i);
                                const isComplete = completedUnits.has(unitId);
                                const isLocked = isUnitLocked(unitId);
                                const isSelected = selectedUnit?.id === unitId;

                                return (
                                  <div
                                    key={i}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUnitClick(unit, topic, activeDomainData.id, i, e);
                                    }}
                                    className={`group/unit relative flex cursor-pointer items-center rounded-xl border p-2.5 text-sm transition-all sm:px-3 ${
                                      isSelected
                                        ? `${activeCategoryColors.bg} ${activeCategoryColors.borderActive} ${activeCategoryColors.textDark} shadow-sm ring-1 ${activeCategoryColors.ring}`
                                        : isLocked
                                          ? 'border-transparent bg-transparent text-slate-400 hover:bg-slate-100/50'
                                          : isComplete
                                            ? 'border-slate-200 bg-white text-slate-700 shadow-sm hover:border-emerald-200 hover:bg-emerald-50'
                                            : 'border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    {isSelected && <div className={`absolute left-[-1px] top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-md ${activeCategoryColors.progressFill}`} />}

                                    <div
                                      className={`mr-3 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md transition-colors ${
                                        isSelected
                                          ? `${activeCategoryColors.textMedium} border ${activeCategoryColors.border} bg-white shadow-sm`
                                          : isComplete
                                            ? 'bg-emerald-50 text-emerald-500'
                                            : isLocked
                                              ? 'text-slate-300'
                                              : `${activeCategoryColors.textMedium} ${activeCategoryColors.bgSoft} ${activeCategoryColors.hoverTextUnit} ${activeCategoryColors.hoverBgUnit}`
                                      }`}
                                    >
                                      {isComplete ? (
                                        <CheckCircle className="h-4 w-4" />
                                      ) : isLocked ? (
                                        <Lock className="h-3.5 w-3.5" />
                                      ) : (
                                        <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1 pr-3">
                                      <h6
                                        className={`truncate text-[13px] font-medium transition-colors ${
                                          isSelected
                                            ? `${activeCategoryColors.textDark} font-semibold`
                                            : isLocked
                                              ? 'text-slate-400'
                                              : isComplete
                                                ? 'text-slate-500 line-through decoration-slate-300'
                                                : `text-slate-700 ${activeCategoryColors.hoverTextUnit}`
                                        }`}
                                      >
                                        {unit.title}
                                      </h6>
                                    </div>

                                    <div className="flex-shrink-0 pl-2">
                                      {!isLocked && (
                                        <div
                                          className={`flex h-7 w-7 items-center justify-center rounded-md border transition-all duration-300 ${
                                            isSelected
                                              ? `${activeCategoryColors.accent} ${activeCategoryColors.borderHeavy} translate-x-1 text-white shadow-sm`
                                              : `border-slate-200 bg-white text-slate-300 ${activeCategoryColors.hoverTextUnit} ${activeCategoryColors.hoverBorderUnit} group-hover/unit:translate-x-1 group-hover/unit:shadow-sm`
                                          }`}
                                        >
                                          <ChevronRight className="h-4 w-4" />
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

      <div
        style={{ width: isSidebarOpen ? sidebarWidth : 0 }}
        className={`fixed right-0 top-0 z-[70] h-full transform overflow-hidden border-l border-slate-200 bg-white shadow-2xl ${
          isResizing ? '' : 'transition-all duration-300 ease-in-out'
        } ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}
        aria-hidden={!isSidebarOpen}
      >
        <div
          onMouseDown={handleMouseDown}
          onDoubleClick={handleDoubleClick}
          className={`group absolute left-0 top-0 z-10 flex h-full w-3 cursor-ew-resize items-center justify-center hover:bg-gradient-to-r hover:from-indigo-500/20 hover:to-transparent ${
            isResizing ? 'bg-gradient-to-r from-indigo-500/30 to-transparent' : ''
          }`}
          title="Drag to resize • Double-click to reset"
        >
          <div className={`flex flex-col items-center gap-1 transition-all duration-200 ${isResizing ? 'scale-110 opacity-100' : 'opacity-60 group-hover:opacity-100'}`}>
            <div className="h-1 w-1 rounded-full bg-slate-400 group-hover:bg-indigo-500" />
            <div className="h-1 w-1 rounded-full bg-slate-400 group-hover:bg-indigo-500" />
            <div className="h-1 w-1 rounded-full bg-slate-400 group-hover:bg-indigo-500" />
          </div>
        </div>

        {isResizing && (
          <div className="absolute left-6 top-4 z-20 rounded bg-slate-900/80 px-2 py-1 font-mono text-xs text-white">
            {sidebarWidth}px
          </div>
        )}

        <div className="relative h-full overflow-y-auto">
          <div className="pointer-events-none sticky right-0 top-0 z-50 flex justify-end p-4">
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-500 shadow-sm backdrop-blur-md transition-all hover:bg-slate-100 hover:text-slate-800"
              title="Close (ESC)"
              aria-label="Close lesson panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectedUnit ? (
            <div className="-mt-14 flex h-full flex-col">
              <div className="border-b border-slate-100 px-5 pb-4 pt-4 md:px-6">
                <div className="flex flex-col gap-2">
                  <div className="inline-flex w-max items-center gap-1.5 rounded-md border border-indigo-100/50 bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-indigo-600">
                    <BookOpen className="h-3.5 w-3.5" />
                    {selectedUnit.parentTopic}
                  </div>
                  <h2 className="pr-8 text-xl font-bold leading-snug text-slate-800 md:text-2xl">
                    {selectedUnit.title}
                  </h2>
                </div>
              </div>

              <div className="p-5 pb-28 pt-5 md:p-6">
                {loadingContent ? (
                  <div className="space-y-8 py-4">
                    <div className="space-y-3">
                      <div className="relative block h-4 w-full overflow-hidden rounded bg-slate-100/80">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent" />
                      </div>
                      <div className="relative block h-4 w-5/6 overflow-hidden rounded bg-slate-100/80">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent" />
                      </div>
                      <div className="relative block h-4 w-4/6 overflow-hidden rounded bg-slate-100/80">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent" />
                      </div>
                    </div>
                    <div className="relative mt-8 block h-5 w-1/3 overflow-hidden rounded bg-slate-100/80">
                      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-200/60 to-transparent" />
                    </div>
                  </div>
                ) : (
                  <div className="roadmap-units-animate space-y-8">
                    {selectedUnit.isLocked && !completedUnits.has(selectedUnit.id) && (
                      <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 shadow-sm">
                        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm">
                          <Lock className="h-4 w-4 text-slate-400" />
                        </div>
                        <p className="pt-2 font-medium">Please complete the preceding units to unlock this content.</p>
                      </div>
                    )}

                    {getUnitData(selectedUnit).description ? (
                      <>
                        <div className="prose prose-slate max-w-none prose-sm md:prose-base">
                          <p className="leading-relaxed text-slate-600">{getUnitData(selectedUnit).description}</p>
                        </div>

                        {getUnitData(selectedUnit).keyTakeaways && (
                          <div className="relative overflow-hidden rounded-2xl border border-emerald-100/50 bg-emerald-50/50 p-5 md:p-6">
                            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-100/30 blur-3xl" />
                            <h3 className="relative mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-800">
                              <Lightbulb className="h-4 w-4 text-emerald-600" /> Key Takeaways
                            </h3>
                            <ul className="relative space-y-3">
                              {getUnitData(selectedUnit).keyTakeaways.map((point, idx) => (
                                <li key={idx} className="flex items-start gap-3 text-[15px] text-emerald-900/80">
                                  <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-emerald-400 shadow-sm" />
                                  <span className="leading-relaxed">{point}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {getUnitData(selectedUnit).exampleCode && (
                          <div className="mt-8">
                            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-700">
                              <Code className="h-4 w-4 text-indigo-500" /> Code Example
                            </h3>
                            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#0f111a] p-5 shadow-xl shadow-slate-900/5">
                              <pre className="font-mono text-[13px] leading-loose text-slate-300">
                                <code>{getUnitData(selectedUnit).exampleCode}</code>
                              </pre>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="py-16 text-center">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50">
                          <FileText className="h-6 w-6 text-slate-300" />
                        </div>
                        <p className="text-[15px] font-medium text-slate-600">No detailed content available for this unit yet.</p>
                      </div>
                    )}

                    {(() => {
                      const unitData = getUnitData(selectedUnit);
                      const resources = unitData.resources || {};
                      const videos = Array.isArray(resources.videos) ? resources.videos : [];
                      const documentation = Array.isArray(resources.documentation) ? resources.documentation : [];
                      const tutorials = Array.isArray(resources.tutorials) ? resources.tutorials : [];
                      const shouldShowSection = hasResourceLinks(unitData);

                      if (!shouldShowSection) return null;

                      return (
                        <div className="relative mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-5 md:p-6">
                          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-indigo-100/30 blur-3xl" />
                          <h3 className="relative mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-700">
                            <BookOpen className="h-4 w-4 text-indigo-600" /> Resources
                          </h3>

                          {(videos.length > 0 || documentation.length > 0 || tutorials.length > 0) ? (
                            <div className="relative grid gap-4 md:grid-cols-3">
                              <div>
                                <p className="mb-2 text-sm font-semibold text-slate-900">Watch</p>
                                <div className="space-y-1.5">
                                  {videos.slice(0, 3).map((item, idx) => (
                                    <a key={`${item.url || item.title || 'video'}-${idx}`} href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-indigo-700 hover:underline">
                                      <ExternalLink className="h-3 w-3" />
                                      {item.title || 'Video resource'}
                                    </a>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <p className="mb-2 text-sm font-semibold text-slate-900">Read</p>
                                <div className="space-y-1.5">
                                  {documentation.slice(0, 3).map((item, idx) => (
                                    <a key={`${item.url || item.title || 'doc'}-${idx}`} href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-indigo-700 hover:underline">
                                      <ExternalLink className="h-3 w-3" />
                                      {item.title || 'Documentation'}
                                    </a>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <p className="mb-2 text-sm font-semibold text-slate-900">Practice</p>
                                <div className="space-y-1.5">
                                  {tutorials.slice(0, 3).map((item, idx) => (
                                    <a key={`${item.url || item.title || 'tutorial'}-${idx}`} href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-indigo-700 hover:underline">
                                      <ExternalLink className="h-3 w-3" />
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

              <div className="sticky bottom-0 left-0 z-20 mt-auto w-full flex-shrink-0 border-t border-slate-200 bg-white/90 p-4 pl-7 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)] backdrop-blur-md md:p-5">
                {completedUnits.has(selectedUnit.id) ? (
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      onClick={handleToggleComplete}
                      disabled={isUpdating || loadingContent}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-3 font-semibold text-emerald-800 shadow-sm transition-all hover:bg-emerald-100"
                    >
                      {isUpdating || loadingContent ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                      Completed ✓
                    </button>
                    {allUnitsLinear.findIndex((u) => u.id === selectedUnit.id) < allUnitsLinear.length - 1 && (
                      <button
                        onClick={handleGoToNextUnit}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-[15px] font-semibold text-white shadow-sm shadow-indigo-200 transition-all hover:bg-indigo-700"
                      >
                        Next Unit <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={handleToggleComplete}
                    disabled={isUpdating || loadingContent || (selectedUnit.isLocked && !completedUnits.has(selectedUnit.id))}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 font-bold shadow-sm transition-all ${
                      selectedUnit.isLocked
                        ? 'cursor-not-allowed border border-slate-200 bg-slate-50 text-slate-400'
                        : 'bg-indigo-600 text-white shadow-indigo-200 hover:bg-indigo-700 hover:shadow-md'
                    }`}
                  >
                    {isUpdating || loadingContent ? <Loader2 className="h-5 w-5 animate-spin" /> : selectedUnit.isLocked ? <Lock className="h-5 w-5" /> : <CheckCircle className="h-5 w-5" />}
                    {selectedUnit.isLocked ? 'Unit Locked' : 'Mark as Complete'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-slate-400">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <BookOpen className="h-6 w-6 text-slate-300" />
              </div>
              <p className="text-center text-sm">Select a lesson to view its content</p>
              <p className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
                <PanelRightClose className="h-3.5 w-3.5" />
                Lessons open in this side panel
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default RoadmapDomainDetail;