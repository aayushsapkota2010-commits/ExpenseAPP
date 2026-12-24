import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '../../../app/providers'
import { supabase } from '../../../lib/supabase/client'
import { AlertCircle, ArrowRight, LoaderCircle, Lock, Mail, Wallet } from 'lucide-react'
import { toast } from 'sonner'

const schema = z
  .object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

const features = ['Shared households', 'Budgets with early warnings', 'Recurring bills tracked']

const inputBase =
  'w-full rounded-xl border bg-light-surface-container-low pl-10 pr-gutter-md py-2.5 text-body-md text-light-on-surface transition-colors duration-150 placeholder:text-light-on-surface-variant/60 focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1'

export default function RegisterPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const referralCode = (searchParams.get('ref') || '').trim()
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: z.infer<typeof schema>) => {
    setLoading(true)
    setErrorMessage(null)
    try {
      await signUp(data.email, data.password)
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
