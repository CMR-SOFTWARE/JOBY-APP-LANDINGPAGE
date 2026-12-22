-- 016: teléfono y correo de los trabajadores dejan de ser públicos. Ejecutar en trabajadores y en clientes.
-- ANTES hay que publicar la función `worker-contact` y la web nueva: la versión anterior pide esas columnas
-- y dejaría de mostrar los listados. No borra datos. Se puede repetir.
revoke select (phone, email) on public.workers from anon;

-- Resultado: tiene que decir false.
select has_column_privilege('anon', 'public.workers', 'phone', 'select')
    or has_column_privilege('anon', 'public.workers', 'email', 'select') as contacto_publico;
