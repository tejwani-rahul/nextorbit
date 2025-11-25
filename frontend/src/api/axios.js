import axios from 'axios';

/**
 * Axios Client for Clerk-Authenticated Requests
 * 
 * Includes Clerk session token in Authorization header.
 * The backend clerkMiddleware() validates the token.
 * 
 * Note: Token is injected by calling setClerkToken() before making requests.
 * This is done in the Redux thunks where we have access to Clerk's getToken.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Store token setter function for use in Redux thunks
let tokenGetter = null;

export const setClerkTokenGetter = (getTokenFn) => {
  tokenGetter = getTokenFn;
};

// Request interceptor to add Clerk token to all requests
apiClient.interceptors.request.use(
  async (config) => {
    try {
      // Get Clerk session token if available
      if (tokenGetter) {
        const token = await tokenGetter();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    } catch (error) {
      console.warn('[API CLIENT] Failed to get Clerk token:', error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;

    // On auth errors, let Clerk handle the redirect
    if (status === 401 || status === 403) {
      console.warn('[API CLIENT] Authentication error - user may need to sign in');
      // Clerk's <RedirectToSignIn> component handles redirect
    }

    const normalizedError = new Error(
      error.response?.data?.message || error.response?.data?.errors?.[0] || 'An unexpected error occurred.'
    );
    normalizedError.response = error.response;
    return Promise.reject(normalizedError);
  }
);

export default apiClient;

