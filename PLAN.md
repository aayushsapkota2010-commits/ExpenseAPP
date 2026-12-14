# Expense Management Application - Implementation Plan

## Project Overview
Full-stack expense tracking app with Supabase backend and React (Vite + TypeScript + Tailwind) frontend. Features multi-user household support, PWA offline capability, AI-powered expense analysis, automatic recurring expenses via pg_cron, and Recharts analytics.

---

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| **Frontend Stack** | Vite + TypeScript + Tailwind CSS v4 | Fast dev, type-safe, utility-first styling |
| **Backend** | Supabase (PostgreSQL + Auth + Storage + Realtime + Edge Functions) | Managed BaaS, built-in auth, row-level security, cron jobs |
| **Auth** | Email/Password | Simple, secure |
| **Charts** | Recharts | React-native, TypeScript support, composable |
| **Multi-user** | Household model with shared expenses | Families/households sharing budgets and expenses |
| **Offline** | PWA + IndexedDB + Service Worker | Offline expense entry, sync on reconnect |
| **Recurring** | pg_cron + Edge Function | Server-side automatic creation |
| **AI Features** | Unwanted expense detection, savings recommendations, spending insights | Help users minimize unnecessary expenses |

---

## Database Schema (Supabase/PostgreSQL)

### Core Tables
- `households` - Top-level grouping for multi-user
- `household_members` - Many-to-many users ↔ households with roles (owner/admin/member)
- `categories` - Expense categories per household
- `tags` - Flexible tags for labeling expenses
- `expenses` - Core expense records with multi-currency support
- `expense_tags` - Junction table for expense tags
- `budgets` - Spending limits per category per period
- `recurring_rules` - Automatic recurring expense definitions
- `exchange_rates` - Cached currency conversion rates
- `audit_logs` - Change tracking

### AI Tables (New)
- `ai_insights` - AI-generated spending insights with severity levels
- `unwanted_expense_flags` - AI-detected unnecessary expenses with confidence scores
- `savings_recommendations` - AI recommendations to save money

---

## Feature Implementation Plan

### Phase 1: Foundation (Week 1)
- [ ] Initialize Vite + React + TypeScript + Tailwind project
- [ ] Set up Supabase project, run migrations
- [ ] Configure Supabase client, auth providers
- [ ] Implement authentication pages (login, register, password reset)
- [ ] Set up React Query, routing, global state
- [ ] Create shared UI component library
- [ ] Implement household creation/selection flow

### Phase 2: Core Expense Features (Week 2)
- [ ] Expense CRUD (list, create, edit, delete)
- [ ] Category management
- [ ] Tag management
- [ ] Currency selection + conversion
- [ ] Receipt upload to Supabase Storage
- [ ] Expense filters (date range, category, user, tags, amount range)
- [ ] Pagination/infinite scroll

### Phase 3: Budgets & Recurring (Week 3)
- [ ] Budget CRUD with period management
- [ ] Budget progress visualization
- [ ] Budget alerts when threshold crossed
- [ ] Recurring rule CRUD
- [ ] pg_cron job for automatic creation
- [ ] Next run date calculation

### Phase 4: Reports & Analytics (Week 4)
- [ ] Monthly summary dashboard
- [ ] Category breakdown pie chart
- [ ] Monthly trend bar chart
- [ ] Spending trend line chart
- [ ] User comparison (for multi-user households)
- [ ] Export to CSV

### Phase 5: Multi-user & Household (Week 5)
- [ ] Invite members via email
- [ ] Role management (owner/admin/member)
- [ ] Shared expense visibility
- [ ] Household settings

### Phase 6: PWA & Offline (Week 6)
- [ ] Configure Vite PWA plugin
- [ ] Workbox service worker setup
- [ ] IndexedDB offline storage
- [ ] Sync queue for mutations
- [ ] Background sync registration
- [ ] Offline indicator UI

### Phase 7: AI Features (Week 7) - **NEW**
- [ ] AI Insights page - spending pattern analysis
- [ ] Unwanted expense detection - flag unnecessary expenses
- [ ] Savings recommendations - money-saving suggestions
- [ ] Unwanted expense flags table - track detected unwanted expenses
- [ ] Savings recommendations table - track implemented savings
- [ ] AI severity levels (info/warning/critical)
- [ ] Confidence scores for AI detections
- [ ] Resolve/dismiss unwanted expense flags
- [ ] Implement savings recommendations

### Phase 8: Polish & Deploy (Week 8)
- [ ] Error boundaries, loading states, empty states
- [ ] Accessibility audit
- [ ] Performance optimization
- [ ] E2E tests
- [ ] Unit/integration tests
- [ ] Deploy to Vercel/Netlify
- [ ] Documentation

---

## AI Features Details

### 1. AI Insights
- Analyzes spending patterns over time
- Generates insights with severity levels (info/warning/critical)
- Tracks amount impact per insight
- Categorizes by insight type (spending_pattern, budget_alert, unwanted_expense, savings_opportunity, category_trend)

### 2. Unwanted Expense Detection
- AI flags expenses that may be unnecessary
- Confidence score (0.00-1.00) for each detection
- Suggested actions: cancel, reduce, replace, ignore
- Alternative amount suggestions for cheaper options
- Users can resolve/dismiss flags

### 3. Savings Recommendations
- Subscription cancellation recommendations
- Cheaper alternative suggestions
- Bulk buy opportunities
- Negotiation suggestions
- Budget adjustment recommendations
- Tracks potential savings amount
- Users can mark as implemented

---

## Environment Variables

### Frontend (.env)
```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
VITE_APP_URL=http://localhost:5173
```

### Supabase Edge Functions (secrets)
```bash
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
OPENAI_API_KEY=<openai-api-key>  # For AI features
```

---

## Risk Assessment & Mitigation

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Offline sync conflicts | Data loss/duplication | Medium | Server-side deduplication, last-write-wins |
| AI API costs | Unexpected bills | Medium | Cache AI responses, limit frequency |
| pg_cron reliability | Missed recurring expenses | Low | Supabase manages pg_cron |
| Large household data | Query performance | Medium | Proper indexes, pagination |
| RLS recursion | Infinite loop in policies | Low | Simplified policies, no self-references |

---

## Next Steps
1. Review this plan and confirm priorities
2. Create Supabase project and run migration
3. Initialize frontend repo with Vite + dependencies
4. Begin Phase 1 implementation