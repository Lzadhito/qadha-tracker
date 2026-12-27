-- Shared habits: a group (family, spouse) can share some habits. Anyone in the group can mark a
-- shared habit done for a day (one value per habit per day, shared by the group); only the habit's
-- owner can edit or remove it. Needs 09_habits.sql first.

CREATE TABLE IF NOT EXISTS "habit_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL CHECK (char_length("name") BETWEEN 1 AND 60),
	"invite_code" text NOT NULL UNIQUE DEFAULT upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
	"created_by" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "habit_group_members" (
	"group_id" uuid NOT NULL REFERENCES "habit_groups"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"joined_at" timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY ("group_id", "user_id")
);

-- Losing the group (deleted, or its creator deleted their account) makes a habit private again; it
-- must not delete another member's habit and history.
ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "group_id" uuid REFERENCES "habit_groups"("id") ON DELETE SET NULL;

-- Security-definer helpers, so policies on the membership table do not refer to themselves.
CREATE OR REPLACE FUNCTION public.is_habit_group_member(gid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (SELECT 1 FROM habit_group_members WHERE group_id = gid AND user_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.is_habit_visible(hid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (
		SELECT 1 FROM habits h
		WHERE h.id = hid
		AND (h.user_id = auth.uid() OR (h.group_id IS NOT NULL AND public.is_habit_group_member(h.group_id)))
	)
$$;

-- Joining takes the invite code, so nobody can list groups to join.
CREATE OR REPLACE FUNCTION public.join_habit_group(code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE gid uuid;
BEGIN
	IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
	SELECT id INTO gid FROM habit_groups WHERE invite_code = upper(trim(code));
	IF gid IS NULL THEN RAISE EXCEPTION 'invite code not found'; END IF;
	INSERT INTO habit_group_members (group_id, user_id) VALUES (gid, auth.uid()) ON CONFLICT DO NOTHING;
	RETURN gid;
END;
$$;

ALTER TABLE "habit_groups" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_groups_select" ON "habit_groups";
CREATE POLICY "habit_groups_select" ON "habit_groups" FOR SELECT USING (created_by = auth.uid() OR public.is_habit_group_member(id));
DROP POLICY IF EXISTS "habit_groups_insert" ON "habit_groups";
CREATE POLICY "habit_groups_insert" ON "habit_groups" FOR INSERT WITH CHECK (created_by = auth.uid());
DROP POLICY IF EXISTS "habit_groups_update" ON "habit_groups";
CREATE POLICY "habit_groups_update" ON "habit_groups" FOR UPDATE USING (created_by = auth.uid());
DROP POLICY IF EXISTS "habit_groups_delete" ON "habit_groups";
CREATE POLICY "habit_groups_delete" ON "habit_groups" FOR DELETE USING (created_by = auth.uid());

ALTER TABLE "habit_group_members" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_group_members_select" ON "habit_group_members";
CREATE POLICY "habit_group_members_select" ON "habit_group_members" FOR SELECT USING (user_id = auth.uid() OR public.is_habit_group_member(group_id));
DROP POLICY IF EXISTS "habit_group_members_insert" ON "habit_group_members";
CREATE POLICY "habit_group_members_insert" ON "habit_group_members" FOR INSERT WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM habit_groups g WHERE g.id = group_id AND g.created_by = auth.uid()));
DROP POLICY IF EXISTS "habit_group_members_delete" ON "habit_group_members";
CREATE POLICY "habit_group_members_delete" ON "habit_group_members" FOR DELETE USING (user_id = auth.uid());

-- Habits: the owner writes; the group reads. Policies read the habit row itself, not a lookup of
-- the habits table, so an INSERT ... RETURNING can see the row it just wrote.
DROP POLICY IF EXISTS "habits_self_select" ON "habits";
DROP POLICY IF EXISTS "habits_self_update" ON "habits";
DROP POLICY IF EXISTS "habits_self_insert" ON "habits";
DROP POLICY IF EXISTS "habits_select" ON "habits";
CREATE POLICY "habits_select" ON "habits" FOR SELECT USING (
	auth.uid() = "user_id" OR (group_id IS NOT NULL AND public.is_habit_group_member(group_id))
);
DROP POLICY IF EXISTS "habits_insert" ON "habits";
CREATE POLICY "habits_insert" ON "habits" FOR INSERT WITH CHECK (
	auth.uid() = "user_id" AND (group_id IS NULL OR public.is_habit_group_member(group_id))
);
DROP POLICY IF EXISTS "habits_update" ON "habits";
CREATE POLICY "habits_update" ON "habits" FOR UPDATE USING (auth.uid() = "user_id") WITH CHECK (
	auth.uid() = "user_id" AND (group_id IS NULL OR public.is_habit_group_member(group_id))
);

-- Logs: anyone who can see the habit can mark it done that day.
DROP POLICY IF EXISTS "habit_logs_self_select" ON "habit_logs";
DROP POLICY IF EXISTS "habit_logs_self_update" ON "habit_logs";
DROP POLICY IF EXISTS "habit_logs_self_delete" ON "habit_logs";
DROP POLICY IF EXISTS "habit_logs_select" ON "habit_logs";
CREATE POLICY "habit_logs_select" ON "habit_logs" FOR SELECT USING (public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_logs_update" ON "habit_logs";
CREATE POLICY "habit_logs_update" ON "habit_logs" FOR UPDATE USING (public.is_habit_visible(habit_id)) WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_logs_delete" ON "habit_logs";
CREATE POLICY "habit_logs_delete" ON "habit_logs" FOR DELETE USING (public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_logs_self_insert" ON "habit_logs";
DROP POLICY IF EXISTS "habit_logs_insert" ON "habit_logs";
CREATE POLICY "habit_logs_insert" ON "habit_logs" FOR INSERT WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
