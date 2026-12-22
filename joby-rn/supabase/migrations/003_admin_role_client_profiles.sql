-- Admin: role en client_profiles (la app lo usa además de EXPO_PUBLIC_ADMIN_USER_IDS).
-- Ejecutá en Supabase → SQL Editor. Cambiá el email si tu admin usa otro.

insert into public.client_profiles (id, email, role)
select u.id, u.email, 'admin'
from auth.users u
where lower(trim(u.email)) = lower(trim('admin@joby.com'))
on conflict (id) do update
set role = 'admin', email = coalesce(excluded.email, public.client_profiles.email);
