-- CONVAINCRE LA MAJORITÉ — mode automatique + classement par points. À exécuter APRÈS 0015. Rejouable sans risque.
-- Mode auto : la partie avance seule. Aucune tâche planifiée : les téléphones appellent cm_tick() ; la fonction n'agit que si l'échéance est passée.
-- Points (par partie, calculés à partir des votes) : défenseur qui fait inverser = 3 ; converti vers la minorité qui l'emporte = 1 ; résistant dans une majorité qui tient = 1.

alter table public.cm_settings add column if not exists auto_mode boolean not null default false;
alter table public.cm_settings add column if not exists auto_vote_seconds int not null default 30 check (auto_vote_seconds between 10 and 300);
alter table public.cm_settings add column if not exists auto_reveal_seconds int not null default 15 check (auto_reveal_seconds between 5 and 120);
alter table public.cm_settings add column if not exists auto_verdict_seconds int not null default 15 check (auto_verdict_seconds between 5 and 120);
alter table public.cm_sessions add column if not exists auto_step text;
alter table public.cm_sessions add column if not exists auto_next_at timestamptz;

-- Choix de la question suivante, sans contrôle de droits (appelée par l'admin ET par le mode auto). L'appelant verrouille cm_live.
create or replace function public.cm__next_question(p_question_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions; st public.cm_settings; q public.cm_questions; v_round uuid; v_no int;
begin
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found then raise exception 'Aucune partie en cours : démarre une partie.'; end if;
  if s.step not in ('attente', 'verdict', 'fin') then raise exception 'Termine d''abord la question en cours.'; end if;
  select * into st from public.cm_settings where id = 1;

  if p_question_id is not null then
    select * into q from public.cm_questions where id = p_question_id;
    if not found then raise exception 'Question introuvable.'; end if;
    if q.tag = '18plus' and not st.adult_enabled then raise exception 'Les questions 18+ sont désactivées.'; end if;
    if exists (select 1 from public.cm_rounds where session_id = s.id and question_id = q.id) then
      raise exception 'Cette question a déjà été jouée dans cette partie.';
    end if;
  else
    select * into q from public.cm_questions x
     where (x.tag <> '18plus' or st.adult_enabled)
       and not (x.id = any (s.excluded_ids))
       and not exists (select 1 from public.cm_rounds r where r.session_id = s.id and r.question_id = x.id)
     order by array_position(s.order_ids, x.id) nulls last, x.sort_order, x.created_at limit 1;
    if not found then
      update public.cm_sessions set step = 'fin', current_round_id = null, debate_ends_at = null where id = s.id;
      perform public.cm__sync_live();
      return jsonb_build_object('step', 'fin');
    end if;
  end if;

  select coalesce(max(round_no), 0) + 1 into v_no from public.cm_rounds where session_id = s.id;
  insert into public.cm_rounds (session_id, question_id, round_no, title, option_a, option_b, tag, image_url, image_a_url, image_b_url)
  values (s.id, q.id, v_no, q.title, q.option_a, q.option_b, q.tag, q.image_url, q.image_a_url, q.image_b_url) returning id into v_round;
  update public.cm_sessions set step = 'vote1', current_round_id = v_round, debate_ends_at = null where id = s.id;
  perform public.cm__sync_live();
  return jsonb_build_object('step', 'vote1', 'round_id', v_round, 'round_no', v_no);
end $$;
revoke all on function public.cm__next_question(uuid) from public, anon, authenticated;

create or replace function public.cm_next_question(p_question_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  return public.cm__next_question(p_question_id);
end $$;

-- Réglage du mode automatique (admin).
create or replace function public.cm_set_auto(p_on boolean, p_vote int, p_reveal int, p_verdict int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  if p_vote not between 10 and 300 then raise exception 'Durée d''un vote : entre 10 et 300 secondes.'; end if;
  if p_reveal not between 5 and 120 then raise exception 'Durée d''affichage des résultats : entre 5 et 120 secondes.'; end if;
  if p_verdict not between 5 and 120 then raise exception 'Durée du verdict : entre 5 et 120 secondes.'; end if;
  update public.cm_settings set auto_mode = coalesce(p_on, false), auto_vote_seconds = p_vote, auto_reveal_seconds = p_reveal, auto_verdict_seconds = p_verdict where id = 1;
  update public.cm_sessions set auto_step = null, auto_next_at = null where status = 'active';   -- repart sur de nouvelles échéances
end $$;

-- Horloge du mode auto : appelée régulièrement par les téléphones. N'agit que si l'échéance est passée ; sans effet si le mode est coupé.
create or replace function public.cm_tick() returns jsonb language plpgsql security definer set search_path = public as $$
declare st public.cm_settings; s public.cm_sessions; v_secs int; v_next timestamptz; a int; b int;
begin
  select * into st from public.cm_settings where id = 1;
  if not st.auto_mode then return jsonb_build_object('auto', false, 'next_at', null, 'now', now()); end if;
  select * into s from public.cm_sessions where status = 'active';
  if not found or s.step = 'fin' then return jsonb_build_object('auto', true, 'next_at', null, 'now', now()); end if;
  if s.auto_step is not distinct from s.step and s.auto_next_at is not null and now() < s.auto_next_at then
    return jsonb_build_object('auto', true, 'next_at', s.auto_next_at, 'now', now());       -- chemin rapide, sans verrou
  end if;

  perform 1 from public.cm_live where id = 1 for update;
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found or s.step = 'fin' then return jsonb_build_object('auto', true, 'next_at', null, 'now', now()); end if;

  if s.auto_step is distinct from s.step or s.auto_next_at is null then                    -- nouvelle étape : on arme l'échéance
    v_secs := case s.step when 'attente' then 5 when 'vote1' then st.auto_vote_seconds when 'vote2' then st.auto_vote_seconds
                          when 'revele1' then st.auto_reveal_seconds when 'verdict' then st.auto_verdict_seconds else st.auto_reveal_seconds end;
    v_next := case when s.step = 'defense' and s.debate_ends_at is not null then s.debate_ends_at else now() + make_interval(secs => v_secs) end;
    update public.cm_sessions set auto_step = s.step, auto_next_at = v_next where id = s.id;
    return jsonb_build_object('auto', true, 'next_at', v_next, 'now', now());
  end if;
  if now() < s.auto_next_at then return jsonb_build_object('auto', true, 'next_at', s.auto_next_at, 'now', now()); end if;

  if s.step in ('attente', 'verdict') then
    perform public.cm__next_question(null);
  elsif s.step in ('vote1', 'vote2') then
    select count(*) filter (where choice = 'a'), count(*) filter (where choice = 'b') into a, b
      from public.cm_votes where round_id = s.current_round_id and phase = case s.step when 'vote1' then 1 else 2 end;
    if a + b = 0 then                                                                      -- personne n'a voté : on prolonge
      update public.cm_sessions set auto_next_at = now() + make_interval(secs => st.auto_vote_seconds) where id = s.id;
    else
      perform public.cm__close_vote();
    end if;
  elsif s.step = 'revele1' then
    if st.debate_seconds > 0 then
      update public.cm_sessions set step = 'defense', debate_ends_at = now() + make_interval(secs => st.debate_seconds) where id = s.id;
    else
      update public.cm_sessions set step = 'vote2', debate_ends_at = null where id = s.id;
    end if;
    perform public.cm__sync_live();
  elsif s.step = 'defense' then
    update public.cm_sessions set step = 'vote2', debate_ends_at = null where id = s.id;
    perform public.cm__sync_live();
  end if;
  select auto_next_at into v_next from public.cm_sessions where id = s.id and auto_step is not distinct from step;
  return jsonb_build_object('auto', true, 'next_at', v_next, 'now', now());
end $$;

-- Classement de la partie en cours. Joueur : son jeton ; admin : sans jeton. Seules les questions terminées comptent (rien ne fuit pendant un vote).
create or replace function public.cm_scores(p_token text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_sid uuid;
begin
  if p_token is not null then perform public.cm__player_from_token(p_token); else perform public.cm__require_admin(); end if;
  select id into v_sid from public.cm_sessions where status = 'active';
  if v_sid is null then return '[]'::jsonb; end if;
  return coalesce((
    with played as (select id, majority1, outcome from public.cm_rounds where session_id = v_sid),
    pts as (
      select v1.player_id,
        case when pl.outcome = 'inverse' and v2.choice is not null and v2.choice <> pl.majority1 then (case when v1.choice <> pl.majority1 then 3 else 1 end)
             when pl.outcome = 'tient' and v1.choice = pl.majority1 and v2.choice = pl.majority1 then 1
             else 0 end as p,
        (pl.outcome = 'inverse' and v2.choice is not null and v2.choice <> pl.majority1 and v1.choice <> pl.majority1) as defended,
        (pl.outcome = 'inverse' and v2.choice is not null and v2.choice <> pl.majority1 and v1.choice = pl.majority1) as converted
      from played pl
      join public.cm_votes v1 on v1.round_id = pl.id and v1.phase = 1
      left join public.cm_votes v2 on v2.round_id = pl.id and v2.phase = 2 and v2.player_id = v1.player_id
      where pl.outcome is not null
    ),
    tot as (select player_id, sum(p)::int as points, count(*) filter (where defended)::int as defenses, count(*) filter (where converted)::int as conversions from pts group by player_id)
    select jsonb_agg(jsonb_build_object('pseudo', pp.pseudo, 'points', coalesce(t.points, 0), 'defenses', coalesce(t.defenses, 0), 'conversions', coalesce(t.conversions, 0))
                     order by coalesce(t.points, 0) desc, pp.pseudo)
      from public.cm_players pp
      left join tot t on t.player_id = pp.id
      where exists (select 1 from public.cm_votes v join public.cm_rounds r on r.id = v.round_id where r.session_id = v_sid and v.player_id = pp.id)
  ), '[]'::jsonb);
end $$;

revoke all on function public.cm_set_auto(boolean, int, int, int) from public, anon;
revoke all on function public.cm_tick() from public;
revoke all on function public.cm_scores(text) from public;
revoke all on function public.cm_next_question(uuid) from public, anon;
grant execute on function public.cm_set_auto(boolean, int, int, int) to authenticated;
grant execute on function public.cm_tick() to anon, authenticated;
grant execute on function public.cm_scores(text) to anon, authenticated;
grant execute on function public.cm_next_question(uuid) to authenticated;
