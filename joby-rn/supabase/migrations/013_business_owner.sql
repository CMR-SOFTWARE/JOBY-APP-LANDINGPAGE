-- 013: en los locales, `name` es el nombre del local (lo ven los clientes) y `owner_name` la persona que se registró.
-- Ejecutar en trabajadores ANTES de publicar `register-worker`. Idempotente.
-- `anon` lee por columnas (010) y esta no está en la lista: los clientes no pueden verla.
alter table public.workers add column if not exists owner_name text;
