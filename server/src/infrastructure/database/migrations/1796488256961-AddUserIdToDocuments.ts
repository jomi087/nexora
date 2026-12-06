import { MigrationInterface, QueryRunner } from "typeorm";

export class AddUserIdToDocuments1796488256961 implements MigrationInterface {
    name = 'AddUserIdToDocuments1796488256961'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "documents" ADD "userId" uuid`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "userId"`);
    }

}
