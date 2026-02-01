import React, { useState, useMemo } from 'react';
import { 
  Lock, CheckCircle, ChevronRight, Clock, Target, 
  BookOpen, Play, Award, RotateCcw, Sparkles, TrendingUp, Activity, Layers
} from 'lucide-react';

const InteractiveRoadmap = ({ roadmap, onReset }) => {
  const [completedTopics, setCompletedTopics] = useState(new Set());
  const [activeTopic, setActiveTopic] = useState(null);
  const [completedUnits, setCompletedUnits] = useState(new Set());

  // --- GROUPING LOGIC START ---
  // Updated to support explicit 'category' field from backend
  const groupedRoadmap = useMemo(() => {
    if (!roadmap?.domains) return {};

    const groups = {
      'Core Fundamentals': [], // Ensure fundamentals is always first
      'Uncategorized': []
    };

    roadmap.domains.forEach(domain => {
      // 1. Handle Fundamentals (Always keep at top)
      if (domain.id.includes('fundamentals')) {
        groups['Core Fundamentals'].push({ ...domain, displayName: domain.name });
        return;
      }

      // 2. NEW: Check for explicit 'category' field (New Backend Format)
      if (domain.category) {
        if (!groups[domain.category]) {
          groups[domain.category] = [];
        }
        groups[domain.category].push({ 
          ...domain, 
          // Use 'tool' if available, otherwise 'name' is already clean (e.g. "Python")
          displayName: domain.tool || domain.name 
        });
        return;
      }

      // 3. FALLBACK: Check for old "Category: Tool" pattern (Old Backend Format)
      if (domain.name.includes(':')) {
        const [category, tool] = domain.name.split(':').map(s => s.trim());
        if (!groups[category]) {
          groups[category] = [];
        }
        groups[category].push({ ...domain, displayName: tool });
      } else {
        // 4. Fallback for items with no category info
        groups['Uncategorized'].push({ ...domain, displayName: domain.name });
      }
    });

    // Cleanup empty groups
    if (groups['Uncategorized'].length === 0) delete groups['Uncategorized'];
    if (groups['Core Fundamentals'].length === 0) delete groups['Core Fundamentals'];
    
    return groups;
  }, [roadmap]);
  // --- GROUPING LOGIC END ---

  const toggleTopicComplete = (topicId, e) => {
    e.stopPropagation();
    setCompletedTopics(prev => {
      const next = new Set(prev);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  };

  const toggleUnitComplete = (unitId, e) => {
    e.stopPropagation();
    setCompletedUnits(prev => {
      const next = new Set(prev);
      if (next.has(unitId)) {
        next.delete(unitId);
      } else {
        next.add(unitId);
      }
      return next;
    });
  };

  const totalTopics = roadmap.domains.reduce((sum, d) => sum + d.topics.length, 0);
  const completedCount = completedTopics.size;
  const progressPercent = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;
  const totalHours = roadmap.totalEstimatedHours || roadmap.domains.reduce(
    (sum, d) => sum + d.topics.reduce((s, t) => s + (t.estimatedHours || 0), 0), 0
  );

  // Find next uncompleted topic
  const getNextTopic = () => {
    for (const domain of roadmap.domains) {
      for (const topic of domain.topics) {
        if (!completedTopics.has(topic.id)) {
          return { topic, domain };
        }
      }
    }
    return null;
  };

  const nextTopic = getNextTopic();

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 py-8 lg:py-12">
        
        {/* Hero Header */}
        <div className="bg-gradient-to-r from-white to-slate-50 rounded-3xl border border-slate-100 shadow-sm mb-8 lg:mb-12 overflow-hidden">
          <div className="p-6 lg:p-10">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <p className="text-xs uppercase tracking-[0.4em] text-gray-500">Your Learning Journey</p>
              </div>
              <h1 className="text-3xl lg:text-5xl font-semibold text-gray-900 mb-2">
                {roadmap.career}
              </h1>
              <p className="text-gray-600 text-lg">Master the skills that matter, one step at a time</p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                <div className="flex items-center gap-2 text-blue-600 mb-2">
                  <BookOpen className="w-5 h-5" />
                  <span className="text-xs font-medium uppercase tracking-wide">Modules</span>
                </div>
                <div className="text-3xl font-semibold text-gray-900">{roadmap.domains.length}</div>
              </div>

              <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                <div className="flex items-center gap-2 text-blue-600 mb-2">
                  <Target className="w-5 h-5" />
                  <span className="text-xs font-medium uppercase tracking-wide">Topics</span>
                </div>
                <div className="text-3xl font-semibold text-gray-900">{totalTopics}</div>
              </div>

              <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                <div className="flex items-center gap-2 text-blue-600 mb-2">
                  <Clock className="w-5 h-5" />
                  <span className="text-xs font-medium uppercase tracking-wide">Hours</span>
                </div>
                <div className="text-3xl font-semibold text-gray-900">{totalHours}</div>
              </div>

              <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
                <div className="flex items-center gap-2 text-blue-600 mb-2">
                  <TrendingUp className="w-5 h-5" />
                  <span className="text-xs font-medium uppercase tracking-wide">Progress</span>
                </div>
                <div className="text-3xl font-semibold text-gray-900">{progressPercent}%</div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                <span>{completedCount} of {totalTopics} completed</span>
                {progressPercent === 100 && (
                  <span className="flex items-center gap-1 text-green-600">
                    <Award className="w-4 h-4" />
                    Completed!
                  </span>
                )}
              </div>
              <div className="relative h-3 bg-slate-200 rounded-full overflow-hidden">
                <div 
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-600 to-blue-500 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Continue Learning Card */}
        {nextTopic && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-600" />
              Continue Your Journey
            </h2>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
              <div className="p-5 lg:p-6">
                <div className="flex items-center gap-2 text-blue-600 text-xs font-medium uppercase tracking-wider mb-2">
                  <Sparkles className="w-4 h-4" />
                  Next Up
                </div>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="text-sm text-gray-500 mb-1">
                      {/* Handle display name for next topic domain */}
                      {nextTopic.domain.tool || nextTopic.domain.displayName || nextTopic.domain.name}
                    </div>
                    <h3 className="text-xl lg:text-2xl font-semibold text-gray-900 mb-2">
                      {nextTopic.topic.name}
                    </h3>
                    <p className="text-gray-600 text-sm lg:text-base line-clamp-2">
                      {nextTopic.topic.description}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveTopic(nextTopic.topic.id);
                      setTimeout(() => {
                          document.getElementById(`topic-${nextTopic.topic.id}`)?.scrollIntoView({ 
                            behavior: 'smooth', 
                            block: 'center' 
                          });
                      }, 100);
                    }}
                    className="px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-5 h-5" />
                    Start Learning
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* GROUPED DOMAINS GRID */}
        <div className="space-y-12">
          {Object.entries(groupedRoadmap).map(([categoryName, domains]) => {
            // Calculate stats for the category header
            const catTotalTopics = domains.reduce((sum, d) => sum + d.topics.length, 0);
            const catCompletedTopics = domains.reduce((sum, d) => 
              sum + d.topics.filter(t => completedTopics.has(t.id)).length, 0
            );
            const catProgress = catTotalTopics > 0 ? Math.round((catCompletedTopics / catTotalTopics) * 100) : 0;

            return (
              <div key={categoryName} className="relative">
                {/* Category Header */}
                <div className="flex items-end justify-between mb-6 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                      {categoryName === 'Core Fundamentals' ? <BookOpen className="w-6 h-6 text-blue-600" /> : <Layers className="w-6 h-6 text-indigo-600" />}
                      {categoryName}
                    </h2>
                    <p className="text-gray-500 text-sm mt-1">
                      {domains.length} {domains.length === 1 ? 'Module' : 'Modules'} • {catTotalTopics} Topics
                    </p>
                  </div>
                  <div className="hidden sm:block text-right">
                    <div className="text-2xl font-bold text-gray-900">{catProgress}%</div>
                    <div className="text-xs text-gray-500 uppercase tracking-wide font-medium">Category Complete</div>
                  </div>
                </div>

                <div className="grid gap-6">
                  {domains.map((domain, index) => {
                    const domainCompletedCount = domain.topics.filter(t => completedTopics.has(t.id)).length;
                    const domainTotalCount = domain.topics.length;
                    const domainProgress = domainTotalCount > 0 ? Math.round((domainCompletedCount / domainTotalCount) * 100) : 0;
                    const isDomainComplete = domainCompletedCount === domainTotalCount && domainTotalCount > 0;
                    const domainHours = domain.topics.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);

                    return (
                      <div key={domain.id}>
                        {/* Domain Card */}
                        <div className={`
                          bg-white rounded-2xl border overflow-hidden transition-all duration-300
                          ${isDomainComplete 
                            ? 'border-green-200 shadow-sm' 
                            : domain.locked
                              ? 'border-blue-200 shadow-sm'
                              : 'border-slate-200 hover:border-slate-300 hover:shadow-md'
                          }
                        `}>
                          {/* Domain Header */}
                          <div className="p-5 lg:p-6 bg-gradient-to-r from-white to-slate-50">
                            <div className="flex items-center gap-4">
                              {/* Number Badge */}
                              <div className={`
                                flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center font-semibold text-lg
                                ${isDomainComplete
                                  ? 'bg-green-100 text-green-700'
                                  : domain.locked
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-slate-100 text-slate-700'
                                }
                              `}>
                                {isDomainComplete ? (
                                  <CheckCircle className="w-6 h-6" />
                                ) : domain.locked ? (
                                  <Lock className="w-6 h-6" />
                                ) : (
                                  index + 1
                                )}
                              </div>

                              {/* Domain Info */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <h3 className="text-xl lg:text-2xl font-semibold text-gray-900">
                                    {domain.displayName || domain.name}
                                  </h3>
                                  {domain.locked && (
                                    <span className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full uppercase tracking-wide">
                                      Essential
                                    </span>
                                  )}
                                  {isDomainComplete && (
                                    <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full uppercase tracking-wide flex items-center gap-1">
                                      <CheckCircle className="w-3 h-3" />
                                      Complete
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-4 text-sm text-gray-600">
                                  <span className="font-medium">{domain.topics.length} topics</span>
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-4 h-4" />
                                    {domainHours}h
                                  </span>
                                  <span className="font-medium text-blue-600">
                                    {domainCompletedCount}/{domainTotalCount} done
                                  </span>
                                </div>
                              </div>

                              {/* Progress Circle */}
                              <div className="hidden lg:flex items-center">
                                <div className="relative w-16 h-16">
                                  <svg className="w-16 h-16 transform -rotate-90">
                                    <circle
                                      cx="32"
                                      cy="32"
                                      r="28"
                                      stroke="currentColor"
                                      strokeWidth="4"
                                      fill="none"
                                      className="text-slate-200"
                                    />
                                    <circle
                                      cx="32"
                                      cy="32"
                                      r="28"
                                      stroke="currentColor"
                                      strokeWidth="4"
                                      fill="none"
                                      strokeDasharray={`${2 * Math.PI * 28}`}
                                      strokeDashoffset={`${2 * Math.PI * 28 * (1 - domainProgress / 100)}`}
                                      className={`transition-all duration-700 ${
                                        isDomainComplete ? 'text-green-500' : 'text-blue-600'
                                      }`}
                                      strokeLinecap="round"
                                    />
                                  </svg>
                                  <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-gray-900">
                                    {domainProgress}%
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Progress Bar Mobile */}
                            <div className="mt-4 lg:hidden">
                              <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isDomainComplete 
                                      ? 'bg-green-500' 
                                      : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${domainProgress}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Topics List */}
                          <div className="p-4 lg:p-5 space-y-3 bg-white">
                            {domain.topics.map((topic) => {
                              const isCompleted = completedTopics.has(topic.id);
                              const isActive = activeTopic === topic.id;

                              return (
                                <div
                                  key={topic.id}
                                  id={`topic-${topic.id}`}
                                  className={`
                                    relative rounded-xl border-2 transition-all duration-300 cursor-pointer
                                    ${isCompleted 
                                      ? 'bg-green-50 border-green-200' 
                                      : isActive 
                                        ? 'bg-blue-50 border-blue-300 shadow-sm' 
                                        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                                    }
                                  `}
                                  onClick={() => setActiveTopic(isActive ? null : topic.id)}
                                >
                                  <div className="p-4 lg:p-5">
                                    <div className="flex items-start gap-4">
                                      {/* Checkbox */}
                                      <button
                                        onClick={(e) => toggleTopicComplete(topic.id, e)}
                                        className={`
                                          mt-0.5 flex-shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all
                                          ${isCompleted 
                                            ? 'bg-green-500 border-green-500 text-white' 
                                            : 'border-slate-300 hover:border-blue-400 hover:bg-blue-50'
                                          }
                                        `}
                                      >
                                        {isCompleted && <CheckCircle className="w-4 h-4" />}
                                      </button>

                                      {/* Topic Content */}
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-4">
                                          <h4 className={`
                                            font-semibold text-base lg:text-lg
                                            ${isCompleted ? 'text-green-900 line-through' : 'text-gray-900'}
                                          `}>
                                            {topic.name}
                                          </h4>
                                          <div className="flex items-center gap-2 text-sm text-gray-600 flex-shrink-0">
                                            <Clock className="w-4 h-4" />
                                            <span className="font-medium">{topic.estimatedHours || 0}h</span>
                                          </div>
                                        </div>

                                        {/* Expanded Content */}
                                        {isActive && (
                                          <div className="mt-4 space-y-4 animate-fadeIn">
                                            <p className="text-gray-700 leading-relaxed">
                                              {topic.description}
                                            </p>

                                            {Array.isArray(topic.units) && topic.units.length > 0 && (
                                              <div>
                                                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
                                                  Units
                                                </div>
                                                <div className="space-y-2">
                                                  {topic.units.map((unit, unitIndex) => {
                                                    const unitId = unit.id || `${topic.id}-unit-${unitIndex + 1}`;
                                                    const unitCompleted = completedUnits.has(unitId);

                                                    return (
                                                      <div
                                                        key={unitId}
                                                        className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50"
                                                      >
                                                        <button
                                                          onClick={(e) => toggleUnitComplete(unitId, e)}
                                                          className={`
                                                            mt-0.5 flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all
                                                            ${unitCompleted
                                                              ? 'bg-green-500 border-green-500 text-white'
                                                              : 'border-slate-300 hover:border-blue-400 hover:bg-blue-50'
                                                            }
                                                          `}
                                                        >
                                                          {unitCompleted && <CheckCircle className="w-3 h-3" />}
                                                        </button>
                                                        <div className="min-w-0">
                                                          <div className={`text-sm font-medium ${unitCompleted ? 'text-green-800 line-through' : 'text-gray-900'}`}>
                                                            {unit.title}
                                                          </div>
                                                          {unit.type && (
                                                            <div className="text-xs text-gray-500 mt-1">
                                                              {unit.type}
                                                            </div>
                                                          )}
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              </div>
                                            )}
                                            
                                            {topic.prerequisites && topic.prerequisites.length > 0 && (
                                              <div>
                                                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
                                                  Prerequisites
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                  {topic.prerequisites.map((prereq, i) => (
                                                    <span
                                                      key={i}
                                                      className="px-3 py-1.5 bg-blue-100 text-blue-700 text-sm font-medium rounded-lg"
                                                    >
                                                      {prereq}
                                                    </span>
                                                  ))}
                                                </div>
                                              </div>
                                            )}

                                            <div className="flex gap-3 pt-2">
                                              <button 
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                }}
                                                className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all shadow-sm hover:shadow flex items-center gap-2"
                                              >
                                                <Play className="w-4 h-4" />
                                                Start Learning
                                              </button>
                                              
                                              {!isCompleted && (
                                                <button 
                                                  onClick={(e) => toggleTopicComplete(topic.id, e)}
                                                  className="px-5 py-2.5 bg-white border-2 border-slate-300 text-gray-700 font-semibold rounded-lg hover:border-green-500 hover:bg-green-50 hover:text-green-700 transition-all flex items-center gap-2"
                                                >
                                                  <CheckCircle className="w-4 h-4" />
                                                  Mark Complete
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        )}

                                        {/* Collapsed View Hint */}
                                        {!isActive && !isCompleted && (
                                          <div className="mt-2 text-sm text-gray-500 flex items-center gap-2">
                                            Click to view details
                                            <ChevronRight className="w-4 h-4" />
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Actions */}
        <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={onReset}
            className="w-full sm:w-auto px-8 py-3 bg-white border border-slate-300 text-gray-700 font-semibold rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-all shadow-sm flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-5 h-5" />
            Create New Roadmap
          </button>
          
          {progressPercent === 100 && (
            <button
              className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-green-600 to-green-500 text-white font-semibold rounded-lg hover:from-green-700 hover:to-green-600 transition-all shadow-sm hover:shadow flex items-center justify-center gap-2"
            >
              <Award className="w-5 h-5" />
              View Certificate
            </button>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }

        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>
    </div>
  );
};

export default InteractiveRoadmap;