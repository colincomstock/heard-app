import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthApiError, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppChromeProvider } from '@/context/AppChromeProvider'
import { AuthContextProvider } from '@/context/AuthProvider'
import { router as appRouter } from './router'

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn<(
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) => { data: { subscription: { unsubscribe: () => void } } }>(),
}))

vi.mock('@/lib/supabaseClient', () => ({ supabase: { auth } }))
vi.mock('./AppShell', () => ({ default: () => <Outlet /> }))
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
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ profile: null })))
  auth.getSession.mockResolvedValue({ data: { session: null } })
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function renderSignup(path = '/signup') {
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
  const { router, user } = renderSignup()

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
  const { user } = renderSignup()
  await enterEmail(user)
  await submitPasswords(user, 'different-password')

  expect(screen.getByRole('alert')).toHaveTextContent('Passwords must match.')
  expect(screen.getByLabelText('Confirm password')).toHaveAttribute('aria-invalid', 'true')
  expect(auth.signUp).not.toHaveBeenCalled()
})

test('lets the user edit their email before submitting', async () => {
  auth.signUp.mockResolvedValue({ data: { user: session.user, session: null }, error: null })
  const { user } = renderSignup()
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
  const { router, user } = renderSignup()
  await enterEmail(user)
  await submitPasswords(user)

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
})

test('uses the restored session when a confirmation link returns to Heard', async () => {
  auth.getSession.mockResolvedValue({ data: { session } })
  const { router } = renderSignup('/')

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
    const { user } = renderSignup()
    await enterEmail(user)
    await submitPasswords(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many confirmation emails')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
  } finally {
    logError.mockRestore()
  }
})
