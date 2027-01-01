-- Groups that are safe to invite friends into: notes to yourself are only yours, members see a shared
-- habit's days from when it was shared (at most the last 31), and people can leave or be removed.
-- Needs 09 to 11 first. Safe to run again, and versions of the app from before it keep working.

BEGIN;

-- Notes to yourself ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS "habit_notes" (
	-- Deferred, because the note is written while its habit is still being inserted
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	-- Empty = cleared by the user
	"body" text NOT NULL DEFAULT '' CHECK (char_length("body") <= 2000),
	"seen" boolean NOT NULL DEFAULT false,
	PRIMARY KEY ("habit_id", "user_id")
);

ALTER TABLE "habit_notes" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_notes_self" ON "habit_notes";
CREATE POLICY "habit_notes_self" ON "habit_notes" FOR ALL USING (auth.uid() = "user_id") WITH CHECK (auth.uid() = "user_id");
GRANT SELECT, INSERT, UPDATE, DELETE ON "habit_notes" TO authenticated, service_role;

-- The app writes the note with the habit ("note" and "noteSeen" in details); it is moved to its own
-- table on the way in, so the habit a group reads never holds it.
CREATE OR REPLACE FUNCTION public.move_habit_note() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
	IF NEW.details ? 'note' THEN
		INSERT INTO habit_notes (habit_id, user_id, body, seen)
		VALUES (NEW.id, NEW.user_id, left(coalesce(NEW.details->>'note', ''), 2000), coalesce(NEW.details->>'noteSeen' = 'true', false))
		ON CONFLICT (habit_id, user_id) DO UPDATE SET body = excluded.body, seen = excluded.seen;
	END IF;
	NEW.details := NEW.details - 'note' - 'noteSeen';
	RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS "habits_move_note" ON "habits";
CREATE TRIGGER "habits_move_note" BEFORE INSERT OR UPDATE ON "habits"
	FOR EACH ROW EXECUTE FUNCTION public.move_habit_note();

-- The notes already stored with habits
UPDATE habits SET details = details WHERE details ? 'note' OR details ? 'noteSeen';

-- Since when a habit is shared --------------------------------------------

ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "shared_since" date;

CREATE OR REPLACE FUNCTION public.set_habit_shared_since() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
	IF NEW.group_id IS NULL THEN
		NEW.shared_since := NULL;
	ELSIF TG_OP = 'INSERT' THEN
		-- A copy made when someone leaves keeps the date of the habit it was made from
		NEW.shared_since := coalesce(nullif(current_setting('app.shared_since', true), '')::date, today);
	ELSIF NEW.group_id IS DISTINCT FROM OLD.group_id THEN
		NEW.shared_since := today;
	ELSE
		NEW.shared_since := coalesce(OLD.shared_since, today);
	END IF;
	RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS "habits_shared_since" ON "habits";
CREATE TRIGGER "habits_shared_since" BEFORE INSERT OR UPDATE ON "habits"
	FOR EACH ROW EXECUTE FUNCTION public.set_habit_shared_since();

-- Habits that were shared before this
UPDATE habits SET group_id = group_id WHERE group_id IS NOT NULL AND shared_since IS NULL;

-- Which days of a shared habit the signed-in member may reach
CREATE OR REPLACE FUNCTION public.is_habit_day_shared(hid uuid, on_day date) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (
		SELECT 1 FROM habits h
		WHERE h.id = hid AND h.group_id IS NOT NULL AND public.is_habit_group_member(h.group_id)
		AND on_day >= h.shared_since AND on_day >= (now() AT TIME ZONE 'Asia/Jakarta')::date - 30
	)
$$;

