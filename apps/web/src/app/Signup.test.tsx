import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthApiError, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppChromeProvider } from '@/context/AppChromeProvider'
import { AuthContextProvider } from '@/context/AuthProvider'
import { router as appRouter } from './router'

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn<(
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) => { data: { subscription: { unsubscribe: () => void } } }>(),
}))

const recovery = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  dispose: vi.fn(),
}))

vi.mock('@/lib/supabaseClient', () => ({
  supabase: { auth },
  createPasswordRecoveryClient: () => ({ auth: recovery }),
}))
vi.mock('./AppShell', () => ({ default: () => <Outlet /> }))
vi.mock('../pages/queue/QueueFeed', () => ({ default: () => <h1>Queue</h1> }))
vi.mock('../pages/auth/AuthBackground', () => ({ default: () => null }))

const email = 'new-user@example.invalid'
const password = 'test-password'
const session: Session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: { id: 'user-1', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VITE_API_URL', 'https://heard-api.example.invalid')
  vi.stubEnv('VITE_GOOGLE_SIGN_IN_ENABLED', '')
  vi.stubEnv('VITE_APPLE_SIGN_IN_ENABLED', '')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ profile: null })))
  auth.getSession.mockResolvedValue({ data: { session: null } })
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  recovery.verifyOtp.mockResolvedValue({ data: { session }, error: null })
  recovery.updateUser.mockResolvedValue({ error: null })
  recovery.signOut.mockResolvedValue({ error: null })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function renderAuth(path = '/signup') {
  const router = createMemoryRouter(appRouter.routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const user = userEvent.setup()

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContextProvider>
        <AppChromeProvider>
          <RouterProvider router={router} />
        </AppChromeProvider>
      </AuthContextProvider>
    </QueryClientProvider>,
  )

  return { router, user }
}

async function enterEmail(user: ReturnType<typeof userEvent.setup>, address = email) {
  await user.type(screen.getByRole('textbox', { name: 'Email' }), address)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
}

async function submitPasswords(user: ReturnType<typeof userEvent.setup>, confirmation = password) {
  await user.type(screen.getByLabelText('Password', { exact: true }), password)
  await user.type(screen.getByLabelText('Confirm password'), confirmation)
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

test('shows where to confirm when signup returns no session', async () => {
  auth.signUp.mockResolvedValue({ data: { user: session.user, session: null }, error: null })
  const { router, user } = renderAuth()

  await enterEmail(user)
  expect(auth.signUp).not.toHaveBeenCalled()
  await submitPasswords(user)

  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(email)
  expect(router.state.location.pathname).toBe('/signup')
  expect(auth.signUp).toHaveBeenCalledWith({
    email,
    password,
    options: { emailRedirectTo: `${window.location.origin}/` },
  })
  expect(fetch).not.toHaveBeenCalled()
})

test('keeps the user on the password step when the passwords differ', async () => {
  const { user } = renderAuth()
  await enterEmail(user)
  await submitPasswords(user, 'different-password')

  expect(screen.getByRole('alert')).toHaveTextContent('Passwords must match.')
  expect(screen.getByLabelText('Confirm password')).toHaveAttribute('aria-invalid', 'true')
  expect(auth.signUp).not.toHaveBeenCalled()
})

test('lets the user edit their email before submitting', async () => {
  auth.signUp.mockResolvedValue({ data: { user: session.user, session: null }, error: null })
  const { user } = renderAuth()
  await enterEmail(user, 'original@example.invalid')
  await user.type(screen.getByLabelText('Password', { exact: true }), password)
  await user.click(screen.getByRole('button', { name: 'Edit email' }))

  const emailField = screen.getByRole('textbox', { name: 'Email' })
  expect(emailField).toHaveValue('original@example.invalid')
  await user.clear(emailField)
  await enterEmail(user)
  expect(screen.getByLabelText('Password', { exact: true })).toHaveValue('')
  await submitPasswords(user)

  expect(await screen.findByRole('status')).toHaveTextContent(email)
  expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email }))
})

test('continues to profile setup when signup returns a session immediately', async () => {
  auth.signUp.mockImplementation(async () => {
    auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', session)
    return { data: { user: session.user, session }, error: null }
  })
  const { router, user } = renderAuth()
  await enterEmail(user)
  await submitPasswords(user)

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
})

