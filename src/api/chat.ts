import { apiClient, API_ROUTES } from './client';

export const chatApi = {
  listConversations: async <T = unknown>(): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.chat.conversations);
    return data;
  },

  createServiceConversation: async <T = unknown>(payload: Record<string, unknown>): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.chat.createServiceConversation, payload);
    return data;
  },

  getServiceConversation: async <T = unknown>(serviceType: string, serviceId: string): Promise<T> => {
    const { data } = await apiClient.get<T>(
      API_ROUTES.chat.serviceConversation(serviceType, serviceId),
    );
    return data;
  },

  getMessages: async <T = unknown>(
    conversationId: string,
    params?: Record<string, unknown>,
  ): Promise<T> => {
    const { data } = await apiClient.get<T>(API_ROUTES.chat.conversationMessages(conversationId), {
      params,
    });
    return data;
  },

  sendMessage: async <T = unknown>(
    conversationId: string,
    payload: { content: string },
  ): Promise<T> => {
    const { data } = await apiClient.post<T>(
      API_ROUTES.chat.conversationMessages(conversationId),
      payload,
    );
    return data;
  },

  markRead: async <T = unknown>(conversationId: string): Promise<T> => {
    const { data } = await apiClient.post<T>(API_ROUTES.chat.markConversationRead(conversationId));
    return data;
  },
};
