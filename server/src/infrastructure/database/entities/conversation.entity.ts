import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';

import { User } from './user.entity.js';
import type { User as UserType } from './user.entity.js';
import { Message } from './message.entity.js';

@Entity({ name: 'Conversation' })
@Index(['userId'])
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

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

  @ManyToOne(() => User, (user) => user.conversations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: UserType;

  @OneToMany(() => Message, (message) => message.conversation)
  messages: Message[];
}
