import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';

import { Conversation } from './conversation.entity.js';
import type { Relation } from 'typeorm';

@Entity({ name: 'User' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', unique: true })
  email: string;

  @Column({ type: 'text' })
  password: string;

  @CreateDateColumn({
    type: 'timestamptz',
    precision: 6,
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
    precision: 6,
  })
  updatedAt: Date;

  // Enables bidirectional navigation:
  // User can access its conversations through user.conversations,
  // while Conversation can access its associated user through conversation.user.
  @OneToMany(() => Conversation, (conversation) => conversation.user)
  conversations: Relation<Conversation[]>;
}
