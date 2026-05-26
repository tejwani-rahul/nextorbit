import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import userMetadataReducer from '../features/auth/store/userMetadataSlice';
import skillsReducer from '../features/skill-learning/store/skillsSlice';
import enrollmentReducer from '../features/skill-learning/store/enrollmentSlice';
import progressReducer from '../features/skill-learning/store/progressSlice';
import levelEnrollmentReducer from '../features/skill-learning/store/levelEnrollmentSlice';
import learningReducer from '../features/skill-learning/store/learningSlice';
import userProfileReducer from '../features/auth/store/userProfileSlice';
import settingsReducer from './slices/settingsSlice';
import chatReducer from '../features/career-counseling/store/chatSlice';
import roadmapContentReducer from '../features/career-roadmap/store/roadmapContentSlice';
import careerRoadmapReducer from '../features/career-roadmap/store/careerRoadmapSlice';
import forumReducer from '../features/community-forum/store/forumSlice';
import communityReducer from '../features/community-forum/store/communitySlice';
import notificationReducer from '../features/community-forum/store/notificationSlice';
import communityActivityReducer from '../features/community-forum/store/communityActivitySlice';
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

