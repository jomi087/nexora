import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateDocumentTables1796465033023 implements MigrationInterface {
    name = 'CreateDocumentTables1796465033023'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "document_chunks" ("id" SERIAL NOT NULL, "documentId" uuid NOT NULL, "chunkIndex" integer NOT NULL, "content" text NOT NULL, "embedding" vector, CONSTRAINT "UQ_c90b1c98cb81b5afb15defb972f" UNIQUE ("documentId", "chunkIndex"), CONSTRAINT "PK_7f9060084e9b872dbb567193978" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_eaf9afaf30fb7e2ac25989db51" ON "document_chunks"  ("documentId") `);
        await queryRunner.query(`CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "filename" character varying NOT NULL, "mimeType" character varying NOT NULL, "createdAt" TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "document_chunks" ADD CONSTRAINT "FK_eaf9afaf30fb7e2ac25989db51b" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "document_chunks" DROP CONSTRAINT "FK_eaf9afaf30fb7e2ac25989db51b"`);
        await queryRunner.query(`DROP TABLE "documents"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_eaf9afaf30fb7e2ac25989db51"`);
        await queryRunner.query(`DROP TABLE "document_chunks"`);
    }

}
