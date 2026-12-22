# Configura secrets de admin-workers en el proyecto TRABAJADORES (fobxxvncxovhwxlnzgzh).
# Requiere: npx supabase login  (cuenta con acceso al proyecto)
#
# Uso: .\scripts\set-admin-workers-secrets.ps1
#      .\scripts\set-admin-workers-secrets.ps1 -AdminEmails "admin@joby.com,otro@mail.com"

param(
  [string]$AdminEmails = "admin@joby.com"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$projectRef = "fobxxvncxovhwxlnzgzh"

Write-Host "→ Secrets admin-workers (proyecto $projectRef)..."
npx supabase secrets set --project-ref $projectRef `
  "ADMIN_EMAILS=$AdminEmails"

if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Si falló por permisos, configurá manualmente en Dashboard:"
  Write-Host "  https://supabase.com/dashboard/project/$projectRef/functions/admin-workers"
  Write-Host "  ADMIN_EMAILS = $AdminEmails"
  exit $LASTEXITCODE
}

Write-Host "→ Redeploy admin-workers..."
npx supabase functions deploy admin-workers --project-ref $projectRef --no-verify-jwt
exit $LASTEXITCODE
