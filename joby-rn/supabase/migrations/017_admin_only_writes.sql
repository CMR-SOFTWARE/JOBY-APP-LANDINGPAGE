-- PROYECTO DE CLIENTES. Antes, cualquier usuario registrado podía borrar o cambiar
-- publicidades, rubros, imágenes, trabajos y puntos. Ahora solo el administrador.
-- Se puede correr más de una vez.

-- Los rubros y publicidades nuevos no se podían crear: faltaba el código.
alter table public.advertisements alter column id set default gen_random_uuid()::text;
alter table public.areas alter column id set default gen_random_uuid()::text;

-- Ya existe en la base (se creó a mano); queda acá para que el repositorio esté completo.
create or replace function public.is_admin_user(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.client_profiles where id = p_uid and role = 'admin');
$$;

do $$
declare
  t text;
  p record;
begin
  foreach t in array array['advertisements', 'areas', 'jobs', 'job_requests', 'admin_notifications', 'user_points'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format(
      'create policy "admin_all" on public.%I for all to authenticated
         using ((select public.is_admin_user((select auth.uid()))))
         with check ((select public.is_admin_user((select auth.uid()))))', t);
  end loop;

  for p in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
      and coalesce(qual, '') || coalesce(with_check, '') like '%joby%'
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy "ads_read_all" on public.advertisements for select to anon, authenticated using (true);
create policy "areas_read_all" on public.areas for select to anon, authenticated using (true);
create policy "points_own_read" on public.user_points for select to authenticated
  using (user_id = (select auth.uid()));

create policy "joby_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'joby' and (select public.is_admin_user((select auth.uid()))));
create policy "joby_admin_update" on storage.objects for update to authenticated
  using (bucket_id = 'joby' and (select public.is_admin_user((select auth.uid()))))
  with check (bucket_id = 'joby' and (select public.is_admin_user((select auth.uid()))));
create policy "joby_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'joby' and (select public.is_admin_user((select auth.uid()))));

-- Debe dar 0.
select count(*) as permisos_abiertos from pg_policies
where 'authenticated' = any (roles) and cmd <> 'SELECT' and (qual = 'true' or with_check = 'true')
  and schemaname = 'public';
