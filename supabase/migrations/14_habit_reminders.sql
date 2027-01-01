-- Habit reminders: each person's times for a habit, the phones to notify, and the check that finds
-- what is due. Needs 01, 09 and 10 first. Safe to run again. The clock that calls the sender is in
-- supabase/setup/reminders_cron.sql.

BEGIN;

-- Apart from the habit, because a group reads a shared habit but only its owner writes it, and each
-- member has their own times.
CREATE TABLE IF NOT EXISTS "habit_reminders" (
	"habit_id" uuid NOT NULL REFERENCES "habits"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	-- Times of day in the person's own timezone
	"times" time[] NOT NULL CHECK (cardinality("times") BETWEEN 1 AND 3 AND array_position("times", NULL) IS NULL),
	-- When the times last changed; earlier slots are not sent
	"updated_at" timestamptz NOT NULL DEFAULT now(),
	-- The last slot taken by the sender
	"sent_at" timestamptz,
	PRIMARY KEY ("habit_id", "user_id")
);

CREATE OR REPLACE FUNCTION public.touch_habit_reminder() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		NEW.updated_at := now();
	ELSIF NEW.times IS DISTINCT FROM OLD.times THEN
		NEW.updated_at := now();
	ELSE
		NEW.updated_at := OLD.updated_at;
	END IF;
	RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS "habit_reminders_touch" ON "habit_reminders";
CREATE TRIGGER "habit_reminders_touch" BEFORE INSERT OR UPDATE ON "habit_reminders"
	FOR EACH ROW EXECUTE FUNCTION public.touch_habit_reminder();

ALTER TABLE "habit_reminders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "habit_reminders_select" ON "habit_reminders";
CREATE POLICY "habit_reminders_select" ON "habit_reminders" FOR SELECT USING (auth.uid() = "user_id");
DROP POLICY IF EXISTS "habit_reminders_insert" ON "habit_reminders";
CREATE POLICY "habit_reminders_insert" ON "habit_reminders" FOR INSERT WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_reminders_update" ON "habit_reminders";
CREATE POLICY "habit_reminders_update" ON "habit_reminders" FOR UPDATE USING (auth.uid() = "user_id") WITH CHECK (auth.uid() = "user_id" AND public.is_habit_visible(habit_id));
DROP POLICY IF EXISTS "habit_reminders_delete" ON "habit_reminders";
CREATE POLICY "habit_reminders_delete" ON "habit_reminders" FOR DELETE USING (auth.uid() = "user_id");

-- One row per phone or browser. Not about habits only, so other notifications can use it too.
CREATE TABLE IF NOT EXISTS "push_subscriptions" (
	-- A name on the internet, never an address or localhost: the sender posts to it
	"endpoint" text PRIMARY KEY CHECK (char_length("endpoint") <= 1000 AND "endpoint" ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:443)?/'),
	"user_id" uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users("id") ON DELETE CASCADE,
	"p256dh" text NOT NULL CHECK (char_length("p256dh") BETWEEN 1 AND 200),
	"auth" text NOT NULL CHECK (char_length("auth") BETWEEN 1 AND 100),
	"locale" text NOT NULL DEFAULT 'id' CHECK ("locale" IN ('id', 'en')),
	"hide_names" boolean NOT NULL DEFAULT false,
	"updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "push_subscriptions_user_idx" ON "push_subscriptions" ("user_id");

ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_subscriptions_select" ON "push_subscriptions";
CREATE POLICY "push_subscriptions_select" ON "push_subscriptions" FOR SELECT USING (auth.uid() = "user_id");
DROP POLICY IF EXISTS "push_subscriptions_delete" ON "push_subscriptions";
CREATE POLICY "push_subscriptions_delete" ON "push_subscriptions" FOR DELETE USING (auth.uid() = "user_id");

-- Writing goes through this, because two people can use one phone: the row moves to whoever is
-- signed in now. Ten phones per person, the oldest go first.
CREATE OR REPLACE FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_locale text, p_hide_names boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
	IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
	INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, locale, hide_names, updated_at)
	VALUES (p_endpoint, auth.uid(), p_p256dh, p_auth, p_locale, p_hide_names, now())
	ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
		locale = excluded.locale, hide_names = excluded.hide_names, updated_at = excluded.updated_at;
	DELETE FROM push_subscriptions WHERE endpoint IN (
		SELECT endpoint FROM push_subscriptions WHERE user_id = auth.uid() ORDER BY updated_at DESC, endpoint OFFSET 10
	);
