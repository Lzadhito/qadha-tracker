-- The clock for habit reminders. Run once in the SQL Editor, after 14_habit_reminders.sql and after
-- the send-reminders function is deployed. Safe to run again. First put your project's reference in
-- the URL below, in place of YOUR-PROJECT-REF.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- A random password only the clock and the sender know. Not the project's secret key, because queued
-- requests can be read inside the database.
SELECT vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'reminder_secret')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'reminder_secret');

-- Every minute, and only calls the sender when something is due.
SELECT cron.schedule('habit-reminders', '* * * * *', $job$
	SELECT net.http_post(
		url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-reminders',
		headers := jsonb_build_object(
			'content-type', 'application/json',
			'x-reminder-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reminder_secret')
		),
		body := '{}'::jsonb,
		timeout_milliseconds := 10000
	)
	WHERE public.reminders_due()
$job$);
