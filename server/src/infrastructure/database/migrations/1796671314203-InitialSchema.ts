import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796671314203 implements MigrationInterface {
  name = 'InitialSchema1796671314203';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector`);
    await queryRunner.query(
      `CREATE TYPE "public"."MessageRole" AS ENUM('user', 'assistant')`,
    );
    await queryRunner.query(
      `CREATE TABLE "Message" ("id" SERIAL NOT NULL, "isSummarized" boolean NOT NULL DEFAULT false, "conversationId" uuid NOT NULL, "role" "public"."MessageRole" NOT NULL, "content" text NOT NULL, "createdAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7dd6398f0d1dcaf73df342fa325" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1c6f2c392c2c3c43f5287ced8d" ON "Message"  ("conversationId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "Conversation" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "summary" text, "createdAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d85d78217c1fe814df6326f8cdc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f7597a87c7b97dd81d72b04219" ON "Conversation"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."UserRole" AS ENUM('customer', 'admin')`,
    );
    await queryRunner.query(
      `CREATE TABLE "User" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" text NOT NULL, "password" text NOT NULL, "role" "public"."UserRole" NOT NULL DEFAULT 'customer', "createdAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4a257d2c9837248d70640b3e36e" UNIQUE ("email"), CONSTRAINT "PK_9862f679340fb2388436a5ab3e4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "document_chunks" ("id" SERIAL NOT NULL, "documentId" uuid NOT NULL, "chunkIndex" integer NOT NULL, "content" text NOT NULL, "embedding" vector, CONSTRAINT "UQ_c90b1c98cb81b5afb15defb972f" UNIQUE ("documentId", "chunkIndex"), CONSTRAINT "PK_7f9060084e9b872dbb567193978" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eaf9afaf30fb7e2ac25989db51" ON "document_chunks"  ("documentId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "filename" character varying NOT NULL, "mimeType" character varying NOT NULL, "userId" uuid, "createdAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "Message" ADD CONSTRAINT "FK_1c6f2c392c2c3c43f5287ced8d9" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "Conversation" ADD CONSTRAINT "FK_f7597a87c7b97dd81d72b04219f" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_chunks" ADD CONSTRAINT "FK_eaf9afaf30fb7e2ac25989db51b" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "document_chunks" DROP CONSTRAINT "FK_eaf9afaf30fb7e2ac25989db51b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Conversation" DROP CONSTRAINT "FK_f7597a87c7b97dd81d72b04219f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "Message" DROP CONSTRAINT "FK_1c6f2c392c2c3c43f5287ced8d9"`,
    );
    await queryRunner.query(`DROP TABLE "documents"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_eaf9afaf30fb7e2ac25989db51"`,
    );
    await queryRunner.query(`DROP TABLE "document_chunks"`);
    await queryRunner.query(`DROP TABLE "User"`);
    await queryRunner.query(`DROP TYPE "public"."UserRole"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f7597a87c7b97dd81d72b04219"`,
    );
    await queryRunner.query(`DROP TABLE "Conversation"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1c6f2c392c2c3c43f5287ced8d"`,
    );
    await queryRunner.query(`DROP TABLE "Message"`);
    await queryRunner.query(`DROP TYPE "public"."MessageRole"`);
  }
}
