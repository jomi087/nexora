import api from './api.js';

export const authService = {
  signup: async (userData) => {
    const response = await api.post('/auth/signup', userData);
    return response.data;
  },

  signin: async (userData) => {
    const response = await api.post('/auth/signin', userData);
    return response.data;
  },

  getMe: async (token) => {
    const response = await api.get('/auth/me', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    return response.data;
  },
};
