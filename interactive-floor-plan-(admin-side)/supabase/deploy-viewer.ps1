# Deploy client viewer to Netlify (separate site from admin)
#
# Prerequisites:
#   1. Run supabase/publish_viewer_migration.sql in Supabase SQL Editor
#   2. Set VITE_VIEWER_BASE_URL in admin .env to your viewer Netlify URL
#
# From the client-side project folder:
#   cd "..\interactive-floor-plan-(client-side)"
#   npm run build
#   npx netlify-cli deploy --prod --dir=dist
#
# Netlify env vars (Site settings → Environment):
#   VITE_SUPABASE_URL
#   VITE_SUPABASE_PUBLISHABLE_KEY
#
# netlify.toml already includes SPA redirect for /v/:slug routes.

$ErrorActionPreference = "Stop"
$ClientRoot = Join-Path (Split-Path $PSScriptRoot -Parent) "..\interactive-floor-plan-(client-side)"
$ClientRoot = Resolve-Path $ClientRoot

Write-Host "Building client viewer at $ClientRoot" -ForegroundColor Cyan
Push-Location $ClientRoot
try {
  npm run build
  Write-Host ""
  Write-Host "Build OK. Deploy with:" -ForegroundColor Green
  Write-Host "  npx netlify-cli login"
  Write-Host "  npx netlify-cli deploy --prod --dir=dist"
  Write-Host ""
  Write-Host "Or connect the client-side repo folder to a new Netlify site with build command: npm run build"
} finally {
  Pop-Location
}
