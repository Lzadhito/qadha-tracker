-- Cheers: one tap to a friend who finished a shared habit. One per habit, day and friend, with no
-- text. Needs 15_habit_group_safety.sql first. Safe to run again.

BEGIN;

CREATE TABLE IF NOT EXISTS "habit_cheers" (
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"day" date NOT NULL,
	"from_user" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"to_user" uuid NOT NULL REFERENCES auth.users("id") ON DELETE CASCADE,
	PRIMARY KEY ("habit_id", "day", "from_user", "to_user"),
	CHECK ("from_user" <> "to_user")
);
CREATE INDEX IF NOT EXISTS "habit_cheers_to_idx" ON "habit_cheers" ("to_user", "day");

-- Whether the signed-in user and `other` are both in the habit's group
CREATE OR REPLACE FUNCTION public.shares_habit_with(hid uuid, other uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (
		SELECT 1 FROM habits h
		JOIN habit_group_members m ON m.group_id = h.group_id AND m.user_id = other
		WHERE h.id = hid AND public.is_habit_group_member(h.group_id)
	)
$$;

ALTER TABLE "habit_cheers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_cheers_select" ON "habit_cheers";
CREATE POLICY "habit_cheers_select" ON "habit_cheers" FOR SELECT USING (auth.uid() IN ("from_user", "to_user"));
DROP POLICY IF EXISTS "habit_cheers_insert" ON "habit_cheers";
CREATE POLICY "habit_cheers_insert" ON "habit_cheers" FOR INSERT WITH CHECK (
	auth.uid() = "from_user"
	-- Today, or yesterday for one sent from a phone that was offline
	AND "day" BETWEEN (now() AT TIME ZONE 'Asia/Jakarta')::date - 1 AND (now() AT TIME ZONE 'Asia/Jakarta')::date
	AND public.shares_habit_with(habit_id, to_user)
);

GRANT SELECT, INSERT ON "habit_cheers" TO authenticated, service_role;

COMMIT;
