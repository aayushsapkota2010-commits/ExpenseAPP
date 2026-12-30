import type { FieldErrors, UseFormHandleSubmit, UseFormRegister } from 'react-hook-form'
import { NatSymbol } from '../components'

export interface NativeRegisterFormValues {
  fullName: string
  email: string
  password: string
  confirmPassword?: string
  acceptTerms?: boolean
}

export interface NativeRegisterViewProps {
  register: UseFormRegister<NativeRegisterFormValues>
  handleSubmit: UseFormHandleSubmit<NativeRegisterFormValues>
  errors: FieldErrors<NativeRegisterFormValues>
  onSubmit: (data: NativeRegisterFormValues) => void
  loading: boolean
  googleLoading: boolean
  errorMessage: string | null
  referralCode: string
  onGoogleSignIn: () => void
}

export default function NativeRegisterView({
  register,
  handleSubmit,
  errors,
  onSubmit,
  loading,
  googleLoading,
  errorMessage,
  referralCode,
  onGoogleSignIn,
}: NativeRegisterViewProps) {
  return (
    <main className="nat-auth">
      <header className="nat-auth-head">
        <div className="nat-auth-brand">
          <span className="nat-auth-mark">
            <NatSymbol name="account_balance_wallet" size={20} filled />
          </span>
          <span className="nat-auth-brand-title">Expense Manager</span>
        </div>
        <span className="nat-auth-pill">
          <span className="nat-auth-pill-dot" aria-hidden="true" />
          <span>Free Setup</span>
        </span>
      </header>

      <section className="nat-auth-center">
        <div className="nat-auth-intro">
          <h1 className="nat-auth-h1">Create account</h1>
          <p className="nat-auth-sub">Track spending, budgets, and household expenses in one place.</p>
        </div>

        <div className="nat-auth-card">
          {errorMessage && (
            <div className="nat-auth-alert" role="alert">
              <NatSymbol name="error" size={18} />
              <span>{errorMessage}</span>
            </div>
          )}

          {referralCode && (
            <p className="nat-auth-note">Referral applied — you’ll be linked to your inviter after sign-in.</p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="nat-auth-form" noValidate>
            <label className="nat-auth-field">
              <span className="nat-auth-label">Full name</span>
              <span className="nat-auth-input-wrap">
                <NatSymbol name="person" size={18} className="nat-auth-icon" />
                <input
                  {...register('fullName')}
                  type="text"
                  autoComplete="name"
                  placeholder="Aayush Sharma"
                  aria-invalid={errors.fullName ? 'true' : 'false'}
                  className="nat-auth-input"
                />
              </span>
              {errors.fullName && (
                <span className="nat-auth-field-error" role="alert">{errors.fullName.message}</span>
              )}
            </label>

            <label className="nat-auth-field">
              <span className="nat-auth-label">Email address</span>
              <span className="nat-auth-input-wrap">
                <NatSymbol name="mail" size={18} className="nat-auth-icon" />
                <input
                  {...register('email')}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  aria-invalid={errors.email ? 'true' : 'false'}
                  className="nat-auth-input"
                />
              </span>
              {errors.email && (
                <span className="nat-auth-field-error" role="alert">{errors.email.message}</span>
              )}
            </label>

            <label className="nat-auth-field">
              <span className="nat-auth-label">Password</span>
              <span className="nat-auth-input-wrap">
                <NatSymbol name="lock" size={18} className="nat-auth-icon" />
                <input
                  {...register('password')}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Min 8 characters"
                  aria-invalid={errors.password ? 'true' : 'false'}
                  className="nat-auth-input"
                />
              </span>
              {errors.password && (
                <span className="nat-auth-field-error" role="alert">{errors.password.message}</span>
              )}
            </label>

            <label className="nat-auth-terms">
              <input
                {...register('acceptTerms')}
                type="checkbox"
                className="nat-auth-checkbox"
                aria-invalid={errors.acceptTerms ? 'true' : 'false'}
              />
              <span className="nat-auth-terms-text">
                I agree to the <span className="nat-auth-link">Terms</span> &amp;{' '}
                <span className="nat-auth-link">Privacy Policy</span>.
              </span>
            </label>
            {errors.acceptTerms && (
              <span className="nat-auth-field-error" role="alert">{errors.acceptTerms.message}</span>
            )}

            <button type="submit" disabled={loading} className="nat-auth-btn-primary">
              <span>{loading ? 'Creating account...' : 'Create account'}</span>
              <NatSymbol name="arrow_forward" size={18} />
            </button>
          </form>

          <div className="nat-auth-divider">
            <span>Or sign up with</span>
          </div>

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={googleLoading || loading}
            className="nat-auth-btn-secondary"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
              <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
            </svg>
            <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
          </button>
        </div>
      </section>

      <footer className="nat-auth-footer">
        Already have an account?{' '}
        <a href="#/login" className="nat-auth-link">Sign in</a>
      </footer>
    </main>
  )
}
