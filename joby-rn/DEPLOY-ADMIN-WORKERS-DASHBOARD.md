# Deploy urgente: admin-workers (desde Dashboard)

La función en producción está **desactualizada** (8 days ago). Por eso la app sigue con error aunque los secrets estén bien.

## Paso 1 — Revisar nombre del secret (muy importante)

En **Edge Functions → Secrets**, el nombre debe ser **exactamente**:

- `CLIENT_SUPABASE_URL` (con **URL** al final, no `CLIENT_SUPABASE_UR`)

Si existe uno mal escrito, borralo y creá el correcto.

## Paso 2 — Deploy del código nuevo

1. Abrí: https://supabase.com/dashboard/project/fobxxvncxovhwxlnzgzh/functions/admin-workers
2. Pestaña **Code**
3. Borrá todo el código del editor
4. Copiá **todo** el archivo local: `joby-rn/supabase/functions/admin-workers/index.ts`
5. Pegalo en el editor
6. Clic **Deploy** (botón verde)
7. Esperá “Deployed successfully”

## Paso 3 — Probar

1. En la app: cerrar sesión → login de **clientes** con email admin
2. Abrí Panel de Administración
3. En Supabase → **Invocations**: debe aparecer POST **200**

## Paso 4 — Si sigue 401

En secret `ADMIN_EMAILS` poné el email **exacto** con el que entrás (ej. `admin@joby.com`).

Opcional en PC:

```powershell
cd joby-rn
node scripts/diagnose-admin-workers.mjs TU_EMAIL "tu_contraseña"
```
