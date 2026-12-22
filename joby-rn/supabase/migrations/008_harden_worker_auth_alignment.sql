-- Endurece la consistencia entre auth.users y public.workers para evitar
-- nuevos trabajadores "rotos" (email/uid/id desalineados).

-- 1) Normalización base de emails
update public.workers
set email = lower(trim(email))
where email is not null
  and email <> lower(trim(email));

update public.user_passwords
set email = lower(trim(email))
where email is not null
  and email <> lower(trim(email));

-- 2) Auto-reparación de referencias de tablas legacy por worker_id textual.
with worker_map as (
  select
    w.id as old_worker_id,
    u.id as new_worker_id
  from public.workers w
  join auth.users u
    on lower(trim(w.email)) = lower(u.email)
)
update public.jobs j
set worker_id = wm.new_worker_id::text
from worker_map wm
where j.worker_id = wm.old_worker_id::text
  and wm.old_worker_id <> wm.new_worker_id;

with worker_map as (
  select
    w.id as old_worker_id,
    u.id as new_worker_id
  from public.workers w
  join auth.users u
    on lower(trim(w.email)) = lower(u.email)
)
update public.job_requests jr
set accepted_by_worker_id = wm.new_worker_id::text
from worker_map wm
where jr.accepted_by_worker_id = wm.old_worker_id::text
  and wm.old_worker_id <> wm.new_worker_id;

with worker_map as (
  select
    w.id as old_worker_id,
    u.id as new_worker_id
  from public.workers w
  join auth.users u
    on lower(trim(w.email)) = lower(u.email)
)
update public.admin_notifications an
set worker_id = wm.new_worker_id::text
from worker_map wm
where an.worker_id = wm.old_worker_id::text
  and wm.old_worker_id <> wm.new_worker_id;

-- 3) Alinear workers.id/uid al usuario auth con el mismo email cuando no colisiona.
update public.workers w
set
  id = u.id,
  uid = u.id
from auth.users u
where lower(trim(w.email)) = lower(u.email)
  and (w.id <> u.id or w.uid is distinct from u.id)
  and not exists (
    select 1
    from public.workers wx
    where wx.id = u.id
      and wx.id <> w.id
  );

-- 4) Índice único de email normalizado para evitar duplicados por mayúsculas/espacios.
create unique index if not exists workers_email_lower_unique_idx
on public.workers (lower(trim(email)));

-- 5) Trigger de consistencia fuerte al insertar/editar workers.
create or replace function public.enforce_worker_auth_alignment()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
  v_auth_id uuid;
begin
  v_email := lower(trim(coalesce(new.email, '')));
  if v_email = '' then
    raise exception 'workers.email no puede estar vacío';
  end if;
  new.email := v_email;

  select u.id
    into v_auth_id
  from auth.users u
  where lower(u.email) = v_email
  limit 1;

  if v_auth_id is null then
    raise exception 'No existe auth.users para email %', v_email;
  end if;

  -- Regla de oro: id/uid del worker deben ser el mismo id de auth.users.
  new.id := v_auth_id;
  new.uid := v_auth_id;

  return new;
end;
$$;

drop trigger if exists trg_workers_enforce_auth_alignment on public.workers;

create trigger trg_workers_enforce_auth_alignment
before insert or update of id, uid, email
on public.workers
for each row
execute function public.enforce_worker_auth_alignment();
