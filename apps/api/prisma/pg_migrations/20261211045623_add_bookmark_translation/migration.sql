-- CreateTable
CREATE TABLE "sr_user_bookmark_translation" (
    "user_bookmark_id" INTEGER NOT NULL,
    "body_version" TEXT NOT NULL,
    "target_language" TEXT NOT NULL,
    "format_version" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sr_user_bookmark_translation_pkey" PRIMARY KEY ("user_bookmark_id","body_version","target_language","format_version")
);
