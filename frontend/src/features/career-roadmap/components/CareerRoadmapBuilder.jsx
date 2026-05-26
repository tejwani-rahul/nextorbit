import { useState, useEffect, useCallback, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import axios from '../../../api/axios';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import AmbiguousSelection from './AmbiguousSelection';
import InteractiveRoadmap, { InteractiveRoadmapSkeleton } from './InteractiveRoadmap';
import { validateStackSelection, formatValidationErrors, getSuggestedFixes, applyFixes } from '../../../utils/stackValidator';
import { clearAllContent } from '../store/roadmapContentSlice';
import {
  startGeneration,
  completeGeneration,
  failGeneration,
  clearGeneration,
  selectGenerationById,
} from '../../../store/slices/generationSlice';
import {
  fetchCareerRoadmaps,
  selectCareerRoadmaps,
  selectRoadmapGeneration,
  addRoadmapLocally,
  startRoadmapGeneration,
  updateRoadmapGenerationProgress,
  finishRoadmapGeneration,
  failRoadmapGeneration,
  dismissRoadmapGeneration,
} from '../store/careerRoadmapSlice';

// Builder step components
import StepCareerInput from './builder/StepCareerInput';
import StepConfigureTools from './builder/StepConfigureTools';
import StepPreview from './builder/StepPreview';
import StepGenerationStatus from './builder/StepGenerationStatus';
import StepProgressIndicator from './builder/StepProgressIndicator';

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
 * - /career-roadmap/:enrollmentId/:domainId - View a specific domain
 */

const CareerRoadmapBuilder = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { enrollmentId } = useParams(); // Get enrollmentId from URL params
  const { getToken } = useAuth(); // For streaming fetch auth
  const dispatch = useDispatch();

  const roadmaps = useSelector(selectCareerRoadmaps);
  const roadmapGeneration = useSelector(selectRoadmapGeneration);
  const activeCareerConfigGen = useSelector(selectGenerationById('career-config'));
  const activeCareerRoadmapGen = useSelector(selectGenerationById('career-roadmap'));

  // Step management
  const [currentStep, setCurrentStep] = useState(1); // 1: Input, 2: Configure, 3: Preview, 4: Generating, 5: Result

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
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [validationErrors, setValidationErrors] = useState([]);
  const [validationWarnings, setValidationWarnings] = useState([]);
  const [suggestedFixes, setSuggestedFixes] = useState([]); // NEW: Auto-fix suggestions
  const [ambiguousMatches, setAmbiguousMatches] = useState(null); // For semantic search disambiguation
  const [isLoadingFromURL, setIsLoadingFromURL] = useState(enrollmentId ? true : false); // Loading specific roadmap from URL
  const [generationProgress, setGenerationProgress] = useState(null); // { phase, message, current, total, tool }
  const [generationError, setGenerationError] = useState(null); // { message, retryable, errorCode }
  const [existingEnrollment, setExistingEnrollment] = useState(null); // Already enrolled detection

  // Track whether this component instance is still mounted.
  // The async handleGenerateRoadmap function keeps running even after the user navigates
  // away (component unmounts). We use this ref to decide whether to auto-navigate on
  // completion (user is still here) or just update Redux so the navbar shows DONE
  // (user navigated away and will come back themselves).
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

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
      setCurrentStep(5); // Jump to result view
      setIsLoadingFromURL(false);
    } catch (err) {
      if (err.name === 'ConditionError') {
        return;
      }
      console.error('Error loading roadmap:', err);
      setError(err.response?.data?.error || 'Failed to load roadmap');
      setIsLoadingFromURL(false);
    }
  }, [dispatch, roadmaps]);

  // Load specific roadmap from URL parameter
  useEffect(() => {
    if (enrollmentId) {
      loadRoadmapFromEnrollment(enrollmentId);
    }
  }, [enrollmentId, loadRoadmapFromEnrollment]);

  useEffect(() => {
    const status = roadmapGeneration?.status;

    // Sync active generation from Redux into local state
    if (status === 'generating' && roadmapGeneration?.progress) {
      setCareerName((prev) => prev || roadmapGeneration.careerName || '');
      setGenerationProgress(roadmapGeneration.progress);
      setCurrentStep(4);
      setIsGenerating(true);

      // Restore configuration and selectedTools from global tracker context if available
      if (activeCareerRoadmapGen?.context) {
        if (activeCareerRoadmapGen.context.configuration) {
          setConfiguration(activeCareerRoadmapGen.context.configuration);
        }
        if (activeCareerRoadmapGen.context.selectedTools) {
          setSelectedTools(activeCareerRoadmapGen.context.selectedTools);
        }
      }
      return;
    }

    // User navigated here with a failed generation in Redux — show error inline, dismiss from navbar
    if (status === 'failed' && roadmapGeneration?.error) {
      setCareerName((prev) => prev || roadmapGeneration.careerName || '');
      setGenerationError(roadmapGeneration.error);
      setCurrentStep(4);
      setIsGenerating(false);

      // Restore configuration and selectedTools from global tracker context if available
      if (activeCareerRoadmapGen?.context) {
        if (activeCareerRoadmapGen.context.configuration) {
          setConfiguration(activeCareerRoadmapGen.context.configuration);
        }
        if (activeCareerRoadmapGen.context.selectedTools) {
          setSelectedTools(activeCareerRoadmapGen.context.selectedTools);
        }
      }

      dispatch(dismissRoadmapGeneration());
      return;
    }

    // User navigated back here via the navbar DONE indicator while generation was completed away.
    // We have the enrollmentId stored — navigate directly to the result and clear the indicator.
    if (status === 'completed' && roadmapGeneration?.enrollmentId) {
      dispatch(dismissRoadmapGeneration());
      navigate(`/career-roadmap/${roadmapGeneration.enrollmentId}`);
    }
  }, [
    roadmapGeneration?.status,
    roadmapGeneration?.isGenerating,
    roadmapGeneration?.progress,
    roadmapGeneration?.careerName,
    roadmapGeneration?.error,
    roadmapGeneration?.enrollmentId,
    activeCareerRoadmapGen?.context,
    dispatch,
    navigate,
  ]);

  // Load roadmap from navigation state (from CareerRoadmapsList)
  useEffect(() => {
    if (location.state?.roadmap && !enrollmentId) {
      const roadmap = location.state.roadmap;
      setCareerName(roadmap.careerName);
      setSelectedTools(roadmap.selectedTools || {});
      setGeneratedRoadmap(roadmap.roadmapData);
      setCurrentStep(5); // Jump to result view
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

    // ── DEDUP GUARD ──
    if (activeCareerConfigGen && activeCareerConfigGen.status === 'generating') {
      console.log('🛑 [Builder] Blocked duplicate analysis — generation already in-flight for:', activeCareerConfigGen.label);
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setAiSuggestions([]);

    // Register in global generation tracker
    dispatch(startGeneration({
      id: 'career-config',
      type: 'career-config',
      label: queryName,
      route: '/career-roadmap/create',
      context: { careerName: queryName, selectedCareer, forceNew }
    }));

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

        if (isMountedRef.current) {
          setIsAnalyzing(false);
          dispatch(clearGeneration({ id: 'career-config' }));
        } else {
          dispatch(failGeneration({ id: 'career-config', error: 'Ambiguous career name. Please confirm specific career role.' }));
        }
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

      if (isMountedRef.current) {
        setConfiguration(analysisData);
        setSelectedTools(preselected);
        setIsAnalyzing(false);
        dispatch(clearGeneration({ id: 'career-config' }));
        setCurrentStep(2);
      } else {
        dispatch(completeGeneration({
          id: 'career-config',
          context: { 
            analysisData, 
            correctedName: analysisData.correctedName,
            preselected 
          }
        }));
      }
    } catch (err) {
      console.error('Analyze error [Full err]:', err);
      console.error('Analyze error [Response data]:', err.response?.data);
      console.error('Analyze error [err.message]:', err.message);
      
      if (err.response?.data?.suggestions) {
        setAiSuggestions(err.response.data.suggestions);
      }
      
      // Priority: backend message → details → error field → generic Axios message
      const displayMessage = err.response?.data?.message || err.response?.data?.details || err.response?.data?.error || err.message || 'Failed to analyze career. Please try again.';
      
      if (isMountedRef.current) {
        setError(displayMessage);
        setIsAnalyzing(false);
        dispatch(clearGeneration({ id: 'career-config' }));
      } else {
        dispatch(failGeneration({ id: 'career-config', error: displayMessage }));
      }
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
    dispatch(startRoadmapGeneration({
      careerName: careerName.trim(),
      progress: { phase: 'starting', message: 'Initializing roadmap generation...' },
    }));

    // Register in global generation tracker
    dispatch(startGeneration({
      id: 'career-roadmap',
      type: 'career-roadmap',
      label: careerName.trim(),
      route: '/career-roadmap/create',
      context: { careerName: careerName.trim(), configuration, selectedTools }
    }));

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
              // Ensure we stop generating state
              setIsGenerating(false);
              dispatch(failRoadmapGeneration({
                message: `Stream interrupted: ${readErr.message}`,
                retryable: true,
                errorCode: 'STREAM_ERROR'
              }));
              setGenerationError({
                message: `Stream interrupted: ${readErr.message}`,
                retryable: true,
                errorCode: 'STREAM_ERROR'
              });
              return;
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
                dispatch(updateRoadmapGenerationProgress(event));
              } else if (event.type === 'complete') {
                blueprintData = event.blueprint;
                dispatch(updateRoadmapGenerationProgress({
                  phase: 'complete',
                  message: 'Finalizing your roadmap...'
                }));
              } else if (event.type === 'error') {
                // Categorized error from backend — set generationError, don't throw
                const errorPayload = {
                  message: event.error || 'Generation failed',
                  retryable: event.retryable !== false, // default to retryable
                  errorCode: event.errorCode || 'UNKNOWN'
                };
                setGenerationError(errorPayload);
                dispatch(failRoadmapGeneration(errorPayload));
                setIsGenerating(false);
                setGenerationProgress(null);
                dispatch(failGeneration({ id: 'career-roadmap', error: event.error || 'Generation failed' }));
                return; // Exit stream processing — user stays on step 4 viewing the error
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
          const errorPayload = {
            message: 'Stream ended without receiving roadmap data. Please try again.',
            retryable: true,
            errorCode: 'STREAM_INCOMPLETE'
          };
          setGenerationError(errorPayload);
          dispatch(failRoadmapGeneration(errorPayload));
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

      if (isMountedRef.current) {
        // User is still on the generation page — auto-navigate to the result immediately.
        dispatch(dismissRoadmapGeneration());
        navigate(`/career-roadmap/${enrollmentData.enrollmentId}`);
      } else {
        // User navigated away while generation was running.
        // Mark as completed in Redux — navbar shows "DONE: {careerName}".
        // Storing enrollmentId so when user returns, we can navigate them directly.
        dispatch(finishRoadmapGeneration({ enrollmentId: enrollmentData.enrollmentId }));
      }
    } catch (err) {
      console.error('Generate error:', err);
      const errorPayload = {
        message: err.response?.data?.error || err.message || 'Failed to generate roadmap. Please try again.',
        retryable: true,
        errorCode: 'CRITICAL_FAILURE'
      };
      setGenerationError(errorPayload);
      dispatch(failRoadmapGeneration(errorPayload));
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  /**
   * Called by StepGenerationStatus when user clicks "View Roadmap".
   * Navigates to the result, clears the navbar indicator, and shows step 5.
   */
  const handleViewGeneratedRoadmap = () => {
    if (blueprintId) {
      navigate(`/career-roadmap/${blueprintId}`);
    }
    dispatch(dismissRoadmapGeneration());
    setCurrentStep(5);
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
    dispatch(dismissRoadmapGeneration());
    dispatch(clearAllContent()); // Clear cached roadmap content from Redux
    dispatch(clearGeneration({ id: 'career-roadmap' })); // Clear from global tracker
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-4 py-4">
        <div className="flex items-center justify-center">
          <h1 className="text-xl font-semibold text-gray-900">Career Roadmap</h1>
        </div>
      </div>

      <DashboardNavbar mobileTitle="Career Roadmap"/>
      <main className={`flex-1 min-w-0 ${currentStep === 5 || isLoadingFromURL ? 'p-0 overflow-hidden' : 'px-4 lg:px-6 py-10 pt-20 lg:pt-10'}`}>
        {/* Progress Indicator */}
        {currentStep < 5 && !isLoadingFromURL && (
          <StepProgressIndicator currentStep={currentStep} />
        )}

        {/* Step Content */}
          {isLoadingFromURL ? (
            <InteractiveRoadmapSkeleton />
          ) : (
          <>
            {currentStep === 1 && !ambiguousMatches && (
              <StepCareerInput
                careerName={careerName}
                setCareerName={setCareerName}
                isAnalyzing={isAnalyzing}
                error={error}
                suggestions={aiSuggestions}
                setSuggestions={setAiSuggestions}
                setError={setError}
                handleAnalyzeCareer={handleAnalyzeCareer}
              />
            )}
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
            {currentStep === 2 && (
              <StepConfigureTools
                careerName={careerName}
                configuration={configuration}
                selectedTools={selectedTools}
                setSelectedTools={setSelectedTools}
                toggleTool={toggleTool}
                error={error}
                setCurrentStep={setCurrentStep}
                handlePreview={handlePreview}
              />
            )}
            {currentStep === 3 && (
              <StepPreview
                careerName={careerName}
                configuration={configuration}
                selectedTools={selectedTools}
                validationErrors={validationErrors}
                validationWarnings={validationWarnings}
                suggestedFixes={suggestedFixes}
                handleApplyFixes={handleApplyFixes}
                error={error}
                setCurrentStep={setCurrentStep}
                roadmaps={roadmaps}
                setExistingEnrollment={setExistingEnrollment}
                handleGenerateRoadmap={handleGenerateRoadmap}
              />
            )}
            {currentStep === 4 && (
              <StepGenerationStatus
                careerName={careerName}
                isGenerating={isGenerating}
                generationProgress={generationProgress}
                generationError={generationError}
                generationStatus={roadmapGeneration?.status}
                generationEnrollmentId={blueprintId}
                setGenerationError={setGenerationError}
                handleGenerateRoadmap={handleGenerateRoadmap}
                existingEnrollment={existingEnrollment}
                setExistingEnrollment={setExistingEnrollment}
                handleReset={handleReset}
                handleViewRoadmap={handleViewGeneratedRoadmap}
                setCurrentStep={setCurrentStep}
                navigate={navigate}
              />
            )}
            {currentStep === 5 && (
              <InteractiveRoadmap
                roadmap={generatedRoadmap}
                blueprintId={blueprintId}
                onReset={handleReset}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default CareerRoadmapBuilder;

