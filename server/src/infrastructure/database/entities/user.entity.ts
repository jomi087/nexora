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

export enum UserRole {
  CUSTOMER = 'customer',
  ADMIN = 'admin',
}

@Entity({ name: 'User' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', unique: true })
  email: string;

  @Column({ type: 'text' })
  password: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    enumName: 'UserRole',
    default: UserRole.CUSTOMER,
  })
  role: UserRole;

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
