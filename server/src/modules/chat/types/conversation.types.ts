import { Conversation } from "../../../infrastructure/database/entities/conversation.entity.js";

export type ExistingConversation = Pick<Conversation, 'userId' | 'summary'>;
