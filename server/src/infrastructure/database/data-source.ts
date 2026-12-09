import { DataSource } from 'typeorm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { User } from './entities/user.entity.js';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';

import { loadEnvFile } from 'node:process';
import { Document } from './entities/document.entity.js';
import { DocumentChunk } from './entities/document-chunk.entity.js';

const nodeEnv = process.env.NODE_ENV;

if (!nodeEnv) {
  throw new Error('NODE_ENV is not defined');
}

loadEnvFile(`.env.${nodeEnv}`);

const currentDir = dirname(fileURLToPath(import.meta.url));
/*
 * fileURLToPath(import.meta.url)
 * Converts the current file's URL into a normal file system path.
 *
 * Example:
 *
 * Before fileURLToPath():
 * file:///C:/PersonalAI/server/src/infrastructure/database/data-source.ts
 *
 * After fileURLToPath():
 * C:\PersonalAI\server\src\infrastructure\database\data-source.ts
 *
 * dirname() extracts the directory path from the file path.
 *
 * Example:
 * C:\PersonalAI\server\src\infrastructure\database
 *
 * In short:
 * dirname(fileURLToPath(import.meta.url))
 *
 * Returns the directory path of the current file.
 */

//TypeORM DataSource object
export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [User, Conversation, Message, Document, DocumentChunk],
  migrations: [join(currentDir, 'migrations', '*{.ts,.js}')],
  synchronize: false,
});
