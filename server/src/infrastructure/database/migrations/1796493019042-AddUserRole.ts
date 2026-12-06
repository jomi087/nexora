import { MigrationInterface, QueryRunner } from "typeorm";

export class AddUserRole1796493019042 implements MigrationInterface {
    name = 'AddUserRole1796493019042'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."UserRole" AS ENUM('customer', 'admin')`);
        await queryRunner.query(`ALTER TABLE "User" ADD "role" "public"."UserRole" NOT NULL DEFAULT 'customer'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "User" DROP COLUMN "role"`);
        await queryRunner.query(`DROP TYPE "public"."UserRole"`);
    }

}
