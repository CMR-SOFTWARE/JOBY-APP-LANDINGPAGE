-- Joby: esquema inicial para migración desde Firebase
-- Ejecutar en Supabase → SQL Editor (o supabase db push)

create extension if not exists "pgcrypto";

-- Perfiles de clientes (auth.users.id = id)
create table if not exists public.client_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  photo_url text,
  role text not null default 'user',
  created_at timestamptz default now(),
  last_login_at timestamptz
);

-- Trabajadores
create table if not exists public.workers (
  id uuid primary key references auth.users (id) on delete cascade,
  uid uuid,
  name text not null default '',
  image_url text default '',
  rating double precision default 0,
  description text default '',
  phone text default '',
  email text default '',
  category text default 'Particular',
  is_available boolean default true,
  area_ids text[] default '{}',
  location_lat double precision default 0,
  location_lng double precision default 0,
  status text not null default 'pending',
  rejection_reason text,
  approved_by text,
  processed_at timestamptz,
  created_at timestamptz,
  document text,
  password text,
  city text,
  province text,
  country text,
  geohash text,
  last_location_update timestamptz,
  profession text,
  availability_status text default 'offline',
  last_seen timestamptz,
  max_job_distance double precision default 20,
  work_session_start timestamptz,
  work_session_end timestamptz
);

create index if not exists idx_workers_status on public.workers (status);
create index if not exists idx_workers_email on public.workers (email);
create index if not exists idx_workers_area_ids on public.workers using gin (area_ids);

-- Notificaciones admin
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid (),
  type text,
  worker_id text,
  worker_name text,
  status text default 'unread',
  created_at timestamptz default now()
);

-- Contraseñas almacenadas (misma semántica que Firebase; idealmente eliminar a futuro)
create table if not exists public.user_passwords (
  email text primary key,
  password text,
  updated_at timestamptz default now()
);

-- Ubicación clientes
create table if not exists public.client_locations (
  uid uuid primary key references auth.users (id) on delete cascade,
  email text,
  latitude double precision,
  longitude double precision,
  city text,
  province text,
  country text,
  address text,
  geohash text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Solicitudes de trabajo
create table if not exists public.job_requests (
  id uuid primary key default gen_random_uuid (),
  client_id text not null,
  client_name text,
  client_phone text,
  client_email text,
  description text,
  category text,
  urgency text default 'low',
  client_lat double precision,
  client_lon double precision,
  client_address text,
  created_at timestamptz default now(),
  expires_at timestamptz,
  status text default 'pending',
  accepted_by_worker_id text,
  accepted_at timestamptz,
  offered_price double precision,
  notified_workers text[] default '{}',
  max_distance double precision default 20
);

create index if not exists idx_job_requests_client on public.job_requests (client_id);
create index if not exists idx_job_requests_created on public.job_requests (created_at desc);

-- Jobs genéricos
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid (),
  user_id text not null,
  worker_id text not null,
  done boolean default false,
  description text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Áreas / rubros
create table if not exists public.areas (
  id uuid primary key default gen_random_uuid (),
  name text not null,
  icon text default '',
  description text default '',
  image_url text
);

-- Publicidades
create table if not exists public.advertisements (
  id uuid primary key default gen_random_uuid (),
  name text not null,
  image_url text default '',
  is_available boolean default true,
  is_external_url boolean default false,
  link text,
  phone_number text
);

-- Puntos de usuario (badges + historial en JSONB)
create table if not exists public.user_points (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  name text,
  email text,
  total_points int default 0,
  current_streak int default 0,
  longest_streak int default 0,
  last_login_date timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  badges jsonb default '[]'::jsonb,
  points_history jsonb default '[]'::jsonb
);

-- RLS
alter table public.client_profiles enable row level security;
alter table public.workers enable row level security;
alter table public.admin_notifications enable row level security;
alter table public.user_passwords enable row level security;
alter table public.client_locations enable row level security;
alter table public.job_requests enable row level security;
alter table public.jobs enable row level security;
alter table public.areas enable row level security;
alter table public.advertisements enable row level security;
alter table public.user_points enable row level security;

-- Políticas MVP: usuarios autenticados con acceso amplio; anon lectura pública donde aplica
drop policy if exists "client_profiles_own" on public.client_profiles;
create policy "client_profiles_own" on public.client_profiles for all to authenticated using (id = auth.uid ())
with
  check (id = auth.uid ());

drop policy if exists "workers_auth_all" on public.workers;
create policy "workers_auth_all" on public.workers for all to authenticated using (true)
with
  check (true);

drop policy if exists "workers_anon_read_approved" on public.workers;
create policy "workers_anon_read_approved" on public.workers for
select
  to anon using (status = 'approved');

drop policy if exists "admin_notif_auth" on public.admin_notifications;
create policy "admin_notif_auth" on public.admin_notifications for all to authenticated using (true)
with
  check (true);

drop policy if exists "user_passwords_auth" on public.user_passwords;
create policy "user_passwords_auth" on public.user_passwords for all to authenticated using (true)
with
  check (true);

drop policy if exists "client_loc_own" on public.client_locations;
create policy "client_loc_own" on public.client_locations for all to authenticated using (uid = auth.uid ())
with
  check (uid = auth.uid ());

drop policy if exists "job_requests_auth" on public.job_requests;
create policy "job_requests_auth" on public.job_requests for all to authenticated using (true)
with
  check (true);

drop policy if exists "jobs_auth" on public.jobs;
create policy "jobs_auth" on public.jobs for all to authenticated using (true)
with
  check (true);

drop policy if exists "areas_read_all" on public.areas;
create policy "areas_read_all" on public.areas for
select
  using (true);

drop policy if exists "areas_write_auth" on public.areas;
create policy "areas_write_auth" on public.areas for all to authenticated using (true)
with
  check (true);

drop policy if exists "ads_read_all" on public.advertisements;
create policy "ads_read_all" on public.advertisements for
select
  using (true);

drop policy if exists "ads_write_auth" on public.advertisements;
create policy "ads_write_auth" on public.advertisements for all to authenticated using (true)
with
  check (true);

drop policy if exists "user_points_own" on public.user_points;
create policy "user_points_own" on public.user_points for all to authenticated using (true)
with
  check (true);

-- Realtime (idempotente: si ya está en la publicación, no fallar)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workers') then
    alter publication supabase_realtime add table public.workers;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'areas') then
    alter publication supabase_realtime add table public.areas;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'advertisements') then
    alter publication supabase_realtime add table public.advertisements;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jobs') then
    alter publication supabase_realtime add table public.jobs;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_requests') then
    alter publication supabase_realtime add table public.job_requests;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_points') then
    alter publication supabase_realtime add table public.user_points;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'admin_notifications') then
    alter publication supabase_realtime add table public.admin_notifications;
  end if;
end $$;

-- Storage bucket público para imágenes
insert into
  storage.buckets (id, name, public)
values
  ('joby', 'joby', true)
on conflict (id) do nothing;

drop policy if exists "joby_select" on storage.objects;
create policy "joby_select" on storage.objects for
select
  using (bucket_id = 'joby');

drop policy if exists "joby_insert" on storage.objects;
create policy "joby_insert" on storage.objects for insert to authenticated
with
  check (bucket_id = 'joby');

drop policy if exists "joby_update" on storage.objects;
create policy "joby_update" on storage.objects for
update to authenticated using (bucket_id = 'joby')
with
  check (bucket_id = 'joby');

drop policy if exists "joby_delete" on storage.objects;
create policy "joby_delete" on storage.objects for delete to authenticated using (bucket_id = 'joby');
