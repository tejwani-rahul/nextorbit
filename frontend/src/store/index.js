import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import userMetadataReducer from './slices/userMetadataSlice';
import skillsReducer from './slices/skillsSlice';
import enrollmentReducer from './slices/enrollmentSlice';
import progressReducer from './slices/progressSlice';
import levelEnrollmentReducer from './slices/levelEnrollmentSlice';
import learningReducer from './slices/learningSlice';
import userProfileReducer from './slices/userProfileSlice';
import settingsReducer from './slices/settingsSlice';
import chatReducer from './slices/chatSlice';
import roadmapContentReducer from './slices/roadmapContentSlice';
import careerRoadmapReducer from './slices/careerRoadmapSlice';
import forumReducer from './slices/forumSlice';
import communityReducer from './slices/communitySlice';
import notificationReducer from './slices/notificationSlice';
import communityActivityReducer from './slices/communityActivitySlice';
import generationReducer from './slices/generationSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    userMetadata: userMetadataReducer,
    skills: skillsReducer,
    enrollment: enrollmentReducer,
    progress: progressReducer,
    levelEnrollment: levelEnrollmentReducer,
    learning: learningReducer,
    userProfile: userProfileReducer,
    settings: settingsReducer,
    chat: chatReducer,
    roadmapContent: roadmapContentReducer,
    careerRoadmap: careerRoadmapReducer,
    forum: forumReducer,
    community: communityReducer,
    notifications: notificationReducer,
    communityActivity: communityActivityReducer,
    generation: generationReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
});

export default store;

