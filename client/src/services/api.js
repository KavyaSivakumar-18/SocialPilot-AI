import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // Allow bulk AI generation requests to finish cleanly
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('socialpilot_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      localStorage.removeItem('socialpilot_token');
      localStorage.removeItem('socialpilot_user');
      if (window.location.pathname !== '/login') {
        window.dispatchEvent(new CustomEvent('socialpilot:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.response?.data?.error) return error.response.data.error;
  if (error?.message === 'Network Error') {
    return 'Cannot reach the Backend. Ensure the Express Backend is running.';
  }
  return error?.message || fallback;
}

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const backendOrigin = API_BASE_URL.startsWith('http')
    ? API_BASE_URL.replace(/\/api\/?$/, '')
    : '';
  return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default api;
