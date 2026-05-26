import { AlertCircle, CheckCircle, ChevronRight, RefreshCw, Layers } from 'lucide-react';

/**
 * Step 4: Generation Status View
 * Shows streaming progress, error cards, or already-enrolled notice.
 */
const StepGenerationStatus = ({
  careerName,
  isGenerating,
  generationProgress,
  generationError,
  generationStatus,
  generationEnrollmentId,
  setGenerationError,
  handleGenerateRoadmap,
  existingEnrollment,
  setExistingEnrollment,
  handleReset,
  handleViewRoadmap,
  setCurrentStep,
  navigate
}) => {
  const isCompleted = generationStatus === 'completed' || generationProgress?.phase === 'complete';
  // Determine header based on state
  let headerTitle = `Generating ${careerName} Roadmap`;
  let headerDesc = "Our AI architects are building your personalized curriculum. This takes about 30-45 seconds.";

  if (generationError && !isGenerating) {
    headerTitle = "Roadmap Generation Failed";
    headerDesc = "We encountered an issue while building your curriculum. Please review the error below.";
  } else if (existingEnrollment && !isGenerating) {
    headerTitle = "You're already enrolled!";
    headerDesc = "It looks like you already have an active roadmap for this career track.";
  } else if (isCompleted && !isGenerating) {
    headerTitle = "Roadmap Ready";
    headerDesc = "Your learning path has finished generating. You can view it now or start a new one.";
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2 transition-all">
          {headerTitle}
        </h2>
        <p className="text-gray-600 transition-all">
          {headerDesc}
        </p>
      </div>

      {/* 1. Streaming Progress Indicator - Refined Centered Layout */}
      {isGenerating && generationProgress && (
        <div className="bg-white rounded-2xl shadow-xl min-h-[380px] flex flex-col relative border border-slate-100 p-6 sm:p-12">
          
          <div className="flex-1 flex flex-col items-center justify-center text-center relative z-10 w-full px-2 sm:px-0">
            {/* Phase Badge */}
            <div className="inline-flex items-center space-x-2 bg-indigo-50 text-indigo-700 border border-indigo-100 px-3 sm:px-4 py-2 rounded-full mb-6 sm:mb-8 shadow-sm">
              <div className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse" />
              <span className="text-[10px] sm:text-xs md:text-sm font-semibold tracking-wide uppercase">
                {generationProgress.phase === 'architect' && 'Phase 1: Architecture'}
                {generationProgress.phase === 'builder' && 'Phase 2: Curriculum'}
                {generationProgress.phase === 'integration' && 'Phase 3: Integration'}
                {generationProgress.phase === 'complete' && 'Status: Complete'}
                {generationProgress.phase === 'starting' && 'Status: Initializing'}
              </span>
            </div>

            {/* Main Content Area */}
            {generationProgress.phase === 'builder' && generationProgress.total > 0 ? (
              <div className="w-full max-w-xl mx-auto animate-in slide-in-from-bottom-4 fade-in duration-500">
                <h3 className="text-slate-500 font-medium text-xs sm:text-sm tracking-widest uppercase mb-2 sm:mb-4">Generating Content</h3>
                
                {/* Refined Text - matching website accents */}
                <p className="text-2xl sm:text-3xl md:text-4xl font-bold text-indigo-900 mb-8 sm:mb-10 min-h-[50px] flex items-center justify-center leading-tight break-words px-2">
                  {generationProgress.tool || 'Processing...'}
                </p>
                
                {/* Progress Bar inside the card area */}
                <div className="w-full mt-4">
                  <div className="flex flex-col sm:flex-row justify-between items-center sm:items-end mb-3 space-y-2 sm:space-y-0">
                    <div className="flex items-center space-x-2 text-slate-600 font-medium text-xs sm:text-sm">
                      <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-500" />
                      <span>Module {generationProgress.current} of {generationProgress.total}</span>
                    </div>
                    <span className="text-base sm:text-lg font-bold text-indigo-600">
                      {Math.round((generationProgress.current / generationProgress.total) * 100)}%
                    </span>
                  </div>
                  
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
                    <div 
                      className="h-full bg-indigo-600 transition-all duration-700 ease-out rounded-full relative"
                      style={{ width: `${Math.round((generationProgress.current / generationProgress.total) * 100)}%` }}
                    >
                      <div className="absolute top-0 right-0 bottom-0 w-32 bg-gradient-to-r from-transparent to-white/20 animate-[slide-right_2s_ease-in-out_infinite]"></div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-lg mx-auto flex flex-col items-center animate-in fade-in duration-500">
                <div className="relative w-16 h-16 mb-6">
                  <div className="absolute inset-0 border-4 border-slate-100 rounded-full"></div>
                  <div className="absolute inset-0 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                </div>
                <p className="text-lg sm:text-xl text-slate-700 font-medium animate-pulse">
                  {generationProgress.phase === 'architect' && 'Designing track structure...'}
                  {generationProgress.phase === 'integration' && 'Analyzing connections...'}
                  {generationProgress.phase === 'starting' && 'Spinning up AI engines...'}
                  {generationProgress.phase === 'complete' && 'Finalizing your roadmap...'}
                </p>
                
                {/* Indeterminate Progress Bar for non-builder phases */}
                <div className="w-full max-w-xs mt-8">
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full w-1/3 bg-indigo-400 rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]"></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Generation Error Card */}
      {generationError && !isGenerating && (
        <div className="bg-white rounded-2xl shadow-xl p-8 flex flex-col items-center justify-center min-h-[300px]">
          <div className="max-w-xl w-full flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mb-6">
              <AlertCircle className="w-10 h-10 text-red-600" />
            </div>
            
            <p className="text-lg text-gray-700 mb-4 max-w-md">
              {generationError.message}
            </p>
            
            {generationError.errorCode && generationError.errorCode !== 'CRITICAL_FAILURE' && (
              <p className="text-xs text-red-600 font-mono mb-8 bg-red-50 border border-red-100 px-4 py-2 rounded-lg">
                Error code: {generationError.errorCode}
              </p>
            )}
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full mt-4">
              <button
                onClick={() => setCurrentStep(2)} // Back to configuration
                className="w-full sm:w-auto px-6 py-3 text-gray-700 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors"
              >
                Go Back to Edit
              </button>
              {generationError.retryable && (
                <button
                  onClick={() => {
                    setGenerationError(null);
                    handleGenerateRoadmap();
                  }}
                  className="w-full sm:w-auto px-8 py-3 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-5 h-5" />
                  Try Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Generation Completed */}
      {isCompleted && !isGenerating && !generationError && !existingEnrollment && (
        <div className="bg-white rounded-2xl shadow-xl p-8 flex flex-col items-center justify-center min-h-[300px]">
          <div className="max-w-xl w-full flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-6">
              <CheckCircle className="w-10 h-10 text-emerald-600" />
            </div>

            <p className="text-lg text-gray-700 mb-8 max-w-md">
              Your roadmap for <span className="font-bold text-gray-900">{careerName || 'this role'}</span> is ready.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full mt-2">
              <button
                onClick={handleReset}
                className="w-full sm:w-auto px-6 py-3 text-gray-700 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors"
              >
                Create New Path
              </button>
              <button
                onClick={() => {
                  if (handleViewRoadmap) {
                    handleViewRoadmap();
                  } else if (generationEnrollmentId) {
                    navigate(`/career-roadmap/${generationEnrollmentId}`);
                  } else {
                    navigate('/career-roadmap');
                  }
                }}
                className="w-full sm:w-auto px-8 py-3 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
              >
                View Roadmap
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Already Enrolled Notice */}
      {existingEnrollment && !isGenerating && (
        <div className="bg-white rounded-2xl shadow-xl p-8 flex flex-col items-center justify-center min-h-[300px]">
          <div className="max-w-xl w-full flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-6">
              <CheckCircle className="w-10 h-10 text-blue-600" />
            </div>
            
            <p className="text-lg text-gray-700 mb-8 max-w-md">
              You have an active roadmap for <span className="font-bold text-gray-900">{existingEnrollment.careerName}</span>
              {existingEnrollment.progress != null && (
                <> with <span className="font-bold text-blue-600">{existingEnrollment.progress}%</span> progress</>
              )}.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full mt-4">
              <button
                onClick={() => {
                  setExistingEnrollment(null);
                  handleReset();
                }}
                className="w-full sm:w-auto px-6 py-3 text-gray-700 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors"
              >
                Create New Path
              </button>
              <button
                onClick={() => navigate(`/career-roadmap/${existingEnrollment.enrollmentId}`)}
                className="w-full sm:w-auto px-8 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
              >
                Go to Course
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StepGenerationStatus;
