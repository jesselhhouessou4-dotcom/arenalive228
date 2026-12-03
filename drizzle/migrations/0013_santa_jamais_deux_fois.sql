-- Retour à la règle d'origine : un élève ne tombe JAMAIS deux fois sur la même personne (et une personne n'est tirée qu'une fois par tour).
-- Reprend la fonction de la 0010 (droits admin inclus) en remettant le maximum à 1, puis remet les garde-fous de la base.
-- Sans danger si relancé. Après l'avoir lancé : dans Admin > You Are Santa, clique « Recalculer les tirages » pour chaque classe
-- (seuls les tours pas encore révélés sont recalculés).

CREATE OR REPLACE FUNCTION public.santa_generate_assignments(p_class_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_ids uuid[]; v_n int; v_targets uuid[]; v_round uuid; v_g uuid; v_pick uuid;
  v_assigned uuid[]; v_pg uuid[]; v_pr uuid[]; v_ok boolean; v_attempt int; v_done int := 0; v_worst int;
  c_max int := 1;  -- JAMAIS deux fois la même personne
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform pg_advisory_xact_lock(hashtext('santa_gen_' || p_class_id::text));

  select array_agg(id) into v_ids from public.santa_students where class_id = p_class_id and active;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then raise exception 'Il faut au moins 3 élèves actifs dans la classe (actuellement %).', v_n; end if;

  select array_agg(rd.id order by rd.opens_at) into v_targets from public.santa_rounds rd
   where not exists (select 1 from public.santa_assignments a join public.santa_students s on s.id = a.giver_id
                      where a.round_id = rd.id and s.class_id = p_class_id and a.drawn_at is not null);
  if v_targets is null then return 0; end if;

  delete from public.santa_assignments a using public.santa_students s
   where a.giver_id = s.id and s.class_id = p_class_id and a.round_id = any(v_targets);

  -- historique : nombre de fois où chaque paire a déjà été tirée (au plus c_max)
  create temp table if not exists _santa_pairs (giver_id uuid, recipient_id uuid, n int not null default 0, primary key (giver_id, recipient_id)) on commit drop;
  truncate _santa_pairs;
  insert into _santa_pairs select a.giver_id, a.recipient_id, count(*) from public.santa_assignments a
    join public.santa_students s on s.id = a.giver_id where s.class_id = p_class_id group by 1, 2;

  select coalesce(max(c), 0) into v_worst from (select sum(f.n) c from _santa_pairs f where f.giver_id = any(v_ids) group by f.giver_id) t;
  if v_worst + array_length(v_targets, 1) > c_max * (v_n - 1) then
    raise exception 'Trop de tours (%) pour une classe de % élèves : chacun peut tomber au plus % fois sur la même personne (maximum % tours).',
      array_length(v_targets, 1) + v_worst, v_n, c_max, c_max * (v_n - 1);
  end if;

  foreach v_round in array v_targets loop
    v_ok := false;
    for v_attempt in 1..600 loop
      v_assigned := '{}'; v_pg := '{}'; v_pr := '{}'; v_ok := true;
      for v_g in select u.x from unnest(v_ids) as u(x) order by random() loop
        v_pick := null;
        select u.x into v_pick from unnest(v_ids) as u(x)
          left join _santa_pairs f on f.giver_id = v_g and f.recipient_id = u.x
         where u.x <> v_g and not (u.x = any(v_assigned)) and coalesce(f.n, 0) < c_max
         order by coalesce(f.n, 0), random() limit 1;
        if v_pick is null then v_ok := false; exit; end if;
        v_assigned := v_assigned || v_pick; v_pg := v_pg || v_g; v_pr := v_pr || v_pick;
      end loop;
      exit when v_ok;
    end loop;
    if not v_ok then
      raise exception 'Impossible de calculer un tirage valide pour ce tour avec % élèves. Réduis le nombre de tours ou ajoute des élèves.', v_n;
    end if;
    insert into public.santa_assignments (round_id, giver_id, recipient_id)
      select v_round, v_pg[k], v_pr[k] from generate_series(1, v_n) k;
    insert into _santa_pairs (giver_id, recipient_id, n) select v_pg[k], v_pr[k], 1 from generate_series(1, v_n) k
      on conflict (giver_id, recipient_id) do update set n = _santa_pairs.n + 1;
    v_done := v_done + 1;
  end loop;
  return v_done;
end; $function$;
REVOKE ALL ON FUNCTION public.santa_generate_assignments(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.santa_generate_assignments(uuid) TO authenticated;

-- Garde-fous (ajoutés seulement s'ils manquent ET si aucune donnée existante ne les viole)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'santa_never_twice') then
    if exists (select 1 from public.santa_assignments group by giver_id, recipient_id having count(*) > 1) then
      raise notice 'santa_never_twice NON ajoutée : des paires déjà tirées existent en double (tirages déjà révélés).';
    else
      alter table public.santa_assignments add constraint santa_never_twice unique (giver_id, recipient_id);
    end if;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'santa_one_per_recipient') then
    if exists (select 1 from public.santa_assignments group by round_id, recipient_id having count(*) > 1) then
      raise notice 'santa_one_per_recipient NON ajoutée : une personne est tirée plusieurs fois dans un même tour.';
    else
      alter table public.santa_assignments add constraint santa_one_per_recipient unique (round_id, recipient_id);
    end if;
  end if;
end $$;
