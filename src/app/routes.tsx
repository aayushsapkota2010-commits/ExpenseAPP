import { lazy, Suspense } from 'react'
import { createBrowserRouter, createHashRouter } from 'react-router-dom'
import Layout from '../features/layout/Layout'
import { isNativeApp } from '../lib/native/platform'

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'))
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('../features/auth/pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('../features/auth/pages/ResetPasswordPage'))
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage'))
const ExpensesPage = lazy(() => import('../features/expenses/ExpensesPage'))
const ExpenseFormPage = lazy(() => import('../features/expenses/ExpenseFormPage'))
const BankAccountsPage = lazy(() => import('../features/bank-accounts/BankAccountsPage'))
const CategoriesPage = lazy(() => import('../features/categories/CategoriesPage'))
const BudgetsPage = lazy(() => import('../features/budgets/BudgetsPage'))
const ReportsPage = lazy(() => import('../features/reports/ReportsPage'))
const RecurringPage = lazy(() => import('../features/recurring/RecurringPage'))
const HouseholdPage = lazy(() => import('../features/households/HouseholdPage'))
const AIInsightsPage = lazy(() => import('../features/ai/AIInsightsPage'))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'))
const PricingPage = lazy(() => import('../features/pricing/PricingPage'))
const AdminPage = lazy(() => import('../features/admin/AdminPage'))

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-700 border-t-transparent" />
    </div>
  )
}

function withSuspense(Component: React.ComponentType) {
  return (
    <Suspense fallback={<PageLoader />}>
      <Component />
    </Suspense>
  )
}

const appRoutes = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: withSuspense(DashboardPage) },
      { path: 'expenses', element: withSuspense(ExpensesPage) },
      { path: 'expenses/new', element: withSuspense(ExpenseFormPage) },
      { path: 'expenses/:id/edit', element: withSuspense(ExpenseFormPage) },
      { path: 'bank-accounts', element: withSuspense(BankAccountsPage) },
      { path: 'categories', element: withSuspense(CategoriesPage) },
      { path: 'budgets', element: withSuspense(BudgetsPage) },
      { path: 'reports', element: withSuspense(ReportsPage) },
      { path: 'recurring', element: withSuspense(RecurringPage) },
      { path: 'household', element: withSuspense(HouseholdPage) },
      { path: 'ai-insights', element: withSuspense(AIInsightsPage) },
      { path: 'settings', element: withSuspense(SettingsPage) },
      { path: 'pricing', element: withSuspense(PricingPage) },
      { path: 'admin', element: withSuspense(AdminPage) },
    ],
  },
  { path: 'login', element: withSuspense(LoginPage) },
  { path: 'register', element: withSuspense(RegisterPage) },
  { path: 'forgot-password', element: withSuspense(ForgotPasswordPage) },
  { path: 'reset-password', element: withSuspense(ResetPasswordPage) },
]

const router = isNativeApp() ? createHashRouter(appRoutes) : createBrowserRouter(appRoutes)

export default router
