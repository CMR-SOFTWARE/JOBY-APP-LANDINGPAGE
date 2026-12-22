-- 010: reportes dentro de la app (Google Play, Child Safety Standards)
--      + cierre de la lectura pública de documento y contraseña de trabajadores.
-- Idempotente. No borra datos.

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  category text not null check (category in ('csae', 'acoso', 'fraude', 'contenido', 'otro')),
  details text not null check (char_length(details) between 10 and 2000),
  contact text check (char_length(contact) <= 200),
  reported_worker_id text check (char_length(reported_worker_id) <= 100),
  reported_name text check (char_length(reported_name) <= 200),
  reporter_id uuid,
  status text not null default 'nuevo' check (status in ('nuevo', 'resuelto')),
  resolved_at timestamptz,
  resolved_by uuid
);

create index if not exists idx_content_reports_created on public.content_reports (created_at desc);

alter table public.content_reports enable row level security;

-- La app no toca esta tabla: los reportes entran y se leen por la función `reports`,
-- que limita los envíos y verifica quién es administrador.
revoke all on public.content_reports from anon, authenticated;
grant select, insert, update, delete on public.content_reports to service_role;

-- El rol anónimo leía TODAS las columnas de los trabajadores aprobados.
-- RLS filtra filas, no columnas: hace falta permiso por columna.
revoke select on public.workers from anon;
grant select (
  id, uid, name, image_url, rating, description, phone, email, category, is_available, area_ids,
  location_lat, location_lng, status, city, province, country, profession, availability_status,
  last_seen, max_job_distance, es_pro, pro_vence_el, identidad_verificada, matricula_verificada,
  tiempo_respuesta_hrs, ranking_rubro
) on public.workers to anon;