test('uses the restored session when a confirmation link returns to Heard', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router } = renderAuth('/')

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
  expect(fetch).toHaveBeenCalledWith('https://heard-api.example.invalid/me/profile', expect.objectContaining({
    headers: { Authorization: `Bearer ${session.access_token}` },
  }))
})

test('explains confirmation email rate limits and lets the user retry', async () => {
  auth.signUp.mockResolvedValue({
    data: { user: null, session: null },
    error: new AuthApiError('email rate limit exceeded', 429, 'over_email_send_rate_limit'),
  })
  const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const { user } = renderAuth()
    await enterEmail(user)
    await submitPasswords(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many confirmation emails')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
  } finally {
    logError.mockRestore()
  }
})

test.each(['/signin', '/signup'])('requests the Google account picker from %s and hides disabled Apple sign-in', async (path) => {
  vi.stubEnv('VITE_GOOGLE_SIGN_IN_ENABLED', 'true')
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  const { user } = renderAuth(path)

  const button = screen.getByRole('button', { name: 'Continue with Google' })
  expect(screen.queryByRole('button', { name: 'Continue with Apple' })).not.toBeInTheDocument()
  await user.click(button)
  await user.click(button)

  expect(auth.signInWithOAuth).toHaveBeenCalledExactlyOnceWith({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: { prompt: 'select_account' },
    },
  })
  expect(button).toBeDisabled()
})

test('lets a user retry when starting Apple sign-in fails', async () => {
  vi.stubEnv('VITE_APPLE_SIGN_IN_ENABLED', 'true')
  auth.signInWithOAuth.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce({ error: null })
  const { user } = renderAuth('/signin')

  const button = screen.getByRole('button', { name: 'Continue with Apple' })
  await user.click(button)

  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t start sign-in with Apple.')
  expect(auth.signInWithOAuth).toHaveBeenCalledExactlyOnceWith({
    provider: 'apple',
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  })
  expect(button).toBeEnabled()
  await user.click(button)
  expect(auth.signInWithOAuth).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('leaves out the provider controls when neither provider is enabled', () => {
  renderAuth('/signin')

  expect(screen.queryByRole('group', { name: 'Other sign-in options' })).not.toBeInTheDocument()
})

test('waits for the OAuth session before sending a new user to profile setup', async () => {
  let finishRestore!: (result: { data: { session: Session } }) => void
  auth.getSession.mockReturnValue(new Promise((resolve) => { finishRestore = resolve }))
  const { router } = renderAuth('/auth/callback')

  expect(screen.getByLabelText('Finishing sign-in')).toBeInTheDocument()
  expect(fetch).not.toHaveBeenCalled()
  await act(async () => finishRestore({ data: { session } }))

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
  expect(router.state.historyAction).toBe('REPLACE')
})

test('sends a returning OAuth user to Queue', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  vi.mocked(fetch).mockResolvedValue(Response.json({ profile: { id: session.user.id } }))
  const { router } = renderAuth('/auth/callback')

  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
  expect(router.state.historyAction).toBe('REPLACE')
})

test.each([
  { path: '/auth/callback', existingSession: null },
  { path: '/auth/callback?error=access_denied', existingSession: null },
  { path: '/auth/callback#error_code=unexpected_failure&error_description=provider+details', existingSession: session },
])('offers a retry after an unsuccessful callback at $path', async ({ path, existingSession }) => {
  auth.getSession.mockResolvedValue({ data: { session: existingSession } })
  const { router } = renderAuth(path)

  expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in didn’t finish. Please try again.')
  expect(router.state.location).toMatchObject({ pathname: '/signin', search: '', hash: '' })
  expect(router.state.historyAction).toBe('REPLACE')
  expect(fetch).not.toHaveBeenCalled()
})

test('prefills the email on the forgot-password page from sign-in', async () => {
  const { router, user } = renderAuth('/signin')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('link', { name: 'Forgot password?' }))

  expect(router.state.location.pathname).toBe('/forgot-password')
  expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue(email)
})

test.each([
  { error: null },
  { error: new AuthApiError('User not found', 404, 'user_not_found') },
  { error: new AuthApiError('Address cooldown', 429, 'over_email_send_rate_limit') },
])('shows the same reset request confirmation for $error', async ({ error }) => {
  auth.resetPasswordForEmail.mockResolvedValue({ error })
  const { user } = renderAuth('/forgot-password')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))

  expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for that address')
  expect(auth.resetPasswordForEmail).toHaveBeenCalledExactlyOnceWith(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
})

