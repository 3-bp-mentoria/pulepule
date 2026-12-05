-- ============================================================
-- Migration 018 — cadastro só cria 'teen' ou 'parent'; bucket evidence privado
-- Problema: handle_new_user gravava o papel vindo de raw_user_meta_data sem
-- filtro, então qualquer pessoa podia se cadastrar como 'mentor' (lê dados dos
-- adolescentes) ou 'admin' chamando a API de signup direto. O bucket 'evidence'
-- seguia público (ver 013). Aplicada em produção em 04/12/2026.
-- Mentor e admin passam a existir só por promoção manual de um admin.
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_role text := case
    when new.raw_user_meta_data->>'role' in ('teen', 'parent') then new.raw_user_meta_data->>'role'
    else 'teen'
  end;
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    v_role
  );
  if v_role = 'teen' then
    insert into public.teen_xp (teen_id) values (new.id);
  end if;
  return new;
end;
$function$;

update storage.buckets set public = false where id = 'evidence';
