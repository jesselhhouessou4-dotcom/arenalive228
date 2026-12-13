create or replace function public.santa_random_invite() returns text language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
  from (select extensions.gen_random_bytes(6) b) x, generate_series(0,5) i;
$$;
alter table public.santa_students add column invite_code text default public.santa_random_invite();
update public.santa_students set invite_code = public.santa_random_invite() where invite_code is null;

create or replace function public.santa_new_invite_on_reset() returns trigger language plpgsql set search_path = public as $$
begin
  if new.pin_hash is null and old.pin_hash is not null then new.invite_code := public.santa_random_invite(); end if;
  return new;
end; $$;
create trigger santa_new_invite_on_reset before update on public.santa_students for each row execute function public.santa_new_invite_on_reset();

drop function public.santa_login(uuid, uuid, text, text);
create function public.santa_login(p_class_id uuid, p_student_id uuid, p_pin text, p_class_code text default null, p_invite_code text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s public.santa_students; c public.santa_classes; v_token text; v_left int;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    return jsonb_build_object('ok', false, 'error', 'pin_format');
  end if;
  select * into s from public.santa_students where id = p_student_id and class_id = p_class_id and active for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'introuvable'); end if;
  select * into c from public.santa_classes where id = p_class_id;
  if s.locked_until is not null and s.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'verrouille', 'until', s.locked_until);
  end if;

  if s.pin_hash is null then
    if upper(btrim(coalesce(p_class_code, ''))) <> c.join_code then
      return jsonb_build_object('ok', false, 'error', 'code_classe');
    end if;
    if s.invite_code is null or upper(btrim(coalesce(p_invite_code, ''))) <> s.invite_code then
      v_left := 5 - (s.failed_attempts + 1);
      update public.santa_students set failed_attempts = failed_attempts + 1,
             locked_until = case when failed_attempts + 1 >= 5 then now() + interval '10 minutes' else null end
       where id = s.id;
      return jsonb_build_object('ok', false, 'error', 'code_invitation', 'remaining', greatest(v_left, 0));
    end if;
    update public.santa_students set pin_hash = crypt(p_pin, gen_salt('bf')), claimed_at = now(), failed_attempts = 0, locked_until = null
     where id = s.id;
  elsif crypt(p_pin, s.pin_hash) <> s.pin_hash then
    v_left := 5 - (s.failed_attempts + 1);
    update public.santa_students set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then now() + interval '10 minutes' else null end
     where id = s.id;
    return jsonb_build_object('ok', false, 'error', 'pin', 'remaining', greatest(v_left, 0));
  else
    update public.santa_students set failed_attempts = 0, locked_until = null where id = s.id;
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  update public.santa_students set token_hash = encode(digest(v_token, 'sha256'), 'hex') where id = s.id;
  return jsonb_build_object('ok', true, 'token', v_token, 'student_id', s.id, 'full_name', s.full_name,
                            'class_id', c.id, 'class_name', c.name, 'first_login', s.pin_hash is null);
end; $$;
revoke all on function public.santa_login(uuid, uuid, text, text, text) from public;
grant execute on function public.santa_login(uuid, uuid, text, text, text) to anon, authenticated;