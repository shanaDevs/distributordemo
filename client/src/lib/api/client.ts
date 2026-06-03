import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import Cookies from 'js-cookie';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

// Create axios instance
export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // For HTTP-only cookies
});

// Token management
let accessToken: string | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
  if (token) {
    Cookies.set('access_token', token, { expires: 1 }); // 1 day
  } else {
    Cookies.remove('access_token');
  }
};

export const getAccessToken = (): string | null => {
  if (accessToken) return accessToken;
  return Cookies.get('access_token') || null;
};

export const clearTokens = () => {
  accessToken = null;
  Cookies.remove('access_token');
};

// Request interceptor - add auth token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (!originalRequest) return Promise.reject(error);

    const isRefreshRequest = originalRequest.url?.includes('/users/refresh-token');
    if (error.response?.status === 401 && !originalRequest._retry && !isRefreshRequest) {
      originalRequest._retry = true;
      try {
        const response = await api.post<{ success: boolean; data: { accessToken: string } }>('/users/refresh-token', {});
        const token = response.data?.data?.accessToken;
        if (response.data?.success && token) {
          setAccessToken(token);
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          return api(originalRequest);
        }
      } catch {
        clearTokens();
        if (typeof window !== 'undefined') {
          const path = window.location.pathname;
          if (path !== '/login') window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
