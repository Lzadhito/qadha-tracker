-- Habits filled in by other apps (app/lib/habit-links.ts): which of them already had their history
-- brought in, and so were added by themselves. A habit removed afterwards is not added again, on any
-- device. Needs 09_habits.sql first. Safe to run again.

BEGIN;

CREATE TABLE IF NOT EXISTS "habit_imports" (
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"link" text NOT NULL CHECK (char_length("link") BETWEEN 1 AND 40),
	"imported_at" timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY ("user_id", "link")
);

ALTER TABLE "habit_imports" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_imports_self_select" ON "habit_imports";
CREATE POLICY "habit_imports_self_select" ON "habit_imports" FOR SELECT USING (auth.uid() = "user_id");
DROP POLICY IF EXISTS "habit_imports_self_insert" ON "habit_imports";
CREATE POLICY "habit_imports_self_insert" ON "habit_imports" FOR INSERT WITH CHECK (auth.uid() = "user_id");

GRANT SELECT, INSERT ON "habit_imports" TO authenticated, service_role;

COMMIT;
