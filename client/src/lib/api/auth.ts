import api, { setAccessToken, clearTokens } from './client';
import type { ApiResponse, AuthResponse, LoginCredentials, User } from '@/types';

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/users/login', credentials);
    const data = response.data?.data;
    const token = data?.accessToken ?? (data as { token?: string })?.token;
    if (response.data?.success && token) {
      setAccessToken(token);
    }
    return { ...data, user: data?.user, accessToken: token || '' };
  },

  async logout(): Promise<void> {
    try {
      await api.post('/users/logout');
    } finally {
      clearTokens();
    }
  },

  async getCurrentUser(): Promise<User | null> {
    try {
      const response = await api.get<ApiResponse<User>>('/users/me');
      return response.data?.data ?? null;
    } catch {
      return null;
    }
  },

  async refreshToken(): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/users/refresh-token');
    const data = response.data?.data;
    const token = data?.accessToken;
    if (response.data?.success && token) {
      setAccessToken(token);
    }
    return data;
  },

  async verifyEmail(data: { email: string; otp: string }): Promise<ApiResponse<any>> {
    const response = await api.post<ApiResponse<any>>('/users/verify-email', data);
    return response.data;
  },

  async resendOTP(email: string): Promise<ApiResponse<any>> {
    const response = await api.post<ApiResponse<any>>('/auth/resend-otp', { email });
    return response.data;
  },
};

export const authApi = authService;
