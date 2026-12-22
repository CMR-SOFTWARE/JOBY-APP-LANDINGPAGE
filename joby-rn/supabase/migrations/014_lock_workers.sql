-- 014: cada trabajador ve y edita solo su propia fila. Ejecutar en trabajadores y en clientes, después de la 013.
-- Idempotente. No borra datos.

-- Se quitan todas las reglas de estas dos tablas, incluso las creadas a mano: basta una abierta para anular el resto.
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('workers', 'user_passwords') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.workers enable row level security;
alter table public.user_passwords enable row level security;

create policy "workers_anon_read_approved" on public.workers for select to anon
  using (status = 'approved');
create policy "workers_own_read" on public.workers for select to authenticated
  using ((select auth.uid())::text in (id::text, uid::text));
create policy "workers_own_update" on public.workers for update to authenticated
  using ((select auth.uid())::text in (id::text, uid::text))
  with check ((select auth.uid())::text in (id::text, uid::text));

-- Altas y bajas: solo las funciones del servidor (`register-worker`, `delete-account`, `admin-workers`).
revoke insert, update, delete, truncate on public.workers from public, anon;
revoke insert, delete, truncate on public.workers from authenticated;
revoke all on public.user_passwords from public, anon, authenticated;

-- La app guarda la fila entera, así que lo que decide el servidor se conserva en vez de rechazar el cambio:
-- nadie puede aprobarse solo, activarse Premium ni marcarse como verificado.
create or replace function public.protect_worker_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new := jsonb_populate_record(new, (
      select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(old))
      where key in (
        'id', 'uid', 'email', 'status', 'rejection_reason', 'approved_by', 'processed_at', 'created_at',
        'document', 'password', 'owner_name', 'rating', 'ranking_rubro', 'visitas_mes', 'contactos_mes',
        'es_pro', 'pro_plan', 'pro_vence_el', 'identidad_verificada', 'matricula_verificada'
      )
    ));
  end if;
  return new;
end;
$$;

drop trigger if exists yy_protect_worker_fields on public.workers;
create trigger yy_protect_worker_fields before update on public.workers
  for each row execute function public.protect_worker_fields();

-- `client_profiles.role` abre el panel en la app: solo lo cambia el servidor.
create or replace function public.protect_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'UPDATE' then
      new.role := old.role;
    elsif new.role = 'admin' then
      new.role := 'user';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists yy_protect_profile_role on public.client_profiles;
create trigger yy_protect_profile_role before insert or update on public.client_profiles
  for each row execute function public.protect_profile_role();
