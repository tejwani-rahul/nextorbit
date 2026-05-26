import { Lock, Rocket, AlertCircle, Zap, Sparkles } from 'lucide-react';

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
      <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2 tracking-tight">
        Review Your Configuration
      </h2>
      <p className="text-sm sm:text-base text-slate-500 px-2 sm:px-0 font-medium">
        Confirm your selections before generating the roadmap
      </p>
    </div>

    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-shadow p-5 sm:p-8">
      <div className="mb-5 sm:mb-6">
        <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1 sm:mb-2">Career Goal</h3>
        <p className="text-lg sm:text-xl text-indigo-600 font-bold">{careerName}</p>
      </div>

      <div className="mb-5 sm:mb-6">
        <div className="flex items-center space-x-2 mb-2 sm:mb-3">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">Core Fundamentals</h3>
          <span className="px-2 py-0.5 bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-bold tracking-wider rounded-md uppercase">
            REQUIRED
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 sm:p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {configuration.fundamentals?.map((fundamental) => (
              <span
                key={fundamental}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg flex items-center space-x-1 shadow-sm"
              >
                <Lock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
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
              <h4 className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                {category}
              </h4>
              <div className="flex flex-wrap gap-2">
                {tools.map((tool) => (
                  <span
                    key={tool}
                    className="px-3 py-1.5 bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs sm:text-sm font-bold rounded-lg shadow-sm"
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
      <details className="mt-5 sm:mt-6 group">
        <summary className="cursor-pointer text-xs sm:text-sm text-slate-500 hover:text-slate-900 font-semibold transition-colors">
          View JSON Configuration
        </summary>
        <pre className="mt-3 p-4 bg-slate-50 rounded-xl text-[10px] sm:text-xs overflow-x-auto border border-slate-200 shadow-inner text-slate-700">
          {JSON.stringify({ careerName, selectedTools }, null, 2)}
        </pre>
      </details>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div className="mt-5 sm:mt-6 p-4 bg-red-50 border border-red-200 rounded-xl shadow-sm">
          <div className="flex items-start space-x-2 mb-2">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 mt-0.5 flex-shrink-0" />
            <h4 className="text-sm sm:text-base font-bold text-red-900">Validation Errors</h4>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1.5">
            {validationErrors.map((err, idx) => (
              <li key={idx} className="text-xs sm:text-sm font-semibold text-red-700">• {err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Suggested Auto-Fixes */}
      {suggestedFixes.length > 0 && (
        <div className="mt-4 p-4 bg-indigo-50 border border-indigo-200 rounded-xl shadow-sm">
          <div className="flex items-start space-x-2 mb-3">
            <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm sm:text-base font-bold text-indigo-900">Quick Fixes Available</h4>
              <p className="text-[10px] sm:text-xs text-indigo-700 font-medium mt-1">We can auto-select missing tools to complete your stack:</p>
            </div>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1.5 mb-4">
            {suggestedFixes.map((fix, idx) => (
              <li key={idx} className="text-xs sm:text-sm font-semibold text-indigo-800">
                • Add <span className="font-bold">{fix.tool}</span> to {fix.domain} - <span className="text-indigo-600">{fix.reason}</span>
              </li>
            ))}
          </ul>
          <button
            onClick={handleApplyFixes}
            className="w-full sm:w-auto px-4 py-2 sm:py-2.5 bg-indigo-600 text-white rounded-lg shadow-sm text-sm font-bold hover:bg-indigo-700 transition-colors flex justify-center items-center"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Apply Auto-Fixes
          </button>
        </div>
      )}

      {/* Validation Warnings */}
      {validationWarnings.length > 0 && (
        <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl shadow-sm">
          <div className="flex items-start space-x-2 mb-2">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <h4 className="text-sm sm:text-base font-bold text-amber-900">Suggestions</h4>
          </div>
          <ul className="ml-6 sm:ml-7 space-y-1.5">
            {validationWarnings.map((warn, idx) => (
              <li key={idx} className="text-xs sm:text-sm font-medium text-amber-800">• {warn}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="mt-5 sm:mt-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-2 shadow-sm">
          <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs sm:text-sm font-semibold text-red-700">{error}</p>
        </div>
      )}

      <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 sm:space-x-4">
        <button
          onClick={() => setCurrentStep(2)}
          className="w-full sm:w-auto px-6 py-3.5 sm:py-3 text-slate-700 border border-slate-200 bg-white rounded-xl shadow-sm hover:bg-slate-50 transition-all font-semibold text-center"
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
          className="w-full sm:w-auto px-8 py-3.5 sm:py-4 bg-indigo-600 text-white rounded-xl shadow-sm font-semibold hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 hover:shadow-md"
        >
          <Rocket className="w-5 h-5" />
          <span>Generate Roadmap</span>
        </button>
      </div>
    </div>
  </div>
);

export default StepPreview;
