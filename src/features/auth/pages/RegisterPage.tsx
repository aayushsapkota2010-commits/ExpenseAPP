import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, type Resolver } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '../../../app/providers'
import { supabase } from '../../../lib/supabase/client'
import { NATIVE_OAUTH_DONE_EVENT, isNativeApp } from '../../../lib/native/platform'
import NativeRegisterView, { type NativeRegisterFormValues } from '../../native/views/NativeRegisterView'
import { AlertCircle, ArrowRight, LoaderCircle, Lock, Mail, Wallet } from 'lucide-react'
import { toast } from 'sonner'

const webSchema = z
  .object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

const nativeSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your full name'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  acceptTerms: z.literal(true, {
    message: 'Please accept the Terms and Privacy Policy',
  }),
})

type RegisterFormValues = NativeRegisterFormValues

const features = ['Shared households', 'Budgets with early warnings', 'Recurring bills tracked']

const inputBase =
  'w-full rounded-xl border bg-light-surface-container-low pl-10 pr-gutter-md py-2.5 text-body-md text-light-on-surface transition-colors duration-150 placeholder:text-light-on-surface-variant/60 focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1'

export default function RegisterPage() {
  const { signUp, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const referralCode = (searchParams.get('ref') || '').trim()
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const isNative = isNativeApp()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(isNative ? nativeSchema : webSchema) as Resolver<RegisterFormValues>,
  })

  useEffect(() => {
    if (!isNative) return
    const handleOAuthDone = () => setGoogleLoading(false)
    window.addEventListener(NATIVE_OAUTH_DONE_EVENT, handleOAuthDone)
    return () => window.removeEventListener(NATIVE_OAUTH_DONE_EVENT, handleOAuthDone)
  }, [isNative])

  const onSubmit = async (data: RegisterFormValues) => {
    setLoading(true)
    setErrorMessage(null)
    try {
      await signUp(data.email, data.password, isNative ? data.fullName : undefined)
      // If a session exists now (email confirm disabled), record the referral.
      if (referralCode) {
        try {
          const { data: sessionData } = await supabase.auth.getSession()
          if (sessionData.session) {
            await (supabase as any).rpc('apply_referral_code', { code: referralCode })
          } else {
            localStorage.setItem('pending-referral-code', referralCode)
          }
        } catch {
          localStorage.setItem('pending-referral-code', referralCode)
        }
      }
      toast.success('Account created. Check your email to confirm your account before signing in.')
      navigate('/login')
    } catch (error: any) {
      const msg = error?.message || 'Registration failed'
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true)
    setErrorMessage(null)
    if (referralCode) localStorage.setItem('pending-referral-code', referralCode)
    try {
      await signInWithGoogle()
    } catch (error: any) {
      const msg = error?.message || 'Could not start Google sign-in'
      setErrorMessage(msg)
      toast.error(msg)
      setGoogleLoading(false)
    }
  }

  if (isNative) {
    return (
      <NativeRegisterView
        register={register}
        handleSubmit={handleSubmit}
        errors={errors}
        onSubmit={onSubmit}
        loading={loading}
        googleLoading={googleLoading}
        errorMessage={errorMessage}
        referralCode={referralCode}
        onGoogleSignIn={handleGoogleSignIn}
      />
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-light-surface px-gutter-xl py-gutter-xl font-body text-light-on-surface">
      <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-gutter-xl lg:grid-cols-12">
        <section className="flex flex-col gap-gutter-lg lg:col-span-6">
          <div className="flex items-center gap-gutter-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-light-primary text-light-on-primary">
              <Wallet className="h-[22px] w-[22px]" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-sm text-light-on-surface">Expense Manager</span>
          </div>

          <h1 className="text-balance font-headline text-display-lg-mobile text-light-on-surface sm:text-display-lg">
            A clear ledger for your household
          </h1>

          <p className="max-w-prose text-pretty font-body text-body-lg text-light-on-surface-variant">
            Track spending, set budgets and keep shared bills in one place. Every number in one quiet, readable view.
          </p>

          <ul className="flex flex-col gap-gutter-sm pt-gutter-sm">
            {features.map((feature) => (
              <li key={feature} className="flex items-center gap-gutter-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-light-secondary" aria-hidden="true" />
                <span className="font-body text-body-md text-light-on-surface-variant">{feature}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col items-center gap-gutter-md lg:col-span-6">
          <div className="flex w-full max-w-md flex-col gap-gutter-lg rounded-2xl bg-light-surface-container-lowest p-gutter-xl">
            <div className="flex flex-col gap-gutter-xs text-center">
              <h2 className="font-headline text-headline-md text-light-on-surface">Create account</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">Start tracking in a minute</p>
              {referralCode && (
                <p className="rounded-lg bg-light-primary-container/20 px-3 py-2 font-body text-body-sm text-light-on-primary-container">
                  Referral applied — you’ll be linked to your inviter after sign-in.
                </p>
              )}
            </div>

            {errorMessage && (
              <div className="flex items-start gap-gutter-sm rounded-xl bg-light-error-container p-gutter-md font-body text-body-sm text-light-on-error-container" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-gutter-md" noValidate>
              <label htmlFor="email" className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Email address</span>
                <div className="relative flex items-center">
                  <Mail className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-light-on-surface-variant" aria-hidden="true" />
                  <input
                    id="email"
                    {...register('email')}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    aria-invalid={errors.email ? 'true' : 'false'}
                    className={`${inputBase} ${
                      errors.email
                        ? 'border-light-error focus:border-light-error focus:ring-light-error'
                        : 'border-light-outline-variant/60 focus:border-light-primary focus:ring-light-primary'
                    }`}
                  />
                </div>
                {errors.email && (
                  <span className="flex items-center gap-1 font-label text-label-sm text-light-error" role="alert">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {errors.email.message}
                  </span>
                )}
              </label>

              <label htmlFor="password" className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Password</span>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-light-on-surface-variant" aria-hidden="true" />
                  <input
                    id="password"
                    {...register('password')}
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    aria-invalid={errors.password ? 'true' : 'false'}
                    className={`${inputBase} ${
                      errors.password
                        ? 'border-light-error focus:border-light-error focus:ring-light-error'
                        : 'border-light-outline-variant/60 focus:border-light-primary focus:ring-light-primary'
                    }`}
                  />
                </div>
                {errors.password && (
                  <span className="flex items-center gap-1 font-label text-label-sm text-light-error" role="alert">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {errors.password.message}
                  </span>
                )}
              </label>

              <label htmlFor="confirmPassword" className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Confirm password</span>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-light-on-surface-variant" aria-hidden="true" />
                  <input
                    id="confirmPassword"
                    {...register('confirmPassword')}
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                    className={`${inputBase} ${
                      errors.confirmPassword
                        ? 'border-light-error focus:border-light-error focus:ring-light-error'
                        : 'border-light-outline-variant/60 focus:border-light-primary focus:ring-light-primary'
                    }`}
                  />
                </div>
                {errors.confirmPassword && (
                  <span className="flex items-center gap-1 font-label text-label-sm text-light-error" role="alert">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {errors.confirmPassword.message}
                  </span>
                )}
              </label>

              <button
                type="submit"
                disabled={loading}
                className="mt-gutter-xs inline-flex w-full cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-3 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <>
                    <span>Create account</span>
                    <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-gutter-md">
              <div className="h-px flex-1 bg-light-outline-variant/40" />
              <span className="font-body text-body-sm text-light-on-surface-variant">Or continue with</span>
              <div className="h-px flex-1 bg-light-outline-variant/40" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-gutter-sm rounded-full bg-light-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {googleLoading ? (
                <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.59a5.64 5.64 0 0 1-2.44 3.7v3.09h3.95c2.31-2.13 3.65-5.26 3.65-9.03Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.95-3.09c-1.08.72-2.45 1.16-3.98 1.16-3.06 0-5.65-2.07-6.58-4.85H1.29v3.19A12 12 0 0 0 12 24Z" />
                  <path fill="#FBBC05" d="M5.42 14.31a7.2 7.2 0 0 1 0-4.62V6.5H1.29a12 12 0 0 0 0 11l4.13-3.19Z" />
                  <path fill="#EA4335" d="M12 4.84c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.18 15.24 0 12 0A12 12 0 0 0 1.29 6.5l4.13 3.19C6.35 6.91 8.94 4.84 12 4.84Z" />
                </svg>
              )}
              <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
            </button>

            <p className="font-body text-body-md text-light-on-surface-variant">
              Already have an account?{' '}
              <Link to="/login" className="font-label text-label-lg text-light-primary hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}
