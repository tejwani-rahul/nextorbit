import { Sparkles, Lock, CheckCircle, ChevronRight, AlertCircle } from 'lucide-react';

/**
 * Step 2: Configure Tools
 * User selects their preferred tech stack from LLM-suggested domains.
 */
const StepConfigureTools = ({
  careerName,
  configuration,
  selectedTools,
  setSelectedTools,
  toggleTool,
  error,
  setCurrentStep,
  handlePreview
}) => {
  if (!configuration) {
    return (
      <div className="max-w-5xl mx-auto px-2 sm:px-0 text-center py-12">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-slate-500 font-semibold mb-4">Loading configuration...</p>
        <button
          onClick={() => setCurrentStep(1)}
          className="px-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition"
        >
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-2 sm:px-0">
      <div className="text-center mb-6 sm:mb-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2 tracking-tight">
          Customize Your {careerName} Tech Stack
        </h2>
        <p className="text-sm sm:text-base text-slate-500 px-2 sm:px-0 font-medium">
          {configuration.description}
        </p>
      </div>

    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-shadow p-5 sm:p-8">
      {/* NEW: Recommended Career Archetypes Quick Select */}
      {configuration.recommendedStacks && configuration.recommendedStacks.length > 0 && (
        <div className="mb-8 pb-8 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-3 mb-4">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">Career Paths</h3>
            </div>
            <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-[10px] sm:text-xs font-bold tracking-wider rounded-md uppercase">
              QUICK SELECT
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mb-4">
            Choose a pre-configured path or customize your own selection below
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4">
            {configuration.recommendedStacks.map((stack) => (
              <button
                key={stack.name}
                onClick={() => {
                  // Auto-select tools from the recommended stack
                  const newSelection = {};
                  Object.keys(configuration.domains || {}).forEach(domain => {
                    newSelection[domain] = [];
                  });

                  // Map stack tools to domains
                  stack.tools.forEach(tool => {
                    Object.entries(configuration.domains || {}).forEach(([domain, tools]) => {
                      if (tools.includes(tool)) {
                        newSelection[domain].push(tool);
                      }
                    });
                  });

                  setSelectedTools(newSelection);
                }}
                className="p-5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 transition-all text-left shadow-sm hover:shadow"
              >
                <h4 className="font-bold text-slate-900 mb-1">{stack.name}</h4>
                <p className="text-xs text-slate-500 font-medium mb-4 line-clamp-2">{stack.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {stack.tools.slice(0, 3).map(tool => (
                    <span key={tool} className="px-2 py-0.5 bg-white border border-slate-200 shadow-sm text-slate-600 text-[11px] font-semibold rounded-md">
                      {tool}
                    </span>
                  ))}
                  {stack.tools.length > 3 && (
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[11px] font-bold rounded-md">
                      +{stack.tools.length - 3}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
          <div className="text-xs font-semibold text-slate-400">
            💡 Click a path above to auto-populate your selection, then customize as needed
          </div>
        </div>
      )}

      {/* Locked Domains */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center space-x-2 mb-3 sm:mb-4">
          <Lock className="w-4 h-4 sm:w-5 sm:h-5 text-slate-500" />
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Core Fundamentals</h3>
          <span className="px-2.5 py-1 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] sm:text-xs font-bold tracking-wider rounded-md uppercase">
            REQUIRED
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm">
          <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 gap-3">
            {configuration.fundamentals?.map((fundamental) => (
              <div
                key={fundamental}
                className="flex items-center space-x-2.5 text-sm text-slate-700 font-semibold"
              >
                <CheckCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <span>{fundamental}</span>
              </div>
            )) || []}
          </div>
        </div>
      </div>

      {/* Configurable Tools */}
      <div className="space-y-6">
        {Object.entries(configuration.domains || {}).map(([category, tools]) => {
          // Deduplicate tools array to prevent duplicate key errors
          const uniqueTools = [...new Set(tools)];
          const selectedCount = selectedTools[category]?.length || 0;

          return (
            <div key={category}>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 capitalize tracking-tight">
                  {category}
                </h4>
                <span className="text-[10px] sm:text-xs font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
                  {selectedCount} selected
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3">
                {uniqueTools.map((tool) => {
                  const isSelected = selectedTools[category]?.includes(tool);
                  const isSuggested = configuration.defaultStack?.includes(tool);

                  return (
                    <button
                      key={tool}
                      onClick={() => toggleTool(category, tool)}
                      className={`
                        relative px-4 py-3 rounded-xl border transition-all text-sm font-semibold text-left shadow-sm
                        ${isSelected
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50'
                        }
                      `}
                    >
                      <div className="flex items-center justify-between">
                        <span>{tool}</span>
                        {isSelected && (
                          <CheckCircle className="w-4 h-4 text-indigo-600" />
                        )}
                      </div>
                      {isSuggested && !isSelected && (
                        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-amber-100 border border-amber-200 rounded-full flex items-center justify-center shadow-sm">
                          <Sparkles className="w-3 h-3 text-amber-600" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-2">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs sm:text-sm font-medium text-red-700">{error}</p>
        </div>
      )}

      <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 sm:space-x-4">
        <button
          onClick={() => setCurrentStep(1)}
          className="w-full sm:w-auto px-6 py-3.5 sm:py-3 text-slate-700 border border-slate-200 bg-white rounded-xl hover:bg-slate-50 transition-all font-semibold shadow-sm text-center"
        >
          Back
        </button>
        <button
          onClick={handlePreview}
          disabled={Object.values(selectedTools).every(arr => arr.length === 0)}
          className="w-full sm:w-auto px-8 py-3.5 sm:py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          <span>Preview Configuration</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  </div>
  );
};

export default StepConfigureTools;
