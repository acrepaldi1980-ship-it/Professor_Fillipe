-- Rádio do Filipe (Prompt 4.4): what the nightly job may read about a student, in one call protected by the server secret (same pattern as api_notify_candidates).
-- Returns the first name, the active path with its done days, up to 5 due review cards and the notes of the last service (when the table exists).
create or replace function api_radio_context(p_secret text, p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not billing_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'name', coalesce(nullif(p.preferred_name, ''), nullif(p.display_name, '')),
    'paths', (select coalesce(jsonb_agg(jsonb_build_object('path_id', pp.path_id, 'done_days', pp.done_days) order by pp.updated_at desc), '[]'::jsonb) from path_progress pp where pp.user_id = p_user and pp.completed_at is null),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('question', c.question, 'answer', c.answer, 'ref', c.ref)), '[]'::jsonb) from (select * from review_cards where user_id = p_user and due_at <= now() order by due_at limit 5) c)
  ) into out from profiles p where p.user_id = p_user;
  return coalesce(out, '{}'::jsonb);
end $$;
revoke all on function api_radio_context(text, uuid) from public;
grant execute on function api_radio_context(text, uuid) to anon, authenticated;
