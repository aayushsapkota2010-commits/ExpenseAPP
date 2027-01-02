# Expense Manager - Setup Guide

## 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and sign in
2. Click **"New Project"**
3. Choose your organization, enter project name, and select a region
4. Wait for the project to be ready (about 1-2 minutes)

## 2. Get API Credentials

1. In your Supabase dashboard, go to **Settings → API** (left sidebar)
2. Copy these values:
   - **Project URL** (e.g., `https://abcdefghijklmnop.supabase.co`)
   - **anon public** key (starts with `eyJ...`)

## 3. Configure Environment

Create a `.env` file in the project root (`expense-app/.env`):

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key-here
```

Replace with your actual values from step 2.

## 4. Run Database Migration

1. In Supabase dashboard, go to **SQL Editor** (left sidebar)
2. Run the files in `supabase/migrations/` in numeric order, ending with `009_receipts_and_bill_renewals.sql`
3. Paste each file's entire contents into the SQL Editor and click **Run**

This creates:
- `households` - Household/family groups
- `household_members` - Users in households with roles (owner, admin, member)
- `categories` - Expense categories per household
- `tags` - Flexible tags for expenses
- `expenses` - Core expense records with multi-currency support
- `expense_tags` - Junction table for expense tags
- `budgets` - Spending limits per category per period
- `recurring_rules` - Automatic recurring expense definitions
- `exchange_rates` - Cached currency conversion rates
- `audit_logs` - Change tracking
- `notification_preferences` - Per-user email alert preferences
- `budget_notification_log` - Sent/warning alert history to prevent duplicate emails
- `bill_reminder_log` - Sent bill renewal reminders to prevent duplicate emails
- A public `receipts` Storage bucket for uploaded receipt images/PDFs (10 MB limit)

Plus Row Level Security (RLS) policies so users can only access their own household's data.

## 5. Start the Development Server

```powershell
cd expense-app
npm install
npm run dev
```

The app will be available at **http://localhost:5173**

## 6. First-Time Setup

1. Open the app at http://localhost:5173
2. Sign up with email/password (or sign in if you already have an account)
3. You'll be redirected to create your first household
4. Default categories (Food, Transportation, Shopping, Bills, etc.) are created automatically
5. Start adding expenses!

## 7. Set Up Recurring Expenses (Optional)

To enable automatic recurring expense creation, set up a pg_cron job:

In Supabase SQL Editor:

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'process-recurring-expenses',
  '5 0 * * *',  -- Runs daily at 00:05 UTC
  $$
  SELECT net.http_post(
    url := 'https://your-project-ref.supabase.co/functions/v1/process-recurring-expenses',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer your-service-role-key"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
```

## 8. Set Up Budget Email Alerts (Optional)

Budget alerts are checked whenever an expense or budget is saved. Deploy the Edge Function and configure an email provider:

```powershell
supabase functions deploy budget-alerts
supabase secrets set RESEND_API_KEY=re_your_key_here
supabase secrets set NOTIFICATION_FROM_EMAIL="Expense Manager <alerts@yourdomain.com>"
supabase secrets set NOTIFICATION_APP_URL="http://localhost:5173"
```

You can also set these secrets in **Project Settings → Edge Functions → Secrets**. Use a verified Resend domain for `NOTIFICATION_FROM_EMAIL`; `onboarding@resend.dev` only sends to the account owner's email.

Each household member receives an email when a category reaches 75% of its budget or exceeds the limit, unless they disable **Budget threshold alerts** in Settings → Notifications. A new email is sent whenever the spending total changes, so repeated checks do not duplicate the same alert.

### If no email arrives

1. Confirm migrations `007_budget_email_notifications.sql` and `008_budget_alert_repeat_notifications.sql` were run in the Supabase SQL Editor. Migration `008` replaces the old one-alert-per-period constraint so each new spending total can send its own email.
2. Confirm `budget-alerts` was deployed after the fix and `RESEND_API_KEY` is set; saving an expense now shows a toast with the exact function error if it fails. `Failed to send a request to the Edge Function` means the function was not deployed or is unreachable — a `404 NOT_FOUND` from `/functions/v1/budget-alerts` confirms it.
3. Add or edit an expense after setup (alerts are not backfilled for spending that happened before the function existed), or configure the cron below.
4. Check `public.budget_notification_log`: `sent` means Resend accepted the email, a repeated check with the same `spent_amount` is skipped, a changed `spent_amount` sends an updated alert, `failed` rows are retried on the next check, and `pending` rows are retried after 10 minutes.
5. `API key is invalid` / `statusCode: 401` means Supabase has a wrong or placeholder `RESEND_API_KEY`. Copy a real key starting with `re_` from Resend → API Keys and set it as an **Edge Function secret**, not in the client `.env`.
6. With the default `onboarding@resend.dev` sender, only the Resend account owner can receive mail. Use a verified domain in `NOTIFICATION_FROM_EMAIL` to email anyone else.

To also check hourly, add this cron job in the SQL Editor:

