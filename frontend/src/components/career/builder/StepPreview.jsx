import { Lock, Rocket, AlertCircle, Zap } from 'lucide-react';

/**
 * Step 3: Preview Configuration
 * User reviews their selections, sees validation feedback, and triggers generation.
 */
const StepPreview = ({
  careerName,
  configuration,
  selectedTools,
  validationErrors,
  validationWarnings,
  suggestedFixes,
  handleApplyFixes,
  error,
  setCurrentStep,
  roadmaps,
  setExistingEnrollment,
  handleGenerateRoadmap
}) => (
  <div className="max-w-3xl mx-auto px-2 sm:px-0">
    <div className="text-center mb-6 sm:mb-8">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
        Review Your Configuration
      </h2>
      <p className="text-sm sm:text-base text-gray-600 px-2 sm:px-0">
        Confirm your selections before generating the roadmap
      </p>
    </div>

    <div className="bg-white rounded-2xl shadow-xl p-5 sm:p-8">
      <div className="mb-5 sm:mb-6">
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-1 sm:mb-2">Career Goal</h3>
        <p className="text-lg sm:text-xl text-indigo-600 font-medium">{careerName}</p>
      </div>

      <div className="mb-5 sm:mb-6">
        <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Core Fundamentals</h3>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 sm:p-4">
          <div className="flex flex-wrap gap-2">
            {configuration.fundamentals?.map((fundamental) => (
              <span
                key={fundamental}
                className="px-2 sm:px-3 py-1 bg-yellow-100 text-yellow-800 text-xs sm:text-sm font-medium rounded-full flex items-center space-x-1"
              >
                <Lock className="w-3 h-3 flex-shrink-0" />
                <span>{fundamental}</span>
              </span>
            )) || []}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {Object.entries(selectedTools).map(([category, tools]) => {
          if (tools.length === 0) return null;

          return (
            <div key={category}>
              <h4 className="text-xs sm:text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
                {category}
              </h4>
              <div className="flex flex-wrap gap-2">
                {tools.map((tool) => (
                  <span
                    key={tool}
                    className="px-2 sm:px-3 py-1 bg-indigo-100 text-indigo-700 text-xs sm:text-sm font-medium rounded-full"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Configuration JSON Preview */}
      <details className="mt-5 sm:mt-6">
        <summary className="cursor-pointer text-xs sm:text-sm text-gray-600 hover:text-gray-900 font-medium">
          View JSON Configuration
        </summary>
        <pre className="mt-2 p-3 sm:p-4 bg-gray-50 rounded-lg text-[10px] sm:text-xs overflow-x-auto border border-gray-100">
          {JSON.stringify({ careerName, selectedTools }, null, 2)}
        </pre>
      </details>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div className="mt-5 sm:mt-6 p-3 sm:p-4 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-start space-x-2 mb-2">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 mt-0.5 flex-shrink-0" />
            <h4 className="text-sm sm:text-base font-semibold text-red-900">Validation Errors</h4>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1">
            {validationErrors.map((err, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-red-700">• {err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Suggested Auto-Fixes */}
      {suggestedFixes.length > 0 && (
        <div className="mt-4 p-3 sm:p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start space-x-2 mb-3">
            <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm sm:text-base font-semibold text-blue-900">Quick Fixes Available</h4>
              <p className="text-[10px] sm:text-xs text-blue-700 mt-1">We can auto-select missing tools to complete your stack:</p>
            </div>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1 mb-3">
            {suggestedFixes.map((fix, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-blue-700">
                • Add <span className="font-semibold">{fix.tool}</span> to {fix.domain} - {fix.reason}
              </li>
            ))}
          </ul>
          <button
            onClick={handleApplyFixes}
            className="w-full sm:w-auto px-4 py-2 sm:py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            ✨ Apply Auto-Fixes
          </button>
        </div>
      )}

      {/* Validation Warnings */}
      {validationWarnings.length > 0 && (
        <div className="mt-4 p-3 sm:p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div className="flex items-start space-x-2 mb-2">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
            <h4 className="text-sm sm:text-base font-semibold text-yellow-900">Suggestions</h4>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1">
            {validationWarnings.map((warn, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-yellow-700">• {warn}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="mt-5 sm:mt-6 p-3 sm:p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs sm:text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 sm:space-x-4">
        <button
          onClick={() => setCurrentStep(2)}
          className="w-full sm:w-auto px-6 py-3 sm:py-3 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-all font-medium text-center"
        >
          Back to Edit
        </button>
        <button
          onClick={() => {
            // Check if user is already enrolled in this career before generating
            const trimmedName = careerName.trim().toLowerCase();
            const match = roadmaps?.find(r =>
              r.careerName?.toLowerCase() === trimmedName && r.status === 'active'
            );
            if (match) {
              setExistingEnrollment(match);
              setCurrentStep(4);
            } else {
              setExistingEnrollment(null);
              setCurrentStep(4);
              handleGenerateRoadmap();
            }
          }}
          disabled={validationErrors.length > 0}
          className="w-full sm:w-auto px-8 py-3.5 sm:py-4 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-md hover:shadow-lg"
        >
          <Rocket className="w-5 h-5" />
          <span>Generate Roadmap</span>
        </button>
      </div>
    </div>
  </div>
);

export default StepPreview;
