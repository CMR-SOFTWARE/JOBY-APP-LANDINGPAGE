-- PROYECTO DE TRABAJADORES. Antes, cualquier trabajador podía borrar o cambiar las fotos de otros.
-- Ahora solo las propias (la app las guarda como profile_images/<su id>_<fecha>).
-- El registro sube la foto desde el servidor, así que no cambia. Se puede correr más de una vez.
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
      and coalesce(qual, '') || coalesce(with_check, '') like '%joby%'
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy "joby_own_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'joby' and starts_with(name, 'profile_images/' || (select auth.uid())::text || '_'));
create policy "joby_own_update" on storage.objects for update to authenticated
  using (bucket_id = 'joby' and starts_with(name, 'profile_images/' || (select auth.uid())::text || '_'))
  with check (bucket_id = 'joby' and starts_with(name, 'profile_images/' || (select auth.uid())::text || '_'));
create policy "joby_own_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'joby' and starts_with(name, 'profile_images/' || (select auth.uid())::text || '_'));

-- Debe dar 3.
select count(*) as permisos_de_fotos from pg_policies
where schemaname = 'storage' and tablename = 'objects' and policyname like 'joby_own_%';
