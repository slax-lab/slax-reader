-- Older API Workers can permanently delete bookmarks while beta writes translations.
CREATE FUNCTION "sr_user_bookmark_translation_delete_with_bookmark"()
RETURNS TRIGGER AS $$
BEGIN
    DELETE FROM "sr_user_bookmark_translation"
    WHERE "user_bookmark_id" = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "sr_user_bookmark_translation_delete_with_bookmark"
AFTER DELETE ON "sr_user_bookmark"
FOR EACH ROW
EXECUTE FUNCTION "sr_user_bookmark_translation_delete_with_bookmark"();