```sql
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'check-budget-alerts',
  '15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://your-project-ref.supabase.co/functions/v1/budget-alerts',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer your-service-role-key"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
```

## 9. Set Up AI Insights, Receipt OCR, and Live Exchange Rates (Optional)

Deploy the Week 3–4 Edge Functions:

```powershell
supabase functions deploy ai-assistant
supabase functions deploy exchange-rates
supabase functions deploy bill-reminders
supabase functions deploy budget-alerts
```

Set the AI secret in Supabase **Project Settings → Edge Functions → Secrets** (or with the CLI). Never put it in the client `.env`:

```powershell
supabase secrets set OPENAI_API_KEY=sk-your-key-here
```

`ai-assistant` powers AI Insights (`scan`, `chat`) and receipt OCR (`ocr`) using `gpt-4o-mini`. If the function is unavailable or `OPENAI_API_KEY` is missing, AI Insights falls back to on-device analysis and the chat falls back to built-in answers.

`exchange-rates` calls Frankfurter live and caches results in `exchange_rates`; no API key is required. If the function is not deployed yet, the client falls back to Frankfurter directly, then to the last cached rate. Household currency from Settings is used as the base currency for expense history, reports, quick add, recurring entries, and new expenses.

Bill renewal emails use the same Resend secrets as budget alerts (`RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, `NOTIFICATION_APP_URL`). Users can disable them under **Settings → Notifications → Bill renewal reminders**. The **Remind me** button on Recurring expenses sends reminders for bills due in the next 7 days.

To automate bill reminders, add this cron job:

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'send-bill-reminders',
  '30 0 * * *',
  $$
  SELECT net.http_post(
    url := 'https://your-project-ref.supabase.co/functions/v1/bill-reminders',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer your-service-role-key"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
```

## 9b. Billing & Monetization (Week 5–6)

Migration `010_monetization.sql` is applied. Deploy the billing functions:

```powershell
supabase functions deploy create-checkout-session
supabase functions deploy create-portal-session
supabase functions deploy get-pro-price
supabase functions deploy stripe-webhook
```

Set the Stripe secrets (never in client `.env`):

```powershell
supabase secrets set STRIPE_SECRET_KEY=sk_live_or_test_...
supabase secrets set STRIPE_PRICE_ID=price_your_pro_monthly_price
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
supabase secrets set SITE_URL=https://your-app-url
```

In Stripe Dashboard → Developers → Webhooks, add endpoint
`https://usrdwslktywsdrhyhoyf.supabase.co/functions/v1/stripe-webhook` for
`checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.

Free tier: 1 household, 100 expenses/month, no AI features (enforced by DB triggers and `ai-assistant`). Pro: unlimited households/expenses + AI, billed at the amount configured on `STRIPE_PRICE_ID` and shown in the UI via `get-pro-price`. Set an admin by running `update public.profiles set is_admin = true where id = '<user-uuid>';` to access `/admin`.

## 10. Exports

Reports can export the selected period as CSV or PDF. PDF export is generated in the browser with `jspdf`; both exports use the household currency and base-currency amounts.

## Features

- **Authentication**: Email/password signup, login, password reset
- **Households**: Multi-user household support with role-based access
- **Expenses**: Full CRUD with categories, tags, currency conversion
- **Categories**: Default categories auto-created with each household
- **Budgets**: Set spending limits per category with progress tracking
- **Budget Email Alerts**: Email household members at 75% and over the limit
- **Recurring Rules**: Define automatic recurring expenses (rent, subscriptions, etc.) with email renewal reminders
- **AI Insights**: OpenAI-powered scan/chat with on-device fallback
- **Receipt OCR**: Upload a receipt in the expense form to prefill amount, merchant, and date
- **Live Currency Conversion**: Frankfurter-backed rates with household base currency
- **Reports**: Spending analytics, pie charts, monthly trends, CSV and PDF exports
- **Pagination**: 5 or 8 rows per page for expenses and bank transactions
- **PWA**: Offline support with IndexedDB and background sync

## Google Sign-In on Mobile (Android / iOS)

In the native app, Google sign-in opens an in-app browser tab (`@capacitor/browser`) and returns to the app through the `com.expensemanager.app://auth-callback` deep link.

In **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, add:
- `com.expensemanager.app://**` (covers `auth-callback` and `reset-password`)
- Your web origin, e.g. `http://localhost:5173/**` and your deployed web URL

If `com.expensemanager.app://**` is missing from that allowlist, Supabase falls back to the **Site URL** and opens the web app instead of returning to the mobile app.

Also enable Google under **Authentication → Providers → Google** (with `https://<project-ref>.supabase.co/auth/v1/callback` in Google Cloud Console), then rebuild and sync the native app (`npm run cap:sync`).

## Troubleshooting

**App shows "Supabase not configured"**: Make sure `.env` file exists with correct values and restart the dev server.

**Categories dropdown is empty**: Create a household first - default categories are auto-created.

**Can't save expenses**: Make sure you've created a household and have at least one category.

**Build fails**: Run `npm run build` to check for TypeScript errors.