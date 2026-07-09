# Deploy notify-company-status Edge Function
#
# === USE THE CORRECT SUPABASE ACCOUNT (lance@virtualstudios.ph) ===
# The CLI reuses your browser session. If it opens TEDx instead of VSPH:
#
#   supabase logout
#   supabase login --no-browser --name vsph
#   (Open the URL it prints, sign in as lance@virtualstudios.ph, paste the token)
#
# Or: supabase login --name vsph  (use Incognito / sign out of TEDx in browser first)
#
# Verify: supabase projects list --profile vsph
#   (must include project ref ecddxmoakjqfjlxpmkzn)
#
# Set secrets (do NOT commit keys to git):
#   $env:RESEND_API_KEY = "re_xxxx"
#   $env:RESEND_FROM_EMAIL = "VSPH <onboarding@resend.dev>"
#   $env:APP_URL = "http://localhost:3000"

$ErrorActionPreference = "Stop"
$ProjectRef = "ecddxmoakjqfjlxpmkzn"
$Profile = if ($env:SUPABASE_PROFILE) { $env:SUPABASE_PROFILE } else { "vsph" }

if (-not $env:RESEND_API_KEY) {
  Write-Host "Set RESEND_API_KEY first, e.g.: `$env:RESEND_API_KEY = 're_xxxx'" -ForegroundColor Yellow
  exit 1
}

$fromEmail = if ($env:RESEND_FROM_EMAIL) { $env:RESEND_FROM_EMAIL } else { "VSPH <onboarding@resend.dev>" }
$appUrl = if ($env:APP_URL) { $env:APP_URL } else { "http://localhost:3000" }

Write-Host "Using Supabase CLI profile: $Profile" -ForegroundColor Cyan
Write-Host "Linking project $ProjectRef..."
supabase --profile $Profile link --project-ref $ProjectRef

Write-Host "Setting secrets..."
supabase --profile $Profile secrets set "RESEND_API_KEY=$env:RESEND_API_KEY"
supabase --profile $Profile secrets set "RESEND_FROM_EMAIL=$fromEmail"
supabase --profile $Profile secrets set "APP_URL=$appUrl"

Write-Host "Deploying notify-company-status..."
supabase --profile $Profile functions deploy notify-company-status --no-verify-jwt

Write-Host ""
Write-Host "Done. Next steps:" -ForegroundColor Green
Write-Host "1. Set secrets if not done: RESEND_API_KEY, RESEND_FROM_EMAIL, APP_URL"
Write-Host "2. Run supabase/company_email_trigger.sql in SQL Editor (auto emails on register + approve/reject)"
Write-Host "3. Run supabase/approval_email_migration.sql if not done yet"
