BEGIN;

-- Prisma owns the column shape. The Discover page shows how many members each
-- Collection gained this week; triggers keep the count so no read counts rows.
ALTER TABLE "sr_user_collection_stats"
ADD COLUMN "last_weekly_at" TIMESTAMP(3),
ADD COLUMN "last_weekly_count" INTEGER NOT NULL DEFAULT 0;

-- The week starts on Monday 00:00 in Asia/Shanghai. Stored timestamps are UTC
-- without a zone, so the start is returned the same way.
CREATE OR REPLACE FUNCTION "sr_collection_week_start"()
RETURNS TIMESTAMP(3) AS $$
    SELECT (date_trunc('week', now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'UTC'
$$ LANGUAGE sql STABLE;

-- last_weekly_count counts the members added since the week of
-- last_weekly_at began. A count from an earlier week is stale: readers treat it
-- as 0 and the next addition restarts it, so no scheduled reset is needed. A
-- member's added time is its starred_at, or created_at when it was inserted
-- starred without one, as in the Collection list order.

CREATE OR REPLACE FUNCTION "sr_user_collection_stats_after_bookmark_insert"()
RETURNS TRIGGER AS $$
DECLARE
    week_start TIMESTAMP(3) := "sr_collection_week_start"();
BEGIN
    UPDATE "sr_user_collection_stats" AS stats
    SET "starred_count" = stats."starred_count" + inserted."delta",
        "last_weekly_count" = CASE
            WHEN inserted."weekly_delta" = 0 THEN stats."last_weekly_count"
            WHEN stats."last_weekly_at" >= week_start THEN stats."last_weekly_count" + inserted."weekly_delta"
            ELSE inserted."weekly_delta"
        END,
        "last_weekly_at" = CASE WHEN inserted."weekly_delta" = 0 THEN stats."last_weekly_at" ELSE now() AT TIME ZONE 'UTC' END,
        "last_modified_at" = CURRENT_TIMESTAMP,
        "updated_at" = CURRENT_TIMESTAMP
    FROM (
        SELECT "user_id" AS "owner_id",
               COUNT(*)::integer AS "delta",
               (COUNT(*) FILTER (WHERE COALESCE("starred_at", "created_at") >= week_start))::integer AS "weekly_delta"
        FROM inserted_bookmarks
        WHERE "is_starred" = true
          AND "deleted_at" IS NULL
        GROUP BY "user_id"
    ) AS inserted
    WHERE stats."owner_id" = inserted."owner_id";

    INSERT INTO "sr_user_bookmark_stats" AS stats
        ("bookmark_uuid", "comment_count", "first_comment", "collection_id", "owner_id", "created_at")
    SELECT bookmark."uuid",
           0,
           NULL,
           collection."id",
           bookmark."user_id",
           CURRENT_TIMESTAMP
    FROM inserted_bookmarks AS bookmark
    INNER JOIN "sr_user_collection" AS collection
      ON collection."owner_id" = bookmark."user_id"
     AND collection."status" = 1
    WHERE bookmark."is_starred" = true
      AND bookmark."deleted_at" IS NULL
    ON CONFLICT ("bookmark_uuid") DO UPDATE
    SET "collection_id" = EXCLUDED."collection_id"
    WHERE stats."collection_id" IS NULL;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "trigger_user_bookmark_before_update"()
RETURNS TRIGGER AS $$
DECLARE
    counted_before BOOLEAN := OLD."is_starred" = true AND OLD."deleted_at" IS NULL;
    counted_after BOOLEAN := NEW."is_starred" = true AND NEW."deleted_at" IS NULL;
    week_start TIMESTAMP(3) := "sr_collection_week_start"();
    removed_this_week BOOLEAN := COALESCE(OLD."starred_at", OLD."created_at") >= week_start;
    added_this_week BOOLEAN;
BEGIN
    IF OLD."is_starred" IS DISTINCT FROM NEW."is_starred" THEN
        IF NEW."is_starred" = true THEN
            NEW."starred_at" = CURRENT_TIMESTAMP;
        ELSE
            NEW."starred_at" = NULL;
        END IF;
    END IF;

    IF OLD."archive_status" IS DISTINCT FROM NEW."archive_status" THEN
        IF NEW."archive_status" = 1 THEN
            NEW."archived_at" = CURRENT_TIMESTAMP;
        ELSE
            NEW."archived_at" = NULL;
        END IF;
    END IF;

    added_this_week := COALESCE(NEW."starred_at", NEW."created_at") >= week_start;

    IF OLD."user_id" IS DISTINCT FROM NEW."user_id" OR counted_before IS DISTINCT FROM counted_after THEN
        IF counted_before THEN
            UPDATE "sr_user_collection_stats"
            SET "starred_count" = GREATEST("starred_count" - 1, 0),
                "last_weekly_count" = CASE
                    WHEN removed_this_week AND "last_weekly_at" >= week_start THEN GREATEST("last_weekly_count" - 1, 0)
                    ELSE "last_weekly_count"
                END,
                "last_modified_at" = CURRENT_TIMESTAMP,
                "updated_at" = CURRENT_TIMESTAMP
            WHERE "owner_id" = OLD."user_id";
        END IF;

        IF counted_after THEN
            UPDATE "sr_user_collection_stats"
            SET "starred_count" = "starred_count" + 1,
                "last_weekly_count" = CASE
                    WHEN NOT added_this_week THEN "last_weekly_count"
                    WHEN "last_weekly_at" >= week_start THEN "last_weekly_count" + 1
                    ELSE 1
                END,
                "last_weekly_at" = CASE WHEN added_this_week THEN now() AT TIME ZONE 'UTC' ELSE "last_weekly_at" END,
                "last_modified_at" = CURRENT_TIMESTAMP,
                "updated_at" = CURRENT_TIMESTAMP
            WHERE "owner_id" = NEW."user_id";
        END IF;
    END IF;

    IF NOT counted_before AND counted_after THEN
        INSERT INTO "sr_user_bookmark_stats" AS stats
            ("bookmark_uuid", "comment_count", "first_comment", "collection_id", "owner_id", "created_at")
        SELECT NEW."uuid",
               0,
               NULL,
               collection."id",
               NEW."user_id",
               CURRENT_TIMESTAMP
        FROM "sr_user_collection" AS collection
        WHERE collection."owner_id" = NEW."user_id"
          AND collection."status" = 1
        ON CONFLICT ("bookmark_uuid") DO UPDATE
        SET "collection_id" = EXCLUDED."collection_id"
        WHERE stats."collection_id" IS NULL;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "sr_user_bookmark_stats_delete_with_bookmark"()
RETURNS TRIGGER AS $$
DECLARE
    week_start TIMESTAMP(3) := "sr_collection_week_start"();
BEGIN
    DELETE FROM "sr_user_bookmark_stats" AS stats
    USING deleted_bookmarks AS bookmark
    WHERE stats."bookmark_uuid" = bookmark."uuid";

    UPDATE "sr_user_collection_stats" AS stats
    SET "starred_count" = GREATEST(stats."starred_count" - deleted."delta", 0),
        "last_weekly_count" = CASE
            WHEN stats."last_weekly_at" >= week_start THEN GREATEST(stats."last_weekly_count" - deleted."weekly_delta", 0)
            ELSE stats."last_weekly_count"
        END,
        "last_modified_at" = CURRENT_TIMESTAMP,
        "updated_at" = CURRENT_TIMESTAMP
    FROM (
        SELECT "user_id" AS "owner_id",
               COUNT(*)::integer AS "delta",
               (COUNT(*) FILTER (WHERE COALESCE("starred_at", "created_at") >= week_start))::integer AS "weekly_delta"
        FROM deleted_bookmarks
        WHERE "is_starred" = true
          AND "deleted_at" IS NULL
        GROUP BY "user_id"
    ) AS deleted
    WHERE stats."owner_id" = deleted."owner_id";

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Backfill the current week for open Collections only. Each probe walks the
-- owner's live starred rows through the existing starred_at and created_at
-- indexes, newest first, so it reads only this week's rows.
UPDATE "sr_user_collection_stats" AS stats
SET "last_weekly_count" = weekly."count",
    "last_weekly_at" = now() AT TIME ZONE 'UTC'
FROM (
    SELECT collection."id" AS "collection_id",
           (
               SELECT COUNT(*)::integer
               FROM "sr_user_bookmark" AS bookmark
               WHERE bookmark."user_id" = collection."owner_id"
                 AND bookmark."deleted_at" IS NULL
                 AND bookmark."is_starred" = true
                 AND bookmark."starred_at" >= "sr_collection_week_start"()
           ) + (
               SELECT COUNT(*)::integer
               FROM "sr_user_bookmark" AS bookmark
               WHERE bookmark."user_id" = collection."owner_id"
                 AND bookmark."deleted_at" IS NULL
                 AND bookmark."is_starred" = true
                 AND bookmark."starred_at" IS NULL
                 AND bookmark."created_at" >= "sr_collection_week_start"()
           ) AS "count"
    FROM "sr_user_collection" AS collection
    WHERE collection."status" = 1
) AS weekly
WHERE stats."collection_id" = weekly."collection_id"
  AND weekly."count" > 0;

COMMIT;
