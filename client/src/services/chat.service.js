import api from './api.js';

export const chatService = {
  getConversation: async (id) => {
    const response = await api.get(`/chat/${id}`);
    return response.data;
  },

  sendMessage: async (messageData) => {
    const response = await api.post('/chat/messages', messageData);
    return response.data;
  },
};
