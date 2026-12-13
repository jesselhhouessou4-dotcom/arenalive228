CREATE OR REPLACE FUNCTION public.leave_event(p_event uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if public.is_blocked(auth.uid()) then raise exception 'Compte bloqué.'; end if;
  delete from public.event_registrations where event_id = p_event and user_id = auth.uid();
end; $function$;

CREATE OR REPLACE FUNCTION public.santa_rotate_code_on_deactivate()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
begin
  if old.active and not new.active then
    update public.santa_classes
       set join_code = upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6))
     where id = new.class_id;
    new.token_hash := null;
  end if;
  return new;
end; $function$;
REVOKE ALL ON FUNCTION public.santa_rotate_code_on_deactivate() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS santa_rotate_code_on_deactivate ON public.santa_students;
CREATE TRIGGER santa_rotate_code_on_deactivate BEFORE UPDATE OF active ON public.santa_students
FOR EACH ROW EXECUTE FUNCTION public.santa_rotate_code_on_deactivate();