test('offers a retry when the password reset request fails to reach Supabase', async () => {
  auth.resetPasswordForEmail.mockRejectedValueOnce(new Error('Disconnected')).mockResolvedValueOnce({ error: null })
  const { user } = renderAuth('/forgot-password')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again')
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for that address')
})

const resetLink = '/reset-password#token_hash=test-recovery-token'

test('redirects a reset token at the home page to the reset form before looking up the existing profile', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router } = renderAuth('/#token_hash=test-recovery-token')

  expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  expect(router.state.location).toMatchObject({ pathname: '/reset-password', hash: '#token_hash=test-recovery-token' })
  expect(fetch).not.toHaveBeenCalled()
  expect(recovery.verifyOtp).not.toHaveBeenCalled()
})

test('offers a fresh reset when an old-style recovery link lands at the home page', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router } = renderAuth('/#access_token=test-access-token&type=recovery')

  expect(await screen.findByRole('link', { name: 'Request a new reset link' })).toBeInTheDocument()
  expect(router.state.location).toMatchObject({ pathname: '/reset-password', hash: '' })
  expect(fetch).not.toHaveBeenCalled()
})

async function submitReset(user: ReturnType<typeof userEvent.setup>, newPassword = password, confirmation = newPassword) {
  const newPasswordField = screen.getByLabelText('New password')
  const confirmationField = screen.getByLabelText('Confirm password')
  await user.clear(newPasswordField)
  await user.type(newPasswordField, newPassword)
  await user.clear(confirmationField)
  await user.type(confirmationField, confirmation)
  await user.click(screen.getByRole('button', { name: 'Update password' }))
}

test('verifies the link only after matching passwords are submitted and ends the recovery session', async () => {
  const { router, user } = renderAuth(resetLink)

  expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  expect(recovery.verifyOtp).not.toHaveBeenCalled()
  await submitReset(user, password, 'different-password')
  expect(await screen.findByRole('alert')).toHaveTextContent('Passwords must match.')
  expect(recovery.verifyOtp).not.toHaveBeenCalled()

  await submitReset(user)
  expect(await screen.findByRole('status')).toHaveTextContent('Password updated. Sign in with your new password.')
  expect(recovery.verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: 'test-recovery-token', type: 'recovery' })
  expect(recovery.updateUser).toHaveBeenCalledExactlyOnceWith({ password })
  expect(recovery.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
  expect(recovery.dispose).toHaveBeenCalledOnce()
  expect(router.state.location).toMatchObject({ pathname: '/signin', hash: '' })
  expect(router.state.historyAction).toBe('REPLACE')
})

test('offers a new reset request if the email link has expired or was used', async () => {
  recovery.verifyOtp.mockResolvedValue({ data: { session: null }, error: new AuthApiError('Link expired', 403, 'otp_expired') })
  const { router, user } = renderAuth(resetLink)
  await submitReset(user)

  expect(await screen.findByRole('link', { name: 'Request a new reset link' })).toHaveAttribute('href', '/forgot-password')
  expect(router.state.location.hash).toBe('')
  expect(recovery.updateUser).not.toHaveBeenCalled()
})

test('lets users retry password policy errors without consuming another link', async () => {
  recovery.updateUser.mockResolvedValueOnce({ error: new AuthApiError('Too weak', 422, 'weak_password') })
  const { router, user } = renderAuth(resetLink)
  await submitReset(user, 'weak')

  expect(await screen.findByRole('alert')).toHaveTextContent('Choose a stronger password')
  expect(router.state.location.hash).toBe('')
  expect(recovery.signOut).not.toHaveBeenCalled()

  await submitReset(user)
  expect(await screen.findByRole('status')).toHaveTextContent('Password updated')
  expect(recovery.verifyOtp).toHaveBeenCalledOnce()
  expect(recovery.updateUser).toHaveBeenLastCalledWith({ password })
})

test('an ordinary signed-in session cannot open the password reset form without an email link', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  renderAuth('/reset-password')

  expect(await screen.findByRole('heading', { name: 'Reset link unavailable' })).toBeInTheDocument()
  expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  expect(recovery.verifyOtp).not.toHaveBeenCalled()
  expect(recovery.updateUser).not.toHaveBeenCalled()
})
