-- Permite conservar IDs de documentos Firestore (no son UUID) en tablas que usaban uuid con default
-- Ejecutar ANTES del script migrate-firebase-to-supabase si ya aplicaste 001 sobre una BD vacía.

-- job_requests: id documento Firestore
alter table public.job_requests drop constraint if exists job_requests_pkey;
alter table public.job_requests alter column id drop default;
alter table public.job_requests alter column id type text using id::text;
alter table public.job_requests add primary key (id);

-- jobs
alter table public.jobs drop constraint if exists jobs_pkey;
alter table public.jobs alter column id drop default;
alter table public.jobs alter column id type text using id::text;
alter table public.jobs add primary key (id);

-- areas
alter table public.areas drop constraint if exists areas_pkey;
alter table public.areas alter column id drop default;
alter table public.areas alter column id type text using id::text;
alter table public.areas add primary key (id);

-- advertisements
alter table public.advertisements drop constraint if exists advertisements_pkey;
alter table public.advertisements alter column id drop default;
alter table public.advertisements alter column id type text using id::text;
alter table public.advertisements add primary key (id);

-- admin_notifications (ids aleatorios Firestore)
alter table public.admin_notifications drop constraint if exists admin_notifications_pkey;
alter table public.admin_notifications alter column id drop default;
alter table public.admin_notifications alter column id type text using id::text;
alter table public.admin_notifications add primary key (id);
