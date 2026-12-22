-- Joby Premium: columnas en workers + pagos y reseñas
-- Ejecutar en Supabase SQL Editor o supabase db push

alter table public.workers
  add column if not exists es_pro boolean default false,
  add column if not exists pro_plan text,
  add column if not exists pro_vence_el timestamptz,
  add column if not exists visitas_mes integer default 0,
  add column if not exists contactos_mes integer default 0,
  add column if not exists identidad_verificada boolean default false,
  add column if not exists matricula_verificada boolean default false,
  add column if not exists tiempo_respuesta_hrs numeric default 24,
  add column if not exists ranking_rubro integer;

create table if not exists public.worker_pro_payments (
  id uuid primary key default gen_random_uuid (),
  worker_id uuid not null references public.workers (id) on delete cascade,
  plan text,
  amount_cents integer,
  stripe_id text,
  created_at timestamptz default now()
);

alter table public.worker_pro_payments enable row level security;

drop policy if exists "worker_pro_payments_own_select" on public.worker_pro_payments;

create policy "worker_pro_payments_own_select" on public.worker_pro_payments for
select
  to authenticated using (worker_id = auth.uid ());

-- Inserciones solo desde Edge Function (service role), no desde el cliente

create table if not exists public.worker_reviews (
  id uuid primary key default gen_random_uuid (),
  worker_id uuid not null references public.workers (id) on delete cascade,
  client_name text,
  body text,
  rating integer check (
    rating between 1
    and 5
  ),
  created_at timestamptz default now ()
);

alter table public.worker_reviews enable row level security;

drop policy if exists "worker_reviews_public_read" on public.worker_reviews;

create policy "worker_reviews_public_read" on public.worker_reviews for
select
  using (true);
