import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Rocket, Sparkles, Lock, CheckCircle, ChevronRight, AlertCircle } from 'lucide-react';
import axios from '../../api/axios';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import AmbiguousSelection from './AmbiguousSelection';

/**
 * Career Roadmap Builder Component
 * 
 * Flow:
 * 1. User enters career name
 * 2. LLM analyzes and returns locked domains + configurable tools
 * 3. User selects preferred technologies
 * 4. Preview configuration
 * 5. Generate final roadmap
 */

const CareerRoadmapBuilder = () => {
  const location = useLocation();
  
  // Step management
  const [currentStep, setCurrentStep] = useState(1); // 1: Input, 2: Configure, 3: Preview, 4: Result

  // Form data
  const [careerName, setCareerName] = useState('');
  const [configuration, setConfiguration] = useState(null); // From analyze endpoint
  const [selectedTools, setSelectedTools] = useState({
    frontend: [],
    backend: [],
    database: [],
    devOps: []
  });
  const [generatedRoadmap, setGeneratedRoadmap] = useState(null);

  // UI states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [ambiguousMatches, setAmbiguousMatches] = useState(null); // For semantic search disambiguation

  // Check if roadmap data was passed from CareerRoadmapsList
  useEffect(() => {
    if (location.state?.roadmap) {
      const roadmap = location.state.roadmap;
      setCareerName(roadmap.careerName);
      setSelectedTools(roadmap.selectedTools || {
        frontend: [],
        backend: [],
        database: [],
        devOps: []
      });
      setGeneratedRoadmap(roadmap.roadmapData);
      setCurrentStep(4); // Jump to result view
    }
  }, [location.state]);

  /**
   * Step 1: Analyze career with LLM
   */
  const handleAnalyzeCareer = async (e, selectedCareer = null) => {
    if (e) e.preventDefault();
    
    // Use selectedCareer if provided (from disambiguation), otherwise use careerName state
    const queryName = selectedCareer || careerName.trim();
    
    if (!queryName) {
      setError('Please enter a career name');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const requestBody = { careerName: queryName };
      
      // If user selected from ambiguous matches, include it for direct lookup
      // This flag tells backend to skip semantic search and fetch by canonicalName
      if (selectedCareer) {
        console.log('📌 [API] Sending selectedCareer for direct lookup:', selectedCareer);
        requestBody.selectedCareer = selectedCareer;
      }

      console.log('📤 [API] Request body:', JSON.stringify(requestBody));
      const response = await axios.post('/roadmap/analyze', requestBody);

      // Check if response indicates ambiguous matches
      if (response.data.needsConfirmation && response.data.ambiguous) {
        console.log('🤔 Ambiguous matches found:', response.data.ambiguous.matches);
        setAmbiguousMatches({
          original: response.data.ambiguous.original,
          matches: response.data.ambiguous.matches,
          message: response.data.message
        });
        setIsAnalyzing(false);
        return; // Exit early - don't process data object
      }

      // Extract the nested data object from new backend structure
      const analysisData = response.data.data;
      
      // Auto-correct typos (backend returns correctedName)
      if (analysisData.correctedName && analysisData.correctedName !== careerName) {
        console.log(`✏️ Auto-corrected: "${careerName}" -> "${analysisData.correctedName}"`);
        setCareerName(analysisData.correctedName); // Update state with correct spelling
      }
      
      setConfiguration(analysisData);
      
      // Pre-select suggested tools from the new dynamic structure
      setSelectedTools(analysisData.suggestedTools || {});

      // Clear ambiguous matches if any
      setAmbiguousMatches(null);

      setCurrentStep(2);
    } catch (err) {
      console.error('Analyze error:', err);
      setError(err.response?.data?.error || 'Failed to analyze career. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  /**
   * Handle career selection from ambiguous matches
   * Critical: Pass the canonicalName directly to break the ambiguity loop
   */
  const handleCareerSelection = (canonicalName) => {
    console.log('🎯 [Selection] User selected canonical name:', canonicalName);
    console.log('🔄 [Selection] Re-analyzing with explicit career name...');
    
    // Update the career name state to the selected canonical name
    setCareerName(canonicalName);
    
    // Clear ambiguous state
    setAmbiguousMatches(null);
    
    // Re-trigger analysis with the canonical name as selectedCareer
    // This bypasses semantic search and does direct lookup in backend
    handleAnalyzeCareer(null, canonicalName);
  };

  /**
   * Cancel disambiguation and go back
   */
  const handleCancelDisambiguation = () => {
    setAmbiguousMatches(null);
  };

  /**
   * Step 2: Toggle tool selection
   */
  const toggleTool = (category, tool) => {
    setSelectedTools(prev => {
      const current = prev[category] || [];
      const isSelected = current.includes(tool);

      return {
        ...prev,
        [category]: isSelected
          ? current.filter(t => t !== tool)
          : [...current, tool]
      };
    });
  };

  /**
   * Step 3: Preview configuration
   */
  const handlePreview = () => {
    setCurrentStep(3);
  };

  /**
   * Step 4: Generate roadmap with LLM
   * New flow: Create blueprint, then enroll user
   */
  const handleGenerateRoadmap = async () => {
    setIsGenerating(true);
    setError(null);

    try {
      // Step 1: Create or fetch blueprint
      const blueprintResponse = await axios.post('/roadmap/blueprint', {
        careerName: careerName.trim(),
        selectedTools,
        fundamentals: configuration.fundamentals || []
      });

      const blueprintData = blueprintResponse.data.blueprint;
      
      // Step 2: Enroll user in the blueprint
      const enrollmentResponse = await axios.post('/roadmap/enroll', {
        roadmapHash: blueprintData.hash,
        careerName: careerName.trim()
      });

      const enrollmentData = enrollmentResponse.data.enrollment;
      
      // Store both enrollment info and roadmap content
      setGeneratedRoadmap({
        ...enrollmentData.roadmapData, // The blueprint content
        enrollmentId: enrollmentData.enrollmentId,
        progress: enrollmentData.progress,
        status: enrollmentData.status,
        hash: blueprintData.hash,
        isNewBlueprint: blueprintData.isNew
      });
      
      setCurrentStep(4);
    } catch (err) {
      console.error('Generate error:', err);
      setError(err.response?.data?.error || 'Failed to generate roadmap. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  /**
   * Reset to start
   */
  const handleReset = () => {
    setCurrentStep(1);
    setCareerName('');
    setConfiguration(null);
    setSelectedTools({ frontend: [], backend: [], database: [], devOps: [] });
    setGeneratedRoadmap(null);
    setError(null);
  };

  /**
   * Render Step 1: Career Input
   */
  const renderStep1 = () => (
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

  /**
   * Render Step 2: Configure Tools
   */
  const renderStep2 = () => (
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Customize Your Tech Stack
        </h2>
        <p className="text-gray-600">
          {configuration.reasoning}
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-xl p-8">
        {/* Locked Domains */}
        <div className="mb-8">
          <div className="flex items-center space-x-2 mb-4">
            <Lock className="w-5 h-5 text-yellow-600" />
            <h3 className="text-xl font-bold text-gray-900">Core Fundamentals</h3>
            <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-semibold rounded">
              REQUIRED
            </span>
          </div>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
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
            const selectedCount = selectedTools[category]?.length || 0;
            
            return (
              <div key={category}>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-lg font-semibold text-gray-900 capitalize">
                    {category}
                  </h4>
                  <span className="text-sm text-gray-500">
                    {selectedCount} selected
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {tools.map((tool) => {
                    const isSelected = selectedTools[category]?.includes(tool);
                    const isSuggested = configuration.suggestedTools[category]?.includes(tool);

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
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between space-x-4">
          <button
            onClick={() => setCurrentStep(1)}
            className="px-6 py-3 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-all"
          >
            Back
          </button>
          <button
            onClick={handlePreview}
            disabled={Object.values(selectedTools).every(arr => arr.length === 0)}
            className="px-8 py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center space-x-2"
          >
            <span>Preview Configuration</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );

  /**
   * Render Step 3: Preview
   */
  const renderStep3 = () => (
    <div className="max-w-3xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Review Your Configuration
        </h2>
        <p className="text-gray-600">
          Confirm your selections before generating the roadmap
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-xl p-8">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Career Goal</h3>
          <p className="text-xl text-indigo-600 font-medium">{careerName}</p>
        </div>

        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Core Fundamentals</h3>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex flex-wrap gap-2">
              {configuration.fundamentals?.map((fundamental) => (
                <span
                  key={fundamental}
                  className="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm font-medium rounded-full flex items-center space-x-1"
                >
                  <Lock className="w-3 h-3" />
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
                <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
                  {category}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {tools.map((tool) => (
                    <span
                      key={tool}
                      className="px-3 py-1 bg-indigo-100 text-indigo-700 text-sm font-medium rounded-full"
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
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-gray-600 hover:text-gray-900 font-medium">
            View JSON Configuration
          </summary>
          <pre className="mt-2 p-4 bg-gray-50 rounded-lg text-xs overflow-x-auto">
            {JSON.stringify({ careerName, selectedTools }, null, 2)}
          </pre>
        </details>

        {error && (
          <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
            <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between space-x-4">
          <button
            onClick={() => setCurrentStep(2)}
            className="px-6 py-3 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-all"
          >
            Back to Edit
          </button>
          <button
            onClick={handleGenerateRoadmap}
            disabled={isGenerating}
            className="px-8 py-4 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center space-x-2"
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Generating Roadmap...</span>
              </>
            ) : (
              <>
                <Rocket className="w-5 h-5" />
                <span>Generate Roadmap</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  /**
   * Render Step 4: Generated Roadmap
   */
  const renderStep4 = () => (
    <div className="max-w-6xl mx-auto">
      <div className="text-center mb-8">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <CheckCircle className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Your Roadmap is Ready!
        </h2>
        <p className="text-gray-600">
          {generatedRoadmap.career} • {generatedRoadmap.totalEstimatedHours} hours estimated
        </p>
      </div>

      <div className="space-y-6">
        {generatedRoadmap.domains.map((domain, index) => (
          <div
            key={domain.id}
            className="bg-white rounded-2xl shadow-lg overflow-hidden"
          >
            <div className={`p-6 ${domain.locked ? 'bg-yellow-50 border-b-2 border-yellow-300' : 'bg-indigo-50 border-b-2 border-indigo-300'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  {domain.locked ? (
                    <Lock className="w-6 h-6 text-yellow-600" />
                  ) : (
                    <div className="w-8 h-8 bg-indigo-600 text-white rounded-full flex items-center justify-center font-bold">
                      {index}
                    </div>
                  )}
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">{domain.name}</h3>
                    {domain.locked && (
                      <span className="text-xs text-yellow-700 font-semibold">REQUIRED FUNDAMENTALS</span>
                    )}
                  </div>
                </div>
                <span className="text-sm text-gray-600">
                  {domain.topics.length} topics
                </span>
              </div>
            </div>

            <div className="p-6">
              <div className="space-y-4">
                {domain.topics.map((topic, topicIndex) => (
                  <div
                    key={topicIndex}
                    className="p-4 border border-gray-200 rounded-lg hover:shadow-md transition-all"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="text-lg font-semibold text-gray-900">{topic.name}</h4>
                      <span className="text-sm text-gray-500 whitespace-nowrap ml-4">
                        ~{topic.estimatedHours}h
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-3">{topic.description}</p>
                    
                    {topic.prerequisites && topic.prerequisites.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <span className="text-xs text-gray-500 font-medium">Prerequisites:</span>
                        <div className="flex flex-wrap gap-1">
                          {topic.prerequisites.map((prereq, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 bg-orange-100 text-orange-700 text-xs rounded-full"
                            >
                              {prereq}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 text-center">
        <button
          onClick={handleReset}
          className="px-8 py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition-all"
        >
          Create New Roadmap
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-4 py-4">
        <div className="flex items-center justify-center">
          <h1 className="text-xl font-semibold text-gray-900">Career Roadmap</h1>
        </div>
      </div>

      <DashboardNavbar />
      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        {/* Progress Indicator */}
        {currentStep < 4 && (
          <div className="max-w-3xl mx-auto mb-8">
            {/* Step circles and lines */}
            <div className="flex items-center justify-center mb-2">
              {[1, 2, 3].map((step, index) => (
                <div key={step} className="flex items-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center font-bold transition-all ${
                      step < currentStep
                        ? 'bg-green-500 text-white'
                        : step === currentStep
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {step < currentStep ? <CheckCircle className="w-6 h-6" /> : step}
                  </div>
                  {index < 2 && (
                    <div
                      className={`w-40 h-1 mx-4 transition-all ${
                        step < currentStep ? 'bg-green-500' : 'bg-gray-200'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
            
            {/* Step labels - aligned with circles */}
            <div className="flex items-center justify-center">
              {[
                { step: 1, label: 'Enter Career' },
                { step: 2, label: 'Configure' },
                { step: 3, label: 'Preview' }
              ].map((item, index) => (
                <div key={item.step} className="flex items-center">
                  <div className="w-12 flex justify-center">
                    <span className={`text-sm whitespace-nowrap ${
                      currentStep === item.step ? 'text-indigo-600 font-semibold' : 'text-gray-600'
                    }`}>
                      {item.label}
                    </span>
                  </div>
                  {index < 2 && <div className="w-40 mx-4" />}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step Content */}
        {currentStep === 1 && !ambiguousMatches && renderStep1()}
        {currentStep === 1 && ambiguousMatches && (
          <AmbiguousSelection
            matches={ambiguousMatches.matches}
            originalQuery={careerName}
            message={ambiguousMatches.message}
            onSelect={handleCareerSelection}
            onCancel={handleCancelDisambiguation}
          />
        )}
        {currentStep === 2 && renderStep2()}
        {currentStep === 3 && renderStep3()}
        {currentStep === 4 && renderStep4()}
      </main>
    </div>
  );
};

export default CareerRoadmapBuilder;