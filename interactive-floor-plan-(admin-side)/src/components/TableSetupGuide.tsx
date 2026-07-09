import React, { useState } from 'react';
import { AlertTriangle, Copy, Check, ExternalLink } from 'lucide-react';

interface TableSetupGuideProps {
  isVisible: boolean;
  onDismiss?: () => void;
  sqlCommand?: string;
}

export default function TableSetupGuide({
  isVisible,
  onDismiss,
  sqlCommand = ``
}: TableSetupGuideProps) {
  const [copied, setCopied] = useState(false);

  if (!isVisible) return null;

  const handleCopySql = () => {
    const sql = sqlCommand?.trim()
      ? sqlCommand
      : '-- Open supabase/company_auth_migration.sql in this project and paste its contents here.';
    navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-ink border border-ink-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="bg-ink-elevated border-b border-ink-border p-6 flex items-start gap-4 sticky top-0">
          <AlertTriangle className="w-8 h-8 text-amber-300 flex-shrink-0 mt-1" />
          <div className="flex-1">
            <h1 className="font-display text-2xl font-semibold text-cream">Database Setup Required</h1>
            <p className="text-cream-muted mt-1">Your Supabase tables don't exist yet. Follow these steps to create them.</p>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 text-cream">
          {/* Step 1 */}
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <span className="bg-cream text-ink rounded-full w-6 h-6 flex items-center justify-center text-sm">1</span>
              Open Supabase SQL Editor
            </h2>
            <p className="ml-8 text-sm text-cream-muted">
              Go to{' '}
              <a
                href="https://app.supabase.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cream hover:text-cream/80 inline-flex items-center gap-1"
              >
                app.supabase.com <ExternalLink className="w-3 h-3" />
              </a>
              {' '} → Your Project → SQL Editor → New Query
            </p>
          </div>

          {/* Step 2 */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <span className="bg-cream text-ink rounded-full w-6 h-6 flex items-center justify-center text-sm">2</span>
              Copy SQL from <code className="text-sm">supabase/company_auth_migration.sql</code>
            </h2>
            <div className="ml-8 space-y-2">
              <p className="text-sm text-amber-300/90">
                Do <strong>not</strong> paste <code>src/utils/supabaseTableSetup.ts</code> — that is TypeScript and will fail in SQL Editor.
              </p>
              <button
                onClick={handleCopySql}
                className="flex items-center gap-2 px-3 py-2 bg-cream text-ink hover:bg-cream/90 rounded-full font-semibold transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy SQL
                  </>
                )}
              </button>

              <pre className="bg-ink-elevated border border-ink-border p-4 rounded-xl text-xs overflow-x-auto max-h-48 text-cream-muted">
{sqlCommand?.trim() ? sqlCommand.slice(0, 1200) + (sqlCommand.length > 1200 ? '\n\n-- ... (truncated — use Copy SQL for full migration)' : '') : '-- Migration SQL loads from supabase/company_auth_migration.sql'}
              </pre>
            </div>
          </div>

          {/* Step 3 */}
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <span className="bg-cream text-ink rounded-full w-6 h-6 flex items-center justify-center text-sm">3</span>
              Run the Query
            </h2>
            <p className="ml-8 text-sm text-cream-muted">Click the <strong className="text-cream">Run</strong> button in Supabase (or press Ctrl+Enter). Wait for ✅ success.</p>
          </div>

          {/* Step 4 */}
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <span className="bg-cream text-ink rounded-full w-6 h-6 flex items-center justify-center text-sm">4</span>
              Approve companies + email notifications
            </h2>
            <div className="ml-8 space-y-3 text-sm text-cream-muted">
              <p><strong>Approve in Table Editor → companies:</strong></p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Set <strong>status</strong> to <code>approved</code> or <code>rejected</code></li>
                <li><code>approved_at</code> is set automatically when approved (run <code>supabase/approval_email_migration.sql</code>)</li>
              </ol>
              <p className="pt-2"><strong>Publish viewer (separate Netlify app):</strong></p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Run <code>supabase/publish_viewer_migration.sql</code> in SQL Editor</li>
                <li>Set <code>VITE_VIEWER_BASE_URL</code> in admin <code>.env</code> (viewer Netlify URL)</li>
                <li>Upload floors → Save → Publish → copy viewer link</li>
              </ol>
              <p className="pt-2"><strong>Email notifications (Resend):</strong></p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Create account at <a href="https://resend.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300">resend.com</a> and get an API key</li>
                <li>Deploy <code>notify-company-status</code> Edge Function and set secrets: <code>RESEND_API_KEY</code>, <code>RESEND_FROM_EMAIL</code>, <code>APP_URL</code></li>
                <li>Run <code>supabase/company_email_trigger.sql</code> in SQL Editor — sends pending, approved, and rejected emails automatically</li>
                <li>Run <code>supabase/approval_email_migration.sql</code> for realtime + auto <code>approved_at</code></li>
              </ol>
              <p className="text-xs text-cream-muted/70">RLS stays enabled — do not disable it.</p>
            </div>
          </div>

          {/* Step 5 */}
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <span className="bg-cream text-ink rounded-full w-6 h-6 flex items-center justify-center text-sm">5</span>
              Refresh & Test
            </h2>
            <p className="ml-8 text-sm text-cream-muted">
              Refresh this page (F5), draw a polygon, click <strong>"Save Now"</strong>, then refresh again. Your polygon should persist!
            </p>
          </div>

          {/* Info Box */}
          <div className="bg-ink-elevated border border-ink-border rounded-xl p-4 text-sm text-cream-muted">
            <p className="font-semibold text-cream mb-2">Why This Happens</p>
            <p>Your app needs the company auth schema in Supabase. Run the migration SQL file — not the TypeScript setup utility.</p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              onClick={() => {
                window.open('https://app.supabase.com/', '_blank');
              }}
              className="flex-1 px-4 py-2 bg-cream text-ink hover:bg-cream/90 rounded-full font-semibold transition-colors inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              Go to Supabase
            </button>
            {onDismiss && (
              <button
                onClick={onDismiss}
                className="flex-1 px-4 py-2 border border-ink-border hover:bg-cream/10 text-cream rounded-full font-semibold transition-colors"
              >
                I'll Do It Now (Dismiss)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
