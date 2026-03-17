import { useState, useEffect, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import { Rocket, Sparkles, Lock, CheckCircle, ChevronRight, AlertCircle, Zap, RefreshCw } from 'lucide-react';
import axios from '../../api/axios';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import AmbiguousSelection from './AmbiguousSelection';
import InteractiveRoadmap from './InteractiveRoadmap';
import { validateStackSelection, formatValidationErrors, getSuggestedFixes, applyFixes } from '../../utils/stackValidator';
import { clearAllContent } from '../../store/slices/roadmapContentSlice';
import { fetchCareerRoadmaps, selectCareerRoadmaps, addRoadmapLocally } from '../../store/slices/careerRoadmapSlice';

/**
 * Career Roadmap Builder Component
 * 
 * Flow:
 * 1. User enters career name
 * 2. LLM analyzes and returns locked domains + configurable tools
 * 3. User selects preferred technologies
 * 4. Preview configuration
 * 5. Generate final roadmap
 * 
 * URL Routing:
 * - /career-roadmap/create - New roadmap creation
 * - /career-roadmap/:enrollmentId - View existing roadmap
 */

const CareerRoadmapBuilder = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { enrollmentId } = useParams(); // Get enrollmentId from URL params
  const { getToken } = useAuth(); // For streaming fetch auth
  const dispatch = useDispatch();

  const roadmaps = useSelector(selectCareerRoadmaps);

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
  const [blueprintId, setBlueprintId] = useState(enrollmentId || null); // Track the enrollment/blueprint ID

  // UI states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [validationWarnings, setValidationWarnings] = useState([]);
  const [suggestedFixes, setSuggestedFixes] = useState([]); // NEW: Auto-fix suggestions
  const [ambiguousMatches, setAmbiguousMatches] = useState(null); // For semantic search disambiguation
  const [isLoadingFromURL, setIsLoadingFromURL] = useState(enrollmentId ? true : false); // Loading specific roadmap from URL
  const [generationProgress, setGenerationProgress] = useState(null); // { phase, message, current, total, tool }
  const [generationError, setGenerationError] = useState(null); // { message, retryable, errorCode }
  const [existingEnrollment, setExistingEnrollment] = useState(null); // Already enrolled detection

  const loadRoadmapFromEnrollment = useCallback(async (id) => {
    setIsLoadingFromURL(true);
    setError(null);

    try {
      // Use cached roadmaps from Redux, or fetch if empty (e.g., on hard refresh)
      let currentRoadmaps = roadmaps;
      if (!currentRoadmaps || currentRoadmaps.length === 0) {
        currentRoadmaps = await dispatch(fetchCareerRoadmaps()).unwrap();
      }

      // Find the specific enrollment by ID
      const targetRoadmap = currentRoadmaps.find(r => r.enrollmentId === id);

      if (!targetRoadmap) {
        setError('Roadmap not found');
        setIsLoadingFromURL(false);
        return;
      }

      // Set all the data
      setCareerName(targetRoadmap.careerName);
      setSelectedTools(targetRoadmap.selectedTools || {});
      setGeneratedRoadmap(targetRoadmap.roadmapData);
      setBlueprintId(id); // Set blueprintId from URL param
      setCurrentStep(4); // Jump to result view
    } catch (err) {
      console.error('Error loading roadmap:', err);
      setError(err.response?.data?.error || 'Failed to load roadmap');
    } finally {
      setIsLoadingFromURL(false);
    }
  }, [dispatch, roadmaps]);

  // Load specific roadmap from URL parameter
  useEffect(() => {
    if (enrollmentId) {
      loadRoadmapFromEnrollment(enrollmentId);
    }
  }, [enrollmentId, loadRoadmapFromEnrollment]);

  // Load roadmap from navigation state (from CareerRoadmapsList)
  useEffect(() => {
    if (location.state?.roadmap && !enrollmentId) {
      const roadmap = location.state.roadmap;
      setCareerName(roadmap.careerName);
      setSelectedTools(roadmap.selectedTools || {});
      setGeneratedRoadmap(roadmap.roadmapData);
      setCurrentStep(4); // Jump to result view
    }
  }, [location.state, enrollmentId]);

  /**
   * Step 1: Analyze career with LLM
   */
  const handleAnalyzeCareer = async (e, selectedCareer = null, forceNew = false) => {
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

      // If user wants to create a new career, force LLM generation
      if (forceNew) {
        console.log('🆕 [API] Forcing new career generation for:', queryName);
        requestBody.forceNew = true;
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

      // Pre-select default stack tools (Golden Path)
      // defaultStack is a flat array, we need to match tools to their domains
      const preselected = {};
      if (analysisData.defaultStack && analysisData.domains) {
        Object.entries(analysisData.domains).forEach(([domain, tools]) => {
          preselected[domain] = tools.filter(tool =>
            analysisData.defaultStack.includes(tool)
          );
        });
      }
      setSelectedTools(preselected);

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
   * Handle user request to create a new career (bypassing suggestions)
   * Sends forceNew flag to backend to skip semantic search and generate with LLM
   */
  const handleCreateNewCareer = (originalQuery) => {
    console.log('🆕 [Create New] User wants to create new career:', originalQuery);

    // Clear ambiguous state
    setAmbiguousMatches(null);

    // Re-trigger analysis with forceNew flag
    handleAnalyzeCareer(null, null, true);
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
    // Validate stack selection before preview
    if (configuration) {
      const validationResult = validateStackSelection(selectedTools, configuration);
      const formatted = formatValidationErrors(validationResult);

      setValidationErrors(formatted.errorMessages);
      setValidationWarnings(formatted.warningMessages);

      // NEW: Check for suggested auto-fixes (missing dependencies like CSS for React)
      const fixes = getSuggestedFixes(selectedTools, configuration);
      if (fixes.needsFix) {
        setSuggestedFixes(fixes.fixes);
      } else {
        setSuggestedFixes([]);
      }

      // Always allow preview, but show validation feedback
    }
    setCurrentStep(3);
  };

  /**
   * NEW: Apply suggested fixes (auto-select missing dependencies)
   */
  const handleApplyFixes = () => {
    if (suggestedFixes.length > 0) {
      const updatedSelection = applyFixes(selectedTools, suggestedFixes);
      setSelectedTools(updatedSelection);
      setSuggestedFixes([]);

      // Re-validate after fixes applied
      if (configuration) {
        const validationResult = validateStackSelection(updatedSelection, configuration);
        const formatted = formatValidationErrors(validationResult);
        setValidationErrors(formatted.errorMessages);
        setValidationWarnings(formatted.warningMessages);
      }
    }
  };

  /**
   * Step 4: Generate roadmap with LLM
   * New flow: Create blueprint, then enroll user
   */
  const handleGenerateRoadmap = async () => {
    // CRITICAL: Validate before generating
    if (configuration) {
      const validationResult = validateStackSelection(selectedTools, configuration);
      const formatted = formatValidationErrors(validationResult);

      if (!formatted.canProceed) {
        setValidationErrors(formatted.errorMessages);
        setError('Please fix the validation errors before generating your roadmap.');
        return; // BLOCK generation
      }

      // Clear previous errors, keep warnings
      setValidationErrors([]);
      setValidationWarnings(formatted.warningMessages);
    }

    setIsGenerating(true);
    setError(null);
    setGenerationError(null);
    setExistingEnrollment(null);
    setGenerationProgress({ phase: 'starting', message: 'Initializing roadmap generation...' });

    try {
      // Get Clerk auth token for fetch (bypassing axios interceptor)
      const token = await getToken();
      const baseURL = axios.defaults.baseURL || 'http://localhost:5000/api';

      // Step 1: Stream blueprint generation with progress
      const response = await fetch(`${baseURL}/roadmap/blueprint`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          careerName: careerName.trim(),
          selectedTools,
          fundamentals: configuration?.fundamentals || [],
          dependencies: configuration?.dependencies || {},
          archetype: configuration?.pipeline?.archetype || null,
          trendContext: configuration?.reasoning || null
        })
      });

      if (!response.ok) {
        // Non-streaming error (validation / auth)
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server error: ${response.status}`);
      }

      const contentType = response.headers.get('Content-Type') || '';

      let blueprintData;

      if (contentType.includes('text/plain')) {
        // ── STREAMING RESPONSE (new blueprint being generated) ──
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        try {
          while (true) {
            // Inner try/catch for reader.read() so that a network-level error
            // (connection drop, timeout) is converted to a clear message and
            // allows the finally block to still run reader.cancel().
            let chunk;
            try {
              chunk = await reader.read();
            } catch (readErr) {
              console.error('[RoadmapBuilder] Stream read error:', readErr.message);
              throw new Error(`Stream interrupted: ${readErr.message}`);
            }

            const { done, value } = chunk;
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            // Process complete JSON lines
            const lines = buffer.split('\n');
            buffer = lines.pop(); // Keep incomplete line in buffer

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;

              // JSON.parse is separated from event handling so parse failures
              // (malformed chunks) are never confused with intentional throws
              // (server error events, missing blueprint, etc.).
              let event;
              try {
                event = JSON.parse(trimmed);
              } catch (parseErr) {
                // Log every parse failure — even non-fatal ones can indicate
                // server-side truncation or encoding issues worth investigating.
                console.warn(
                  '[RoadmapBuilder] Unparseable stream chunk (skipping):', trimmed,
                  '| ParseError:', parseErr.message
                );
                continue;
              }

              if (event.type === 'progress') {
                setGenerationProgress(event);
              } else if (event.type === 'complete') {
                blueprintData = event.blueprint;
              } else if (event.type === 'error') {
                // Categorized error from backend — set generationError, don't throw
                setGenerationError({
                  message: event.error || 'Generation failed',
                  retryable: event.retryable !== false, // default to retryable
                  errorCode: event.errorCode || 'UNKNOWN'
                });
                setIsGenerating(false);
                setGenerationProgress(null);
                return; // Exit stream processing — user stays on step 3
              }
            }
          }
        } finally {
          // Always release the reader — whether we exited normally, via a thrown
          // event error, or a network interruption. Without this, an aborted stream
          // holds the underlying TCP connection open until GC runs.
          reader.cancel().catch(() => { }); // best-effort; safe to ignore if already closed
        }

        if (!blueprintData) {
          setGenerationError({
            message: 'Stream ended without receiving roadmap data. Please try again.',
            retryable: true,
            errorCode: 'STREAM_INCOMPLETE'
          });
          setIsGenerating(false);
          setGenerationProgress(null);
          return;
        }

      } else {
        // ── JSON RESPONSE (cache hit) ──
        const jsonData = await response.json();
        blueprintData = jsonData.blueprint;
      }

      // Step 2: Enroll user in the blueprint
      const enrollmentResponse = await axios.post('/roadmap/enroll', {
        roadmapHash: blueprintData.hash,
        careerName: careerName.trim()
      });

      const enrollmentData = enrollmentResponse.data.enrollment;

      // Create the frontend roadmap object shape
      const newRoadmapObj = {
        ...enrollmentData.roadmapData, // The blueprint content
        enrollmentId: enrollmentData.enrollmentId,
        progress: enrollmentData.progress,
        status: enrollmentData.status,
        hash: blueprintData.hash,
        isNewBlueprint: blueprintData.isNew
      };

      // Store both enrollment info and roadmap content local state
      setGeneratedRoadmap(newRoadmapObj);

      // Add to Redux store immediately so the list tab is updated
      dispatch(addRoadmapLocally({
        enrollmentId: enrollmentData.enrollmentId,
        careerName: careerName.trim(),
        selectedTools: blueprintData.selectedTools,
        roadmapData: enrollmentData.roadmapData,
        status: enrollmentData.status,
        progress: enrollmentData.progress,
        completedUnits: enrollmentData.completedUnits || [],
        createdAt: new Date().toISOString(),
        lastAccessedAt: new Date().toISOString()
      }));

      // Set blueprintId for API calls
      setBlueprintId(enrollmentData.enrollmentId);

      // Navigate to URL-based route for persistence
      navigate(`/career-roadmap/${enrollmentData.enrollmentId}`);

      setCurrentStep(4);
    } catch (err) {
      console.error('Generate error:', err);
      setGenerationError({
        message: err.response?.data?.error || err.message || 'Failed to generate roadmap. Please try again.',
        retryable: true,
        errorCode: 'CRITICAL_FAILURE'
      });
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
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
    setBlueprintId(null);
    setError(null);
    setGenerationError(null);
    setExistingEnrollment(null);
    dispatch(clearAllContent()); // Clear cached roadmap content from Redux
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
        {/* NEW: Recommended Career Archetypes Quick Select */}
        {configuration.recommendedStacks && configuration.recommendedStacks.length > 0 && (
          <div className="mb-8 pb-8 border-b border-gray-200">
            <div className="flex items-center space-x-2 mb-4">
              <Sparkles className="w-5 h-5 text-blue-600" />
              <h3 className="text-xl font-bold text-gray-900">Career Paths</h3>
              <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded">
                QUICK SELECT
              </span>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Choose a pre-configured path or customize your own selection below
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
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
            // Deduplicate tools array to prevent duplicate key errors
            const uniqueTools = [...new Set(tools)];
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

        {/* Validation Errors */}
        {validationErrors.length > 0 && (
          <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-start space-x-2 mb-2">
              <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
              <h4 className="font-semibold text-red-900">Validation Errors</h4>
            </div>
            <ul className="ml-7 space-y-1">
              {validationErrors.map((err, idx) => (
                <li key={idx} className="text-sm text-red-700">• {err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Suggested Auto-Fixes */}
        {suggestedFixes.length > 0 && (
          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-start space-x-2 mb-3">
              <Zap className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <h4 className="font-semibold text-blue-900">Quick Fixes Available</h4>
                <p className="text-xs text-blue-700 mt-1">We can auto-select missing tools to complete your stack:</p>
              </div>
            </div>
            <ul className="ml-7 space-y-1 mb-3">
              {suggestedFixes.map((fix, idx) => (
                <li key={idx} className="text-sm text-blue-700">
                  • Add <span className="font-semibold">{fix.tool}</span> to {fix.domain} - {fix.reason}
                </li>
              ))}
            </ul>
            <button
              onClick={handleApplyFixes}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              ✨ Apply Auto-Fixes
            </button>
          </div>
        )}

        {/* Validation Warnings */}
        {validationWarnings.length > 0 && (
          <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex items-start space-x-2 mb-2">
              <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
              <h4 className="font-semibold text-yellow-900">Suggestions</h4>
            </div>
            <ul className="ml-7 space-y-1">
              {validationWarnings.map((warn, idx) => (
                <li key={idx} className="text-sm text-yellow-700">{warn}</li>
              ))}
            </ul>
          </div>
        )}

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
            onClick={() => {
              // Check if user is already enrolled in this career before generating
              const trimmedName = careerName.trim().toLowerCase();
              const match = roadmaps?.find(r =>
                r.careerName?.toLowerCase() === trimmedName && r.status === 'active'
              );
              if (match) {
                setExistingEnrollment(match);
              } else {
                setExistingEnrollment(null);
                handleGenerateRoadmap();
              }
            }}
            disabled={isGenerating || validationErrors.length > 0}
            className="px-8 py-4 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all flex items-center space-x-2"
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{generationProgress?.message || 'Generating Roadmap...'}</span>
              </>
            ) : (
              <>
                <Rocket className="w-5 h-5" />
                <span>Generate Roadmap</span>
              </>
            )}
          </button>
        </div>

        {/* Streaming Progress Indicator */}
        {isGenerating && generationProgress && (
          <div
            className="mt-6 p-4 bg-indigo-50 border border-indigo-200 rounded-xl animate-in fade-in"
            aria-live="polite"
            aria-atomic="false"
          >
            <div className="flex items-center space-x-3 mb-2">
              {/* Purely decorative pulsing dot — hidden from screen readers */}
              <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" aria-hidden="true" />
              <span className="text-sm font-medium text-indigo-800">
                {generationProgress.phase === 'architect' && '🏗️ Phase 1/3 — Designing curriculum structure'}
                {generationProgress.phase === 'builder' && `🔨 Phase 2/3 — Building tool syllabi`}
                {generationProgress.phase === 'integration' && '🔗 Phase 3/3 — Analyzing integration gaps'}
                {generationProgress.phase === 'complete' && '✅ Generation complete!'}
                {generationProgress.phase === 'starting' && '⚡ Initializing...'}
              </span>
            </div>
            {generationProgress.phase === 'builder' && generationProgress.total > 0 && (
              <div className="mt-2">
                <div className="flex justify-between text-xs text-indigo-600 mb-1">
                  <span>{generationProgress.tool ? `Building: ${generationProgress.tool}` : 'Processing...'}</span>
                  <span aria-hidden="true">{generationProgress.current}/{generationProgress.total}</span>
                </div>
                <div className="w-full bg-indigo-200 rounded-full h-2">
                  <div
                    role="progressbar"
                    aria-valuenow={Math.round((generationProgress.current / generationProgress.total) * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Generating roadmap: ${generationProgress.current} of ${generationProgress.total} tools complete`}
                    className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${Math.round((generationProgress.current / generationProgress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Generation Error Card */}
        {generationError && !isGenerating && (
          <div className="mt-6 p-6 bg-red-50 border border-red-200 rounded-xl">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-5 h-5 text-red-600" />
              </div>
              <div className="flex-1">
                <h4 className="font-semibold text-red-900 text-lg">Roadmap Generation Failed</h4>
                <p className="text-sm text-red-700 mt-1">
                  {generationError.message}
                </p>
                {generationError.errorCode && generationError.errorCode !== 'CRITICAL_FAILURE' && (
                  <p className="text-xs text-red-500 mt-1 font-mono">
                    Error code: {generationError.errorCode}
                  </p>
                )}
                <div className="flex items-center gap-3 mt-4">
                  <button
                    onClick={() => setCurrentStep(2)}
                    className="px-4 py-2.5 text-red-700 border border-red-300 rounded-lg text-sm font-medium hover:bg-red-100 transition-colors"
                  >
                    Go Back to Edit
                  </button>
                  {generationError.retryable && (
                    <button
                      onClick={() => {
                        setGenerationError(null);
                        handleGenerateRoadmap();
                      }}
                      className="px-5 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Try Again
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Already Enrolled Notice */}
        {existingEnrollment && !isGenerating && (
          <div className="mt-6 p-6 bg-blue-50 border border-blue-200 rounded-xl">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                <CheckCircle className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1">
                <h4 className="font-semibold text-blue-900 text-lg">You're already enrolled!</h4>
                <p className="text-sm text-blue-700 mt-1">
                  You have an active roadmap for <span className="font-medium">{existingEnrollment.careerName}</span>
                  {existingEnrollment.progress != null && (
                    <> with <span className="font-semibold">{existingEnrollment.progress}%</span> progress</>
                  )}.
                </p>
                <div className="flex items-center gap-3 mt-4">
                  <button
                    onClick={() => {
                      setExistingEnrollment(null);
                      handleReset();
                    }}
                    className="px-4 py-2.5 text-blue-700 border border-blue-300 rounded-lg text-sm font-medium hover:bg-blue-100 transition-colors"
                  >
                    Create New Career
                  </button>
                  <button
                    onClick={() => navigate(`/career-roadmap/${existingEnrollment.enrollmentId}`)}
                    className="px-5 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
                  >
                    <ChevronRight className="w-4 h-4" />
                    Go to Course
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  /**
   * Render Step 4: Generated Roadmap - Interactive Version
   */
  const renderStep4 = () => (
    <InteractiveRoadmap
      roadmap={generatedRoadmap}
      blueprintId={blueprintId}
      onReset={handleReset}
    />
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
      <main className={`flex-1 min-w-0 ${currentStep === 4 ? 'p-0 overflow-hidden' : 'px-4 lg:px-6 py-10 pt-20 lg:pt-10'}`}>
        {/* Progress Indicator */}
        {currentStep < 4 && (
          <div className="max-w-3xl mx-auto mb-8">
            {/* Step circles and lines */}
            <div className="flex items-center justify-center mb-2">
              {[1, 2, 3].map((step, index) => (
                <div key={step} className="flex items-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center font-bold transition-all ${step < currentStep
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
                      className={`w-40 h-1 mx-4 transition-all ${step < currentStep ? 'bg-green-500' : 'bg-gray-200'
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
                    <span className={`text-sm whitespace-nowrap ${currentStep === item.step ? 'text-indigo-600 font-semibold' : 'text-gray-600'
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
        {isLoadingFromURL ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-600">Loading your roadmap...</p>
            </div>
          </div>
        ) : (
          <>
            {currentStep === 1 && !ambiguousMatches && renderStep1()}
            {currentStep === 1 && ambiguousMatches && (
              <AmbiguousSelection
                matches={ambiguousMatches.matches}
                originalQuery={careerName}
                message={ambiguousMatches.message}
                onSelect={handleCareerSelection}
                onCreateNew={handleCreateNewCareer}
                onCancel={handleCancelDisambiguation}
              />
            )}
            {currentStep === 2 && renderStep2()}
            {currentStep === 3 && renderStep3()}
            {currentStep === 4 && renderStep4()}
          </>
        )}
      </main>
    </div>
  );
};

export default CareerRoadmapBuilder;