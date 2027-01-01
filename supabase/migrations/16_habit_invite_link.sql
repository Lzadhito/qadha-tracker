-- Invite links: what someone holding a group's code may see before joining, and changing the name
-- you show in one group. Needs 15_habit_group_safety.sql first. Safe to run again.

BEGIN;

-- The group's name, who made it, how many are in it and what they keep together. Nothing else, and
-- only with the code.
CREATE OR REPLACE FUNCTION public.habit_invite_preview(code text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
	SELECT jsonb_build_object(
		'name', g.name,
		'inviter', (SELECT name FROM habit_group_members WHERE group_id = g.id AND user_id = g.created_by),
		'count', (SELECT count(*) FROM habit_group_members WHERE group_id = g.id),
		'habits', coalesce((
			SELECT jsonb_agg(jsonb_build_object('name', h.name, 'kind', h.kind, 'target', h.target, 'unit', h.details->>'unit') ORDER BY h.created_at, h.id)
			FROM habits h WHERE h.group_id = g.id
		), '[]')
	)
	FROM habit_groups g WHERE g.invite_code = upper(trim(code))
$$;

CREATE OR REPLACE FUNCTION public.set_habit_group_name(gid uuid, new_name text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
	UPDATE habit_group_members SET name = trim(new_name) WHERE group_id = gid AND user_id = auth.uid()
$$;

REVOKE EXECUTE ON FUNCTION public.set_habit_group_name(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_habit_group_name(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.habit_invite_preview(text) TO anon, authenticated;

COMMIT;
