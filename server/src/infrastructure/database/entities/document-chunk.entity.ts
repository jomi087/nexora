import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Document } from './document.entity.js';
import type { Relation } from 'typeorm';

@Entity('document_chunks')
@Unique(['documentId', 'chunkIndex'])
@Index(['documentId'])
export class DocumentChunk {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'uuid' })
  documentId: string;

  @Column()
  chunkIndex: number;

  @Column({ type: 'text' })
  content: string;

  @Column({
    type: 'vector',
    nullable: true,
    select: false,
  })
  embedding: number[] | null;

  @ManyToOne(() => Document, (document) => document.chunks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'documentId' })
  document: Relation<Document>;
}
