-- What a user wrote after finishing a habit for the day ("What's one thing you learned today?").
-- Only its writer can read it, also when the habit is shared with a group. Needs 09_habits.sql and
-- 10_habit_groups.sql first. Safe to run again; until it has run, the app keeps the notes on the phone.

BEGIN;

CREATE TABLE IF NOT EXISTS "habit_reflections" (
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"day" date NOT NULL,
	-- Empty = cleared by the user
	"body" text NOT NULL CHECK (char_length("body") <= 2000),
	PRIMARY KEY ("habit_id", "user_id", "day")
);

ALTER TABLE "habit_reflections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_reflections_self_select" ON "habit_reflections";
CREATE POLICY "habit_reflections_self_select" ON "habit_reflections" FOR SELECT USING (auth.uid() = "user_id");
DROP POLICY IF EXISTS "habit_reflections_self_insert" ON "habit_reflections";
CREATE POLICY "habit_reflections_self_insert" ON "habit_reflections" FOR INSERT WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_reflections_self_update" ON "habit_reflections";
CREATE POLICY "habit_reflections_self_update" ON "habit_reflections" FOR UPDATE USING (auth.uid() = "user_id") WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));

GRANT SELECT, INSERT, UPDATE ON "habit_reflections" TO authenticated, service_role;

COMMIT;
