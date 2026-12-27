-- Habit page as designed: checklist items, units, a chore per weekday, and shared habits that each
-- member does for themselves. Needs 09_habits.sql and 10_habit_groups.sql first. Safe to run again,
-- and versions of the app from before it keep working.

BEGIN;

-- What only some kinds of habit need, as the app writes it:
-- {"unit": "menit", "items": ["Pagi", "Petang"], "chores": {"2": "Kamar mandi"},
--  "who": {"2": "<user id>"}, "each": true}. Weekdays are 0 = Sunday .. 6 = Saturday.
-- A checklist's value in habit_logs has one bit per item.
ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "details" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE "habits" DROP CONSTRAINT IF EXISTS "habits_details_check";
ALTER TABLE "habits" ADD CONSTRAINT "habits_details_check"
	CHECK (jsonb_typeof("details") = 'object' AND octet_length("details"::text) <= 4000);

-- The name a member chose to show to their group.
ALTER TABLE "habit_group_members" ADD COLUMN IF NOT EXISTS "name" text;
ALTER TABLE "habit_group_members" DROP CONSTRAINT IF EXISTS "habit_group_members_name_check";
ALTER TABLE "habit_group_members" ADD CONSTRAINT "habit_group_members_name_check"
	CHECK (char_length("name") BETWEEN 1 AND 40);

-- Through a function, because an UPDATE policy would also let a member move their row to a group
-- they were not invited to.
CREATE OR REPLACE FUNCTION public.set_habit_member_name(new_name text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
	UPDATE habit_group_members SET name = trim(new_name) WHERE user_id = auth.uid()
$$;

-- "Each their own": one value per member per day. Habits done once for the whole group stay in
-- habit_logs, which keeps one value per habit per day.
CREATE TABLE IF NOT EXISTS "habit_member_logs" (
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"day" date NOT NULL,
	"value" integer NOT NULL CHECK ("value" >= 0),
	PRIMARY KEY ("habit_id", "user_id", "day")
);

ALTER TABLE "habit_member_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_member_logs_select" ON "habit_member_logs";
CREATE POLICY "habit_member_logs_select" ON "habit_member_logs" FOR SELECT USING (public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_member_logs_insert" ON "habit_member_logs";
CREATE POLICY "habit_member_logs_insert" ON "habit_member_logs" FOR INSERT WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_member_logs_update" ON "habit_member_logs";
CREATE POLICY "habit_member_logs_update" ON "habit_member_logs" FOR UPDATE USING (auth.uid() = "user_id") WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_member_logs_delete" ON "habit_member_logs";
CREATE POLICY "habit_member_logs_delete" ON "habit_member_logs" FOR DELETE USING (auth.uid() = "user_id");

-- Since 30 October 2026 Supabase no longer gives the app access to new tables by itself. The
-- policies above and in 09 and 10 still decide which rows each user can reach.
GRANT SELECT, INSERT, UPDATE, DELETE ON "habits", "habit_logs", "habit_groups", "habit_group_members", "habit_member_logs" TO authenticated, service_role;

COMMIT;
