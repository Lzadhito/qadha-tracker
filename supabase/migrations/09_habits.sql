-- Habit tracker: free-text habits and their daily values, synced per user.
-- Each day's value is one row per habit: 1 for a done check or chore, the amount for a count.

CREATE TABLE IF NOT EXISTS "habits" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"name" text NOT NULL CHECK (char_length("name") BETWEEN 1 AND 100),
	"kind" text NOT NULL CHECK ("kind" IN ('check', 'count', 'quit', 'tasks')),
	"target" integer CHECK ("target" IS NULL OR "target" >= 1),
	"since" date,
	"weekdays" smallint[] NOT NULL DEFAULT '{}' CHECK ("weekdays" <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
	"created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "habit_logs" (
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"day" date NOT NULL,
	"value" integer NOT NULL CHECK ("value" >= 0),
	PRIMARY KEY ("habit_id", "day")
);

ALTER TABLE "habits" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "habits_self_select" ON "habits" FOR SELECT USING (auth.uid() = "user_id");
CREATE POLICY "habits_self_insert" ON "habits" FOR INSERT WITH CHECK (auth.uid() = "user_id");
CREATE POLICY "habits_self_update" ON "habits" FOR UPDATE USING (auth.uid() = "user_id");
CREATE POLICY "habits_self_delete" ON "habits" FOR DELETE USING (auth.uid() = "user_id");

ALTER TABLE "habit_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "habit_logs_self_select" ON "habit_logs" FOR SELECT USING (auth.uid() = "user_id");
CREATE POLICY "habit_logs_self_insert" ON "habit_logs" FOR INSERT WITH CHECK (auth.uid() = "user_id");
CREATE POLICY "habit_logs_self_update" ON "habit_logs" FOR UPDATE USING (auth.uid() = "user_id");
CREATE POLICY "habit_logs_self_delete" ON "habit_logs" FOR DELETE USING (auth.uid() = "user_id");
