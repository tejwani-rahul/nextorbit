import { createSlice } from '@reduxjs/toolkit';

/**
 * Global Generation Tracker
 * 
 * Tracks active AI generation tasks across the app so that:
 * 1. Navigating away and back restores the generation screen
 * 2. The navbar shows a persistent indicator for in-progress generations
 * 3. Users can click the indicator to jump back to the generation view
 * 
 * Each generation task has:
 * - id: unique key (e.g., 'career-config', 'career-roadmap', 'skill-learning')
 * - type: 'career-config' | 'career-roadmap' | 'skill-learning'
 * - label: human-readable name (e.g., "Full Stack Developer")
 * - status: 'generating' | 'complete' | 'error'
 * - route: the URL to navigate back to
 * - startedAt: ISO timestamp
 * - progress: optional progress object { phase, message, current, total }
 * - context: any extra state needed to restore the UI (careerName, step, skillId, etc.)
 */

const generationSlice = createSlice({
  name: 'generation',
  initialState: {
    // Map of active generations: { [id]: { type, label, status, route, startedAt, progress, context } }
    active: {},
  },
  reducers: {
    startGeneration: (state, action) => {
      const { id, type, label, route, context = {} } = action.payload;
      state.active[id] = {
        type,
        label,
        status: 'generating',
        route,
        startedAt: new Date().toISOString(),
        progress: null,
        context,
      };
    },

    updateGenerationProgress: (state, action) => {
      const { id, progress, status, context } = action.payload;
      if (state.active[id]) {
        if (progress !== undefined) state.active[id].progress = progress;
        if (status !== undefined) state.active[id].status = status;
        if (context !== undefined) {
          state.active[id].context = { ...state.active[id].context, ...context };
        }
      }
    },

    /**
     * Marks generation as complete BUT keeps it in Redux.
     * The owning component must call clearGeneration() after it picks up the result.
     * This ensures the navbar indicator stays visible until the user returns.
     */
    completeGeneration: (state, action) => {
      const { id, context } = action.payload;
      if (state.active[id]) {
        state.active[id].status = 'complete';
        state.active[id].progress = { message: 'Complete!' };
        if (context) {
          state.active[id].context = { ...state.active[id].context, ...context };
        }
      }
    },

    failGeneration: (state, action) => {
      const { id, error } = action.payload;
      if (state.active[id]) {
        state.active[id].status = 'error';
        state.active[id].progress = { message: error || 'Generation failed' };
      }
    },

    /** Actually removes the generation entry from Redux. */
    clearGeneration: (state, action) => {
      const { id } = action.payload;
      delete state.active[id];
    },

    clearAllGenerations: (state) => {
      state.active = {};
    },
  },
});

export const {
  startGeneration,
  updateGenerationProgress,
  completeGeneration,
  failGeneration,
  clearGeneration,
  clearAllGenerations,
} = generationSlice.actions;

// Selectors
export const selectActiveGenerations = (state) => state.generation.active;
export const selectActiveGenerationsList = (state) => Object.entries(state.generation.active).map(([id, gen]) => ({ id, ...gen }));
export const selectGenerationById = (id) => (state) => state.generation.active[id] || null;
export const selectHasActiveGenerations = (state) => Object.keys(state.generation.active).length > 0;

export default generationSlice.reducer;
