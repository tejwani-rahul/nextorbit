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
}) => (
  <div className="max-w-5xl mx-auto px-2 sm:px-0">
    <div className="text-center mb-6 sm:mb-8">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
        Customize Your {careerName} Tech Stack
      </h2>
      <p className="text-sm sm:text-base text-gray-600 px-2 sm:px-0">
        {configuration.reasoning}
      </p>
    </div>

    <div className="bg-white rounded-2xl shadow-xl p-5 sm:p-8">
      {/* NEW: Recommended Career Archetypes Quick Select */}
      {configuration.recommendedStacks && configuration.recommendedStacks.length > 0 && (
        <div className="mb-8 pb-8 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-2 mb-4">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg sm:text-xl font-bold text-gray-900">Career Paths</h3>
            </div>
            <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded w-max">
              QUICK SELECT
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-600 mb-4">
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
                className="p-4 rounded-lg border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
              >
                <h4 className="font-semibold text-gray-900 mb-1">{stack.name}</h4>
                <p className="text-xs text-gray-600 mb-3">{stack.description}</p>
                <div className="flex flex-wrap gap-1">
                  {stack.tools.slice(0, 3).map(tool => (
                    <span key={tool} className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded">
                      {tool}
                    </span>
                  ))}
                  {stack.tools.length > 3 && (
                    <span className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded">
                      +{stack.tools.length - 3}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
          <div className="text-xs text-gray-500">
            💡 Click a path above to auto-populate your selection, then customize as needed
          </div>
        </div>
      )}

      {/* Locked Domains */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center space-x-2 mb-3 sm:mb-4">
          <Lock className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600" />
          <h3 className="text-lg sm:text-xl font-bold text-gray-900">Core Fundamentals</h3>
          <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-[10px] sm:text-xs font-semibold rounded">
            REQUIRED
          </span>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 sm:p-6">
          <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 gap-3">
            {configuration.fundamentals?.map((fundamental) => (
              <div
                key={fundamental}
                className="flex items-center space-x-2 text-sm text-gray-700"
              >
                <CheckCircle className="w-4 h-4 text-yellow-600 flex-shrink-0" />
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
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 capitalize">
                  {category}
                </h4>
                <span className="text-xs sm:text-sm text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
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
                        relative px-4 py-3 rounded-lg border-2 transition-all text-sm font-medium text-left
                        ${isSelected
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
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
                        <div className="absolute -top-2 -right-2 w-5 h-5 bg-yellow-400 rounded-full flex items-center justify-center">
                          <Sparkles className="w-3 h-3 text-yellow-900" />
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
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs sm:text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 sm:space-x-4">
        <button
          onClick={() => setCurrentStep(1)}
          className="w-full sm:w-auto px-6 py-3 sm:py-3 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-all font-medium text-center"
        >
          Back
        </button>
        <button
          onClick={handlePreview}
          disabled={Object.values(selectedTools).every(arr => arr.length === 0)}
          className="w-full sm:w-auto px-8 py-3.5 sm:py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-sm"
        >
          <span>Preview Configuration</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  </div>
);

export default StepConfigureTools;
