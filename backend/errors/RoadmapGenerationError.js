/**
 * RoadmapGenerationError
 * 
 * Typed error for roadmap generation failures.
 * Carries structured metadata so the controller can stream
 * a categorized error event to the frontend.
 * 
 * Error Codes:
 *   ARCHITECT_FAILED  — Curriculum structure design failed (both primary + retry)
 *   MISSING_TOOLS     — Architect output doesn't cover all user-selected tools
 *   BUILDER_FAILED    — Deep content generation failed for one or more tools
 *   INTEGRATION_FAILED — Cross-tool integration analysis failed
 *   EMPTY_SYLLABUS    — Pipeline produced zero usable content
 */
class RoadmapGenerationError extends Error {
  /**
   * @param {string} code        Machine-readable error type
   * @param {string} userMessage  Human-friendly message for the UI
   * @param {Object} opts
   * @param {boolean} opts.retryable  Whether the user should see a "Try Again" button
   * @param {string}  opts.details    Optional extra context (e.g., tool list)
   */
  constructor(code, userMessage, { retryable = true, details = '' } = {}) {
    super(userMessage);
    this.name = 'RoadmapGenerationError';
    this.code = code;
    this.userMessage = userMessage;
    this.retryable = retryable;
    this.details = details;
  }
}

module.exports = RoadmapGenerationError;
