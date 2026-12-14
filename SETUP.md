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
2. Copy the entire contents of `supabase/migrations/001_initial_schema.sql`
3. Paste it into the SQL Editor and click **Run**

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

## Features

- **Authentication**: Email/password signup, login, password reset
- **Households**: Multi-user household support with role-based access
- **Expenses**: Full CRUD with categories, tags, currency conversion
- **Categories**: Default categories auto-created with each household
- **Budgets**: Set spending limits per category with progress tracking
- **Recurring Rules**: Define automatic recurring expenses (rent, subscriptions, etc.)
- **Reports**: Spending analytics with pie charts and monthly trends
- **PWA**: Offline support with IndexedDB and background sync

## Troubleshooting

**App shows "Supabase not configured"**: Make sure `.env` file exists with correct values and restart the dev server.

**Categories dropdown is empty**: Create a household first - default categories are auto-created.

**Can't save expenses**: Make sure you've created a household and have at least one category.

**Build fails**: Run `npm run build` to check for TypeScript errors.