END;
$$;

-- Since 30 October 2026 Supabase no longer gives access to new tables by itself.
GRANT SELECT, INSERT, UPDATE, DELETE ON "habit_reminders" TO authenticated, service_role;
GRANT SELECT, DELETE ON "push_subscriptions" TO authenticated, service_role;

-- A timezone is free text in profiles; one bad value must not stop everyone's reminders.
CREATE OR REPLACE FUNCTION public.reminder_timezone(tz text) RETURNS text
LANGUAGE plpgsql STABLE AS $$
BEGIN
	IF tz IS NULL THEN RETURN 'Asia/Jakarta'; END IF;
	PERFORM now() AT TIME ZONE tz;
	RETURN tz;
EXCEPTION WHEN invalid_parameter_value THEN
	RETURN 'Asia/Jakarta';
END;
$$;

-- The reminders whose time has come and was not taken yet: the latest such slot of each. A slot up
-- to 15 minutes old still counts, in case a run was missed. Slots are in the person's timezone.
CREATE OR REPLACE FUNCTION public.due_reminder_slots(p_now timestamptz)
RETURNS TABLE (habit_id uuid, user_id uuid, slot timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT r.habit_id, r.user_id, max(s.slot)
	FROM habit_reminders r
	LEFT JOIN profiles p ON p.user_id = r.user_id
	CROSS JOIN LATERAL (SELECT public.reminder_timezone(p.timezone) AS tz) z
	CROSS JOIN LATERAL (
		SELECT (((p_now AT TIME ZONE z.tz)::date - back) + date_trunc('minute', '2000-01-01'::date + t)::time) AT TIME ZONE z.tz AS slot
		FROM unnest(r.times) AS t, generate_series(0, 1) AS back
	) s
	WHERE s.slot <= p_now AND s.slot > p_now - interval '15 minutes'
		AND s.slot > r.updated_at AND (r.sent_at IS NULL OR s.slot > r.sent_at)
	GROUP BY r.habit_id, r.user_id
$$;

-- What the clock asks every minute, so the sender is only called when there is something to do.
CREATE OR REPLACE FUNCTION public.reminders_due(p_now timestamptz DEFAULT now()) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT EXISTS (SELECT 1 FROM public.due_reminder_slots(p_now))
$$;

-- Takes the due slots, so none is sent twice, and returns what to send: per person the habits still
-- open and their phones. A habit is due and done by the WIB day, as in the app (app/lib/habits.ts).
CREATE OR REPLACE FUNCTION public.claim_due_reminders(p_now timestamptz DEFAULT now()) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
	WITH claimed AS (
		UPDATE habit_reminders r SET sent_at = d.slot
		FROM public.due_reminder_slots(p_now) d
		WHERE r.habit_id = d.habit_id AND r.user_id = d.user_id
			-- Checked again on the locked row, so a run at the same moment gets nothing
			AND (r.sent_at IS NULL OR d.slot > r.sent_at)
		RETURNING r.habit_id, r.user_id, d.slot
	),
	open AS (
		SELECT c.user_id, c.habit_id, c.slot, h.created_at, w.chore, h.name,
			coalesce(h.details->>'link', '') IN ('workout', 'nafahat', 'arabic', 'sirah') AS ask,
			CASE WHEN i.total > 0 THEN i.total - i.done END AS items_left
		FROM claimed c
		JOIN habits h ON h.id = c.habit_id
		CROSS JOIN LATERAL (SELECT (c.slot AT TIME ZONE 'Asia/Jakarta')::date AS day) t
		CROSS JOIN LATERAL (SELECT extract(dow FROM t.day)::int AS dow) n
		CROSS JOIN LATERAL (
			SELECT CASE WHEN h.kind = 'tasks' THEN h.details->'chores'->>n.dow::text END AS chore,
				CASE WHEN h.kind = 'tasks' THEN h.details->'who'->>n.dow::text END AS who
		) w
		CROSS JOIN LATERAL (
			SELECT coalesce(CASE WHEN h.details->>'each' = 'true'
				THEN (SELECT value FROM habit_member_logs l WHERE l.habit_id = h.id AND l.user_id = c.user_id AND l.day = t.day)
				ELSE (SELECT value FROM habit_logs l WHERE l.habit_id = h.id AND l.day = t.day)
			END, 0) AS value
		) v
		-- A checklist has one bit per item: its own list of bits, or the item's place
		CROSS JOIN LATERAL (
			SELECT count(*) AS total, count(*) FILTER (WHERE v.value & (1 << b.bit) <> 0) AS done
			FROM (
				SELECT coalesce(CASE WHEN jsonb_typeof(h.details->'bits') = 'array' THEN h.details->'bits'->>(e.place::int - 1) END, (e.place - 1)::text)::int AS bit
				FROM jsonb_array_elements(CASE WHEN h.kind = 'check' AND jsonb_typeof(h.details->'items') = 'array' THEN h.details->'items' ELSE '[]' END)
					WITH ORDINALITY AS e(item, place)
			) b
		) i
		WHERE h.kind <> 'quit'
			-- Still theirs to see: the cron job has no signed-in user, so is_habit_visible() cannot tell
			AND (h.user_id = c.user_id OR EXISTS (SELECT 1 FROM habit_group_members m WHERE m.group_id = h.group_id AND m.user_id = c.user_id))
			-- A day it is due
			AND NOT coalesce(h.details->>'paidOff' <= t.day::text, false)
			AND (n.dow = ANY (h.weekdays) OR (h.kind <> 'tasks' AND cardinality(h.weekdays) = 0))
			-- A chore goes to its person, or to everyone if nobody (still in the group) has it
			AND (w.who IS NULL OR h.group_id IS NULL OR w.who = c.user_id::text
				OR NOT EXISTS (SELECT 1 FROM habit_group_members m WHERE m.group_id = h.group_id AND m.user_id::text = w.who))
			-- Not done yet
			AND CASE
				WHEN h.kind = 'count' THEN v.value < coalesce(h.target, 1)
				WHEN i.total > 0 THEN i.done < i.total
				ELSE v.value < 1
			END
	),
	people AS (
		SELECT o.user_id,
			jsonb_agg(jsonb_build_object('habit_id', o.habit_id, 'name', coalesce(o.chore, o.name), 'ask', o.ask, 'items_left', o.items_left) ORDER BY o.created_at, o.habit_id) AS habits,
			max(o.slot) AS slot
		FROM open o GROUP BY o.user_id
	)
	SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'slot', p.slot, 'habits', p.habits, 'phones', s.phones)), '[]')
	FROM people p
	CROSS JOIN LATERAL (
		SELECT jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth, 'locale', locale, 'hide_names', hide_names)) AS phones
		FROM push_subscriptions WHERE user_id = p.user_id
	) s
	WHERE s.phones IS NOT NULL
$$;

-- The clock's password, made by supabase/setup/reminders_cron.sql and kept in Vault.
CREATE OR REPLACE FUNCTION public.check_reminder_secret(p_secret text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
	RETURN EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'reminder_secret' AND decrypted_secret = p_secret);
END;
$$;

-- Functions in public can otherwise be called by anyone through the API.
REVOKE EXECUTE ON FUNCTION public.due_reminder_slots(timestamptz), public.reminders_due(timestamptz),
	public.claim_due_reminders(timestamptz), public.check_reminder_secret(text),
	public.save_push_subscription(text, text, text, text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reminders_due(timestamptz), public.claim_due_reminders(timestamptz),
	public.check_reminder_secret(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text, boolean) TO authenticated;

COMMIT;