CREATE OR REPLACE FUNCTION public.is_own_habit(hid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (SELECT 1 FROM habits WHERE id = hid AND user_id = auth.uid())
$$;

-- Done once for the group: the habit's owner keeps all of its days.
DROP POLICY IF EXISTS "habit_logs_select" ON "habit_logs";
CREATE POLICY "habit_logs_select" ON "habit_logs" FOR SELECT USING (public.is_own_habit(habit_id) OR public.is_habit_day_shared(habit_id, day));
DROP POLICY IF EXISTS "habit_logs_insert" ON "habit_logs";
CREATE POLICY "habit_logs_insert" ON "habit_logs" FOR INSERT WITH CHECK (
	auth.uid() = "user_id" AND (public.is_own_habit(habit_id) OR public.is_habit_day_shared(habit_id, day))
);
DROP POLICY IF EXISTS "habit_logs_update" ON "habit_logs";
CREATE POLICY "habit_logs_update" ON "habit_logs" FOR UPDATE
	USING (public.is_own_habit(habit_id) OR public.is_habit_day_shared(habit_id, day))
	WITH CHECK (auth.uid() = "user_id" AND (public.is_own_habit(habit_id) OR public.is_habit_day_shared(habit_id, day)));
DROP POLICY IF EXISTS "habit_logs_delete" ON "habit_logs";
CREATE POLICY "habit_logs_delete" ON "habit_logs" FOR DELETE USING (public.is_own_habit(habit_id) OR public.is_habit_day_shared(habit_id, day));

-- Done by each member: your own days are always yours, other people's only while shared with you.
DROP POLICY IF EXISTS "habit_member_logs_select" ON "habit_member_logs";
CREATE POLICY "habit_member_logs_select" ON "habit_member_logs" FOR SELECT USING (
	auth.uid() = "user_id" OR public.is_habit_day_shared(habit_id, day)
);

-- Leaving and removing ------------------------------------------------------

-- Takes a member out. The habits they made stay with them, private. The others get a copy of each,
-- with their own days, owned by whoever has been in the group longest.
CREATE OR REPLACE FUNCTION public.drop_habit_group_member(gid uuid, leaver uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
	heir uuid;
	old habits%ROWTYPE;
	copy uuid;
BEGIN
	PERFORM 1 FROM habit_groups WHERE id = gid FOR UPDATE;
	DELETE FROM habit_group_members WHERE group_id = gid AND user_id = leaver;
	IF NOT FOUND THEN RETURN; END IF;

	SELECT user_id INTO heir FROM habit_group_members WHERE group_id = gid ORDER BY joined_at, user_id LIMIT 1;
	IF heir IS NULL THEN
		DELETE FROM habit_groups WHERE id = gid;
		RETURN;
	END IF;
	UPDATE habit_groups SET created_by = heir WHERE id = gid AND created_by = leaver;

	FOR old IN SELECT * FROM habits WHERE group_id = gid AND user_id = leaver LOOP
		copy := gen_random_uuid();
		PERFORM set_config('app.shared_since', old.shared_since::text, true);
		INSERT INTO habits (id, user_id, name, kind, target, since, weekdays, created_at, group_id, details)
		VALUES (copy, heir, old.name, old.kind, old.target, old.since, old.weekdays, old.created_at, gid, old.details);
		PERFORM set_config('app.shared_since', '', true);

		INSERT INTO habit_logs (habit_id, user_id, day, value)
		SELECT copy, l.user_id, l.day, l.value FROM habit_logs l
		WHERE l.habit_id = old.id AND l.day >= old.shared_since
			AND l.user_id IN (SELECT user_id FROM habit_group_members WHERE group_id = gid);
		UPDATE habit_member_logs SET habit_id = copy WHERE habit_id = old.id AND user_id <> leaver;
		UPDATE habit_reflections SET habit_id = copy WHERE habit_id = old.id AND user_id <> leaver;
		-- Reminders (14_habit_reminders.sql) may not be there
		IF to_regclass('public.habit_reminders') IS NOT NULL THEN
			EXECUTE 'UPDATE habit_reminders SET habit_id = $1 WHERE habit_id = $2 AND user_id <> $3' USING copy, old.id, leaver;
		END IF;

		UPDATE habits SET group_id = NULL, details = details - 'each' - 'who' WHERE id = old.id;
	END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_habit_group(gid uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
	IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
	PERFORM public.drop_habit_group_member(gid, auth.uid());
END;
$$;

-- For the group's creator. Also changes the code, or the removed person could join again.
CREATE OR REPLACE FUNCTION public.remove_habit_group_member(gid uuid, member uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM habit_groups WHERE id = gid AND created_by = auth.uid()) OR member = auth.uid() THEN
		RAISE EXCEPTION 'not allowed';
	END IF;
	PERFORM public.drop_habit_group_member(gid, member);
	PERFORM public.new_invite_code(gid);
END;
$$;

CREATE OR REPLACE FUNCTION public.new_invite_code(gid uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE code text;
BEGIN
	UPDATE habit_groups SET invite_code = upper(substr(md5(gen_random_uuid()::text), 1, 8))
	WHERE id = gid AND created_by = auth.uid()
	RETURNING invite_code INTO code;
	IF code IS NULL THEN RAISE EXCEPTION 'not allowed'; END IF;
	RETURN code;
END;
$$;

-- A group holds 10 people.
CREATE OR REPLACE FUNCTION public.join_habit_group(code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE gid uuid;
BEGIN
	IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
	SELECT id INTO gid FROM habit_groups WHERE invite_code = upper(trim(code)) FOR UPDATE;
	IF gid IS NULL THEN RAISE EXCEPTION 'invite code not found'; END IF;
	IF EXISTS (SELECT 1 FROM habit_group_members WHERE group_id = gid AND user_id = auth.uid()) THEN RETURN gid; END IF;
	IF (SELECT count(*) FROM habit_group_members WHERE group_id = gid) >= 10 THEN RAISE EXCEPTION 'group is full'; END IF;
	INSERT INTO habit_group_members (group_id, user_id) VALUES (gid, auth.uid());
	RETURN gid;
END;
$$;

-- A name per group: this only fills the groups that have none yet, such as the one just joined.
CREATE OR REPLACE FUNCTION public.set_habit_member_name(new_name text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
	UPDATE habit_group_members SET name = trim(new_name) WHERE user_id = auth.uid() AND name IS NULL
$$;

-- Leaving goes through leave_habit_group, which looks after the habits.
DROP POLICY IF EXISTS "habit_group_members_delete" ON "habit_group_members";

-- Functions in public can otherwise be called by anyone through the API.
REVOKE EXECUTE ON FUNCTION public.drop_habit_group_member(uuid, uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.leave_habit_group(uuid), public.remove_habit_group_member(uuid, uuid),
	public.new_invite_code(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.leave_habit_group(uuid), public.remove_habit_group_member(uuid, uuid),
	public.new_invite_code(uuid) TO authenticated;

COMMIT;
