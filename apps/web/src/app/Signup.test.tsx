import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthApiError, AuthRetryableFetchError, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppChromeProvider } from '@/context/AppChromeProvider'
import { AuthContextProvider } from '@/context/AuthProvider'
import { router as appRouter } from './router'
import { rememberPostLink } from '@/lib/pendingPostLink'

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  resend: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn(),
  refreshSession: vi.fn(),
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
  sessionStorage.clear()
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
  vi.useRealTimers()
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

  return { router, user, queryClient }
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

const sharedPostPath = '/post/eb21134a-2e0c-46cf-85b0-c2b332922abd'
const shareRecipient = { id: session.user.id, handle: 'listener', displayName: 'Listener', pfpUrl: null, bio: null }

test('replaces a protected route with sign-in when its session can no longer be refreshed', async () => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  vi.mocked(fetch)
    .mockResolvedValueOnce(Response.json({ profile: shareRecipient }))
    .mockResolvedValueOnce(Response.json({ error: 'Unauthorized' }, { status: 401 }))
  auth.refreshSession.mockImplementation(async () => {
    auth.onAuthStateChange.mock.calls[0][0]('SIGNED_OUT', null)
    return { data: { session: null, user: null }, error: new AuthApiError('Session expired', 400, 'session_expired') }
  })
  const { router, queryClient } = renderAuth('/discover')
  await screen.findByText('Discover Page')

  await act(async () => { await queryClient.refetchQueries({ queryKey: ['onboarding-profile'] }) })

  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/signin')
  expect(router.state.historyAction).toBe('REPLACE')
  expect(auth.refreshSession).toHaveBeenCalledOnce()
})

test('lets a visitor retry after a temporary refresh failure and loads the profile with the renewed token', async () => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  vi.mocked(fetch)
    .mockResolvedValueOnce(Response.json({ error: 'Unauthorized' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ error: 'Unauthorized' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ profile: shareRecipient }))
  const renewedSession = { ...session, access_token: 'renewed-test-token' }
  auth.refreshSession
    .mockResolvedValueOnce({ data: { session: null }, error: new AuthRetryableFetchError('Unavailable', 503) })
    .mockImplementationOnce(async () => {
      auth.onAuthStateChange.mock.calls[0][0]('TOKEN_REFRESHED', renewedSession)
      return { data: { session: renewedSession }, error: null }
    })
  const { router, user } = renderAuth('/discover')

  await user.click(await screen.findByRole('button', { name: 'Try again' }))

  expect(await screen.findByText('Discover Page')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/discover')
  expect(vi.mocked(fetch).mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization'))).toEqual([
    `Bearer ${session.access_token}`,
    `Bearer ${session.access_token}`,
    `Bearer ${renewedSession.access_token}`,
  ])
})

