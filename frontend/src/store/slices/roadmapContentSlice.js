import { createSlice } from '@reduxjs/toolkit';

/**
 * Redux slice for caching roadmap content (enriched units) at the topic level.
 * 
 * Structure:
 *   topics: {
 *     [topicId]: {
 *       units: [...],          // Array of enriched unit objects
 *       source: 'cache' | 'generated',
 *       fetchedAt: timestamp
 *     }
 *   }
 *   loading: { [topicId]: true/false }  // Per-topic loading state
 *   errors:  { [topicId]: 'error msg' } // Per-topic error messages
 */

const roadmapContentSlice = createSlice({
    name: 'roadmapContent',
    initialState: {
        topics: {},     // Keyed by topicId → { units, source, fetchedAt }
        loading: {},    // Keyed by topicId → boolean
        errors: {},     // Keyed by topicId → string | null
    },
    reducers: {
        // Mark a topic as loading
        fetchTopicContentStart(state, action) {
            const { topicId } = action.payload;
            state.loading[topicId] = true;
            state.errors[topicId] = null;
        },

        // Store fetched/generated units for a topic
        fetchTopicContentSuccess(state, action) {
            const { topicId, units, source } = action.payload;
            state.topics[topicId] = {
                units,
                source,
                fetchedAt: Date.now(),
            };
            state.loading[topicId] = false;
            state.errors[topicId] = null;
        },

        // Record an error for a topic fetch
        fetchTopicContentError(state, action) {
            const { topicId, error } = action.payload;
            state.loading[topicId] = false;
            state.errors[topicId] = error;
        },

        // Clear all cached content (e.g., on roadmap reset)
        clearAllContent(state) {
            state.topics = {};
            state.loading = {};
            state.errors = {};
        },

        // Clear a specific topic's error (to allow retry)
        clearTopicError(state, action) {
            const { topicId } = action.payload;
            state.errors[topicId] = null;
        },
    },
});

export const {
    fetchTopicContentStart,
    fetchTopicContentSuccess,
    fetchTopicContentError,
    clearAllContent,
    clearTopicError,
} = roadmapContentSlice.actions;

// --- Selectors ---

/** Get enriched units for a topic (or null if not cached) */
export const selectTopicContent = (state, topicId) =>
    state.roadmapContent.topics[topicId] || null;

/** Check if a topic is currently loading */
export const selectTopicLoading = (state, topicId) =>
    !!state.roadmapContent.loading[topicId];

/** Get error message for a topic (or null) */
export const selectTopicError = (state, topicId) =>
    state.roadmapContent.errors[topicId] || null;

/** Get a specific enriched unit by title from a cached topic */
export const selectUnitByTitle = (state, topicId, unitTitle) => {
    const topicData = state.roadmapContent.topics[topicId];
    if (!topicData?.units) return null;
    return topicData.units.find(u => u.title === unitTitle) || null;
};

export default roadmapContentSlice.reducer;
