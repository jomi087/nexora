import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { Conversation } from './conversation.entity.js';
import type { Relation } from 'typeorm';

export enum MessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
}

@Entity({ name: 'Message' })
@Index(['conversationId'])
export class Message {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'boolean', default: false })
  isSummarized: boolean;

  @Column({ type: 'uuid' })
  conversationId: string;

  @Column({
    type: 'enum',
    enum: MessageRole,
    enumName: 'MessageRole',
  })
  role: MessageRole;

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({
    type: 'timestamptz',
    precision: 6,
  })
  createdAt: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversationId' })
  conversation: Relation<Conversation>;
}
