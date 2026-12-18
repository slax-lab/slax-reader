-- Run as the migration owner so older Workers can delete bookmarks without direct cache-table access.
BEGIN;

CREATE FUNCTION "public"."sr_user_bookmark_translation_delete_with_bookmark"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    DELETE FROM "public"."sr_user_bookmark_translation"
    WHERE "user_bookmark_id" = OLD.id;
    RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION "public"."sr_user_bookmark_translation_delete_with_bookmark"() FROM PUBLIC;

CREATE TRIGGER "sr_user_bookmark_translation_delete_with_bookmark"
AFTER DELETE ON "public"."sr_user_bookmark"
FOR EACH ROW
EXECUTE FUNCTION "public"."sr_user_bookmark_translation_delete_with_bookmark"();

COMMIT;
