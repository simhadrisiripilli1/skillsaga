import axios from 'axios';

export const TOKEN_KEY = 'skillsaga_token';
export const USER_KEY = 'skillsaga_user';

const errorListeners = new Set();

export function onApiError(listener) {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

function emitApiError(message) {
  for (const fn of errorListeners) {
    try {
      fn(message);
    } catch {
      // Never let a listener break the error chain.
    }
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4010/api',
  timeout: 60_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = error?.config?.url || '';
    const isAuthCall =
      reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register');
    const isHealthCall = reqUrl.includes('/health');

    if (status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
      return Promise.reject(error);
    }

    // Broadcast unexpected server/network/rate-limit errors to the global Toast system.
    if (!isHealthCall && (!error?.response || status === 429 || status >= 500)) {
      emitApiError(getApiErrorMessage(error));
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err?.response) {
    return 'You appear to be offline or the server is unreachable. Please check your connection and retry.';
  }
  return err.response?.data?.error?.message || fallback;
}
