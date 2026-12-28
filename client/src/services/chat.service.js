import api from './api.js';

export const chatService = {
  getConversation: async (id) => {
    const response = await api.get(`/chat/${id}`);
    return response.data;
  },

  // sendMessage: async (messageData) => {
  //   const response = await api.post('/chat/messages', messageData);
  //   return response.data;
  // },

  sendMessageStream: async (
    messageData,
    { onMeta, onStatus, onDelta, onDone, signal } = {},
  ) => {
    const token = localStorage.getItem('token');
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '';

    const response = await fetch(`${baseUrl}/chat/messages/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(messageData),
      signal,
    });

    if (!response.ok) {
      let errorMessage = `Request failed (${response.status})`;
      try {
        const errBody = await response.json();
        if (errBody?.message) {
          errorMessage = Array.isArray(errBody.message)
            ? errBody.message.join(', ')
            : errBody.message;
        }
      } catch {
        // Ignore non-JSON error bodies.
      }
      throw new Error(errorMessage);
    }

    if (!response.body) {
      throw new Error('Streaming is not supported by this browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const processBlock = (block) => {
      if (!block.trim()) return;

      let eventName = 'message';
      const dataLines = [];

      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }

      if (dataLines.length === 0) return;

      const payload = JSON.parse(dataLines.join('\n'));

      switch (eventName) {
        case 'meta':
          onMeta?.(payload);
          break;
        case 'status':
          onStatus?.(payload);
          break;
        case 'delta':
          onDelta?.(payload);
          break;
        case 'done':
          onDone?.(payload);
          break;
        case 'error':
          throw new Error(payload?.message || 'Streaming error');
        default:
          break;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let separatorIndex;
      while ((separatorIndex = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);
        processBlock(block);
      }
    }

    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim()) {
      processBlock(buffer);
    }
  },

  uploadDocument: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/documents/upload', formData);
    return response.data;
  },

  getDocuments: async () => {
    const response = await api.get('/documents');
    return response.data;
  },

  deleteDocument: async (documentId) => {
    const response = await api.delete(`/documents/${documentId}`);
    return response.data;
  },
};
