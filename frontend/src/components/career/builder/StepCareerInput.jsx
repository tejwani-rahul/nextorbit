import { Rocket, Sparkles, AlertCircle } from 'lucide-react';

/**
 * Step 1: Career Name Input
 * User enters their desired career path.
 */
const StepCareerInput = ({
  careerName,
  setCareerName,
  isAnalyzing,
  error,
  handleAnalyzeCareer
}) => (
  <div className="max-w-2xl mx-auto">
    <div className="text-center mb-8">
      <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <Rocket className="w-8 h-8 text-indigo-600" />
      </div>
      <h2 className="text-3xl font-bold text-gray-900 mb-2">
        Build Your Career Roadmap
      </h2>
      <p className="text-gray-600">
        Enter your desired career and we'll create a personalized learning path
      </p>
    </div>

    <form onSubmit={handleAnalyzeCareer} className="bg-white rounded-2xl shadow-xl p-8">
      <label className="block text-sm font-medium text-gray-700 mb-2">
        What career do you want to pursue?
      </label>
      <input
        type="text"
        value={careerName}
        onChange={(e) => setCareerName(e.target.value)}
        placeholder="e.g., Full Stack Developer, Data Scientist, DevOps Engineer"
        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-lg"
        disabled={isAnalyzing}
      />

      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isAnalyzing || !careerName.trim()}
        className="w-full mt-6 px-6 py-4 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2"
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

export default StepCareerInput;