function mockSharedPostRequests(hasProfile: boolean) {
  const request = vi.fn<typeof fetch>(async (input, init) => {
    const path = new URL(String(input)).pathname
    if (path === '/me/profile') {
      return Response.json({ profile: hasProfile || init?.method === 'POST' ? shareRecipient : null })
    }
    expect(path).toBe(`/posts/${sharedPostPath.split('/').at(-1)}`)
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${session.access_token}`)
    return Response.json({ error: 'Post not found' }, { status: 404 })
  })
  vi.stubGlobal('fetch', request)
  return request
}

test('a signed-out share recipient returns to the post after password sign-in', async () => {
  const request = mockSharedPostRequests(true)
  auth.signInWithPassword.mockImplementation(async () => {
    auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', session)
    return { data: { session, user: session.user }, error: null }
  })
  const { router, user } = renderAuth(sharedPostPath)
  await screen.findByRole('heading', { name: 'Welcome back.' })
  expect(router.state.location.pathname).toBe('/signin')
  expect(request).not.toHaveBeenCalled()

  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(await screen.findByRole('heading', { name: 'This post is unavailable.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe(sharedPostPath)
  expect(sessionStorage.length).toBe(0)
})

test('the OAuth callback keeps the post pending through profile setup', async () => {
  mockSharedPostRequests(false)
  rememberPostLink(sharedPostPath)
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router, user } = renderAuth('/auth/callback')

  await screen.findByRole('heading', { name: 'Set up your profile.' })
  await user.type(screen.getByLabelText('Handle'), shareRecipient.handle)
  await user.type(screen.getByLabelText('Display name'), shareRecipient.displayName)
  await user.click(screen.getByRole('button', { name: 'Create profile' }))
  await user.click(await screen.findByRole('link', { name: 'Skip' }))

  expect(await screen.findByRole('heading', { name: 'This post is unavailable.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe(sharedPostPath)
})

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
    options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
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

test.each(['/auth/confirm', '/'])('uses the restored session when a confirmation link returns to %s', async (path) => {
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router } = renderAuth(path)

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
  expect(fetch).toHaveBeenCalledWith('https://heard-api.example.invalid/me/profile', expect.objectContaining({
    headers: { Authorization: `Bearer ${session.access_token}` },
  }))
})

test.each([
  { path: '/auth/confirm#error=access_denied&error_code=otp_expired', existingSession: null },
  { path: '/auth/confirm?error_code=otp_expired', existingSession: session },
])('offers to resend an unusable signup confirmation link at $path', async ({ path, existingSession }) => {
  auth.getSession.mockResolvedValue({ data: { session: existingSession } })
  auth.resend.mockResolvedValue({ error: null })
  const { router, user } = renderAuth(path)

  expect(await screen.findByRole('heading', { name: 'Confirmation link unavailable' })).toBeInTheDocument()
  expect(router.state.location).toMatchObject({ pathname: '/resend-confirmation', search: '', hash: '' })
  expect(router.state.historyAction).toBe('REPLACE')
  expect(fetch).not.toHaveBeenCalled()

  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Resend confirmation email' }))

  expect(await screen.findByRole('status')).toHaveTextContent('If there’s an account waiting for confirmation')
  expect(auth.resend).toHaveBeenCalledExactlyOnceWith({
    type: 'signup', email, options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
  })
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

test.each([
  { failure: 'network failure', error: new Error('Disconnected') },
  { failure: 'provider failure', error: new AuthApiError('Mail service unavailable', 500, 'unexpected_failure') },
])('offers a retry when a password reset request has a $failure', async ({ error }) => {
  if (error instanceof AuthApiError) {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error })
  } else {
    auth.resetPasswordForEmail.mockRejectedValueOnce(error)
  }
  auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null })
  const { user } = renderAuth('/forgot-password')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again')
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))
  expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for that address')
})

test('lets the signup confirmation screen resend after the initial cooldown', async () => {
  const signUpResponse = { data: { user: session.user, session: null }, error: null }
  auth.signUp.mockResolvedValue(signUpResponse)
  auth.resend.mockResolvedValue({ error: null })
  const { user } = renderAuth()
  await enterEmail(user)
  await user.type(screen.getByLabelText('Password', { exact: true }), password)
  await user.type(screen.getByLabelText('Confirm password'), password)

  vi.useFakeTimers()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create account' })) })
  const resend = screen.getByRole('button', { name: 'Resend confirmation email' })
  expect(resend).toBeDisabled()
  expect(auth.resend).not.toHaveBeenCalled()

  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  expect(resend).toBeEnabled()
  await act(async () => { fireEvent.click(resend) })

  expect(auth.resend).toHaveBeenCalledExactlyOnceWith({
    type: 'signup', email, options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
  })
  expect(resend).toBeDisabled()
})

test.each([
  { code: 'email_not_confirmed', canResend: true },
  { code: 'invalid_credentials', canResend: false },
])('handles password sign-in errors with code $code', async ({ code, canResend }) => {
  auth.signInWithPassword.mockResolvedValue({ error: new AuthApiError('Sign in failed', 400, code) })
  const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const { user } = renderAuth('/signin')
    await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
    await user.type(screen.getByLabelText('Password', { exact: true }), password)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    if (canResend) {
      expect(await screen.findByRole('alert')).toHaveTextContent('Confirm your email before signing in.')
      await user.click(screen.getByRole('link', { name: 'Resend confirmation email' }))
      expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue(email)
      expect(screen.getByRole('button', { name: 'Resend confirmation email' })).toBeEnabled()
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent('Check your email and password')
      expect(screen.queryByRole('link', { name: 'Resend confirmation email' })).not.toBeInTheDocument()
    }
  } finally {
    logError.mockRestore()
  }
})

test.each([
  { error: null },
  { error: new AuthApiError('User not found', 404, 'user_not_found') },
  { error: new AuthApiError('Already confirmed', 422, 'user_already_exists') },
])('shows the same resend confirmation for $error', async ({ error }) => {
  auth.resend.mockResolvedValue({ error })
  const { user } = renderAuth('/resend-confirmation')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Resend confirmation email' }))

  expect(await screen.findByRole('status')).toHaveTextContent('If there’s an account waiting for confirmation')
  expect(screen.getByRole('button', { name: 'Resend confirmation email' })).toBeDisabled()
})

test.each([
  { path: '/forgot-password', sendLabel: 'Send reset link', nextLabel: 'Send another reset link', request: auth.resetPasswordForEmail },
  { path: '/resend-confirmation', sendLabel: 'Resend confirmation email', nextLabel: 'Resend confirmation email', request: auth.resend },
])('prevents duplicate requests and allows another after a minute on $path', async ({ path, sendLabel, nextLabel, request }) => {
  let sendResponse!: (response: { error: null }) => void
  request.mockReturnValueOnce(new Promise((resolve) => { sendResponse = resolve })).mockResolvedValue({ error: null })
  const { user } = renderAuth(path)
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)

  vi.useFakeTimers()
  const button = screen.getByRole('button', { name: sendLabel })
  fireEvent.click(button)
  expect(button).toBeDisabled()
  fireEvent.click(button)
  expect(request).toHaveBeenCalledOnce()

  await act(async () => sendResponse({ error: null }))
  const next = screen.getByRole('button', { name: nextLabel })
  await act(async () => { await vi.advanceTimersByTimeAsync(59_999) })
  expect(next).toBeDisabled()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(next).toBeEnabled()
  await act(async () => { fireEvent.click(next) })
  expect(request).toHaveBeenCalledTimes(2)
})

test('reports IP throttling with an email retry message', async () => {
  auth.resetPasswordForEmail.mockResolvedValue({ error: new AuthApiError('IP cooldown', 429, 'over_request_rate_limit') })
  const { user } = renderAuth('/forgot-password')
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email)
  await user.click(screen.getByRole('button', { name: 'Send reset link' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Wait a minute before trying again.')
  expect(screen.getByRole('button', { name: 'Send reset link' })).toBeDisabled()
})

test('stays on the profile if sign-out fails and replaces the route after a successful retry', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  vi.mocked(fetch).mockImplementation(async () => Response.json({ profile: { id: session.user.id }, posts: [] }))
  auth.signOut.mockResolvedValueOnce({ error: new AuthApiError('Unavailable', 503, 'unexpected_failure') })
  const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
  let finishSignOut!: (response: { error: null }) => void
  auth.signOut.mockReturnValueOnce(new Promise((resolve) => { finishSignOut = resolve }))
  try {
    const { router, user } = renderAuth('/profile')
    const signOut = await screen.findByRole('button', { name: 'Sign out' })
    await user.click(signOut)
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t sign you out.')
    expect(router.state.location.pathname).toBe('/profile')
    expect(signOut).toBeEnabled()

    await user.click(signOut)
    const pending = screen.getByRole('button', { name: 'Signing out…' })
    expect(pending).toBeDisabled()
    await user.click(pending)
    expect(auth.signOut.mock.calls).toEqual([[], []])

    await act(async () => finishSignOut({ error: null }))
    expect(await screen.findByRole('heading', { name: 'Welcome back.' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/signin')
    expect(router.state.historyAction).toBe('REPLACE')
  } finally {
    logError.mockRestore()
  }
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
