CREATE TABLE public.admin_permissions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  can_grant_admin boolean NOT NULL DEFAULT false,
  can_manage_events boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_permissions TO authenticated;
GRANT ALL ON public.admin_permissions TO service_role;
ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_admin_permission(_user_id uuid, _perm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select _user_id = auth.uid() and (
    public.has_role(_user_id, 'super_admin')
    or (public.has_role(_user_id, 'admin') and exists (
      select 1 from public.admin_permissions p where p.user_id = _user_id
        and case _perm when 'grant_admin' then p.can_grant_admin when 'manage_events' then p.can_manage_events else false end))
  )
$$;
REVOKE EXECUTE ON FUNCTION public.has_admin_permission(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(uuid, text) TO authenticated, service_role;

CREATE POLICY "permissions read" ON public.admin_permissions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "permissions super insert" ON public.admin_permissions FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'super_admin')));
CREATE POLICY "permissions super update" ON public.admin_permissions FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'super_admin')));
CREATE POLICY "permissions super delete" ON public.admin_permissions FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin')));

DROP POLICY IF EXISTS "grant roles" ON public.user_roles;
CREATE POLICY "grant roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (
  public.has_role(auth.uid(), 'super_admin')
  OR (public.has_role(auth.uid(), 'admin') AND role = 'marqueur')
  OR (role = 'admin' AND public.has_admin_permission(auth.uid(), 'grant_admin'))
);

DROP POLICY IF EXISTS "events admin all" ON public.events;
CREATE POLICY "events admin read" ON public.events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "events managers insert" ON public.events FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission(auth.uid(), 'manage_events'));
CREATE POLICY "events managers update" ON public.events FOR UPDATE TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'manage_events'))
  WITH CHECK (public.has_admin_permission(auth.uid(), 'manage_events'));
CREATE POLICY "events managers delete" ON public.events FOR DELETE TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'manage_events'));

DROP POLICY IF EXISTS "admin manage event logos" ON storage.objects;
CREATE POLICY "event logos read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'event-logos');
CREATE POLICY "event logos managers insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'event-logos' AND public.has_admin_permission(auth.uid(), 'manage_events'));
CREATE POLICY "event logos managers update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'event-logos' AND public.has_admin_permission(auth.uid(), 'manage_events'));
CREATE POLICY "event logos managers delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'event-logos' AND public.has_admin_permission(auth.uid(), 'manage_events'));

CREATE OR REPLACE FUNCTION public.santa_generate_assignments(p_class_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_ids uuid[]; v_n int; v_targets uuid[]; v_round uuid; v_g uuid; v_pick uuid;
  v_assigned uuid[]; v_pg uuid[]; v_pr uuid[]; v_ok boolean; v_attempt int; v_done int := 0; v_worst int;
  c_max int := 2;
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