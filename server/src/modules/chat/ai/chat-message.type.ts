import { AvailableDocument } from "../../document/types/availableDocument.types.js";

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ConversationContext {
  summary: string | null;
  messages: ChatMessage[];
  userId: string;
  conversationId?: string;
  availableDocuments: AvailableDocument[];
}
