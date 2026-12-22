-- Asegura que usuarios NO autenticados (rol anon) puedan leer trabajadores aprobados.
-- Sin esto, la app en Play Store (cliente sin login) recibe 0 filas sin error explícito (RLS).
-- Idempotente: reemplaza la política del esquema inicial si hace falta.

drop policy if exists "workers_anon_read_approved" on public.workers;

create policy "workers_anon_read_approved" on public.workers
  for select
  to anon
  using (status = 'approved');

-- Los usuarios autenticados ya tienen workers_auth_all (001); no hace falta duplicar SELECT.
