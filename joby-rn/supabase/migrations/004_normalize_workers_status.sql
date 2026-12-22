-- Estados legacy (Approved, Pending, etc.) → minúsculas para coincidir con la app y con RLS (anon solo lee 'approved').
update public.workers
set status = lower(trim(status))
where status is not null;
