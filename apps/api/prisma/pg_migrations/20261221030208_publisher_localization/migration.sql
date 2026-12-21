-- AlterTable
ALTER TABLE "sr_user_bookmark" ADD COLUMN     "title_translations" JSONB;

-- AlterTable
ALTER TABLE "sr_user_collection" ADD COLUMN     "translations" JSONB;
