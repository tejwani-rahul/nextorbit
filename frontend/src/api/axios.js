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

const toUserFriendlyApiErrorMessage = (error) => {
  const responseData = error?.response?.data;
  const backendMessage = responseData?.message;
  const backendFirstError = Array.isArray(responseData?.errors)
    ? responseData.errors[0]
    : responseData?.errors?.[0];

  if (backendMessage) {
    return backendMessage;
  }

  if (backendFirstError) {
    return typeof backendFirstError === 'string'
      ? backendFirstError
      : backendFirstError?.message || 'Request validation failed.';
  }

  const status = error?.response?.status;
  const code = error?.code;
  const rawMessage = (error?.message || '').toLowerCase();

  if (code === 'ECONNABORTED') {
    return 'Request timed out. Please try again.';
  }

  if (code === 'ERR_NETWORK' || rawMessage.includes('network')) {
    return 'Server is unreachable right now. Please check your connection or try again shortly.';
  }

  if (!error?.response) {
    return 'Unable to reach the server. Please try again.';
  }

  if (status >= 500) {
    return 'Server error. Please try again in a moment.';
  }

  if (status === 404) {
    return 'Requested resource was not found.';
  }

  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }

  return 'Something went wrong. Please try again.';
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
  async (error) => {
    const status = error.response?.status;

    // On auth errors, let Clerk handle the redirect
    if (status === 401 || status === 403) {
      console.warn('[API CLIENT] Authentication error - user may need to sign in');
    }

    // Handle Blob error responses (common when responseType is 'blob')
    if (error.response?.data instanceof Blob && error.response.data.type === 'application/json') {
      try {
        const text = await error.response.data.text();
        const data = JSON.parse(text);
        if (data.message) {
          const normalizedError = new Error(data.message);
          normalizedError.response = error.response;
          normalizedError.status = status;
          return Promise.reject(normalizedError);
        }
      } catch (e) {
        console.error('[API CLIENT] Failed to parse blob error:', e);
      }
    }

    const normalizedError = new Error(toUserFriendlyApiErrorMessage(error));
    normalizedError.response = error.response;
    normalizedError.code = error.code;
    normalizedError.status = status;
    return Promise.reject(normalizedError);
  }
);

export default apiClient;

