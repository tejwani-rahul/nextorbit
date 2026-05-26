import { Rocket, Sparkles, AlertCircle, AlertTriangle } from 'lucide-react';

/**
 * Step 1: Career Name Input
 * User enters their desired career path.
 * 
 * Error display:
 * - With suggestions (too_broad): Amber/warning styling with "Did you mean" chips that auto-submit
 * - Without suggestions (invalid): Red/error styling with hard rejection message
 */
const StepCareerInput = ({
  careerName,
  setCareerName,
  isAnalyzing,
  error,
  suggestions,
  setSuggestions,
  setError,
  handleAnalyzeCareer
}) => {
  const hasSuggestions = suggestions && suggestions.length > 0;
  // Amber for soft rejections (too_broad with suggestions), red for hard rejections
  const isWarning = hasSuggestions;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="text-center mb-8">
        <div className="w-16 h-16 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
          <Rocket className="w-8 h-8 text-indigo-600" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 mb-2 tracking-tight">
          Build Your Career Roadmap
        </h2>
        <p className="text-slate-500 font-medium text-sm md:text-base">
          Enter your desired career and we'll create a personalized learning path
        </p>
      </div>

      <form onSubmit={handleAnalyzeCareer} className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 hover:shadow-md transition-shadow">
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          What career do you want to pursue?
        </label>
        <input
          type="text"
          value={careerName}
          onChange={(e) => setCareerName(e.target.value)}
          placeholder="e.g., Full Stack Developer, Data Scientist, DevOps Engineer"
          className="w-full px-4 py-3.5 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-base sm:text-lg transition-colors shadow-sm placeholder:text-slate-400 font-medium"
          disabled={isAnalyzing}
        />

        {error && (
          <div className={`mt-4 p-4 rounded-xl flex flex-col space-y-3 ${
            isWarning
              ? 'bg-amber-50 border border-amber-200'
              : 'bg-red-50 border border-red-200'
          }`}>
            <div className="flex items-start space-x-2">
              {isWarning ? (
                <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
              )}
              <p className={`text-sm font-medium ${isWarning ? 'text-amber-700' : 'text-red-700'}`}>{error}</p>
            </div>
            
            {hasSuggestions && (
              <div className="mt-2 ml-7">
                <p className={`text-xs font-semibold mb-2 uppercase tracking-wide ${
                  isWarning ? 'text-amber-800' : 'text-red-800'
                }`}>Try one of these:</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((sug, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCareerName(sug);
                        if (setError) setError(null);
                        if (setSuggestions) setSuggestions([]);
                        // Auto-submit with the selected suggestion
                        handleAnalyzeCareer(null, sug);
                      }}
                      className={`px-3 py-1.5 bg-white rounded-lg transition-colors text-xs font-semibold shadow-sm ${
                        isWarning
                          ? 'border border-amber-200 text-amber-700 hover:bg-amber-50 hover:border-amber-300'
                          : 'border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300'
                      }`}
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isAnalyzing || !careerName.trim()}
          className="w-full mt-6 px-6 py-3.5 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          {isAnalyzing ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Analyzing Career...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              <span>Analyze Career</span>
            </>
          )}
        </button>
      </form>

    </div>
  );
};

export default StepCareerInput;
