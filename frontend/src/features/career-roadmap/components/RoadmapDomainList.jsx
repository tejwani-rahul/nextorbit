import React, { useState } from 'react';
import { Layers, BookOpen, CheckCircle, Navigation, ChevronDown } from 'lucide-react';

const RoadmapDomainList = ({
  groupedRoadmap,
  categoryColors,
  getDomainProgress,
  groupTopicsByModule,
  setActiveDomainId,
  completedUnits
}) => {
  const [showJumpMenu, setShowJumpMenu] = useState(false);

  return (
    <>
      {/* FLOATING JUMP-TO NAV */}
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

      {Object.entries(groupedRoadmap).map(([categoryName, domains], catIdx) => {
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
                              className={domainProg.percent === 100 ? 'stroke-emerald-500' : 'stroke-indigo-500'}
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
      })}
    </>
  );
};

export default RoadmapDomainList;