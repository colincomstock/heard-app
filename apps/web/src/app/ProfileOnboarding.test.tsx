import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppChromeProvider } from '@/context/AppChromeProvider'
import { AuthContext, type AuthContextType } from '@/context/AuthContext'
import { router as appRouter } from './router'

vi.mock('@/lib/supabaseClient', () => ({ supabase: {}, createPasswordRecoveryClient: vi.fn() }))
vi.mock('./AppShell', () => ({ default: () => <Outlet /> }))
vi.mock('../pages/queue/QueueFeed', () => ({ default: () => <h1>Queue</h1> }))
vi.mock('../pages/auth/AuthBackground', () => ({ default: () => null }))
vi.mock('../pages/auth/AvatarPicker', () => ({
  default: ({ onCropChange }: { onCropChange: (crop: Blob) => void }) => (
    <button type="button" onClick={() => onCropChange(new Blob(['crop'], { type: 'image/png' }))}>
      Save crop
    </button>
  ),
}))

const apiOrigin = 'https://heard-api.example.invalid'
const profileUrl = `${apiOrigin}/me/profile`
const profile = {
  id: 'user-1',
  handle: 'music_fan',
  displayName: 'Music Fan',
  pfpUrl: null,
  bio: null,
}
const session: NonNullable<AuthContextType['session']> = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: { id: profile.id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
}

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', apiOrigin)
  vi.stubEnv('VITE_AVATAR_UPLOADS_ENABLED', undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function mockRequests(...responses: (Response | Promise<Response>)[]) {
  const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected request'))
  for (const response of responses) fetchMock.mockImplementationOnce(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderOnboarding(path = '/', isAuthenticated = true) {
  const router = createMemoryRouter(appRouter.routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const auth: AuthContextType = {
    session: isAuthenticated ? session : null,
    accessToken: isAuthenticated ? session.access_token : null,
    userId: isAuthenticated ? session.user.id : null,
    isAuthLoading: false,
    isAuthenticated,
    recoverSession: vi.fn(),
    signInUser: vi.fn(),
    signInWithProvider: vi.fn(),
    signUpNewUser: vi.fn(),
    signOutUser: vi.fn(),
  }

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <AppChromeProvider>
          <RouterProvider router={router} />
        </AppChromeProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )

  return { router, user: userEvent.setup(), unmount: view.unmount }
}

test('sends a signed-out visitor to sign in without looking up a profile', async () => {
  const fetchMock = mockRequests()
  const { router } = renderOnboarding('/profile/setup', false)

  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/signin')
  expect(fetchMock).not.toHaveBeenCalled()
})

test('shows the spinner at the requested URL until a missing profile is confirmed', async () => {
  let finishLookup!: (response: Response) => void
  const lookup = new Promise<Response>((resolve) => {
    finishLookup = resolve
  })
  mockRequests(lookup)
  const { router } = renderOnboarding('/discover')

  expect(screen.getByRole('status', { name: 'Checking your profile' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/discover')
  expect(screen.queryByText('Discover Page')).not.toBeInTheDocument()

  finishLookup(Response.json({ profile: null }))

  expect(await screen.findByRole('heading', { name: 'Set up your profile.' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/profile/setup')
  expect(screen.queryByRole('status', { name: 'Checking your profile' })).not.toBeInTheDocument()
})

test('redirects someone with an existing profile from setup to Queue', async () => {
  mockRequests(Response.json({ profile }))
  const { router } = renderOnboarding('/profile/setup')

  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
  expect(screen.queryByRole('textbox', { name: 'Handle' })).not.toBeInTheDocument()
})

test('lets the user retry a failed profile lookup', async () => {
  const fetchMock = mockRequests(Response.json({ error: 'Unavailable' }, { status: 500 }), Response.json({ profile }))
  const { router, user } = renderOnboarding()

  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load your profile.')
  expect(router.state.location.pathname).toBe('/')
  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('shows a taken handle as a field error and keeps the entered values', async () => {
  mockRequests(
    Response.json({ profile: null }),
    Response.json({ code: 'HANDLE_TAKEN', error: 'That handle is already taken.' }, { status: 409 }),
  )
  const { router, user } = renderOnboarding()
  const handleInput = await screen.findByRole('textbox', { name: 'Handle' })

  await user.type(handleInput, profile.handle)
  await user.type(screen.getByRole('textbox', { name: 'Display name' }), profile.displayName)
  await user.click(screen.getByRole('button', { name: 'Create profile' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('That handle is already taken.')
  expect(handleInput).toHaveAccessibleDescription(/That handle is already taken/)
  expect(handleInput).toHaveAttribute('aria-invalid', 'true')
  expect(handleInput).toHaveValue(profile.handle)
  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveValue(profile.displayName)
  expect(router.state.location.pathname).toBe('/profile/setup')

  await user.type(handleInput, '2')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('offers optional details after creating a profile and skips setup on return', async () => {
  vi.stubEnv('VITE_AVATAR_UPLOADS_ENABLED', 'true')
  const fetchMock = mockRequests(
    Response.json({ profile: null }),
    Response.json({ profile }, { status: 201 }),
    Response.json({ profile }),
  )
  const { router, user, unmount } = renderOnboarding()

  await user.type(await screen.findByRole('textbox', { name: 'Handle' }), profile.handle)
  await user.type(screen.getByRole('textbox', { name: 'Display name' }), profile.displayName)
  await user.click(screen.getByRole('button', { name: 'Create profile' }))

  expect(await screen.findByRole('heading', { name: 'Add to your profile' })).toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: 'Save crop' }))
  await user.click(screen.getByRole('link', { name: 'Skip' }))
  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(fetchMock).toHaveBeenNthCalledWith(2, profileUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ handle: profile.handle, displayName: profile.displayName }),
  })

  unmount()
  renderOnboarding()

  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Handle' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(3)
})

test('saves the optional bio before opening Queue', async () => {
  const bio = 'Always looking for new music.'
  const fetchMock = mockRequests(
    Response.json({ profile: null }),
    Response.json({ profile }, { status: 201 }),
    Response.json({ profile: { ...profile, bio } }),
  )
  const { user } = renderOnboarding()

  await user.type(await screen.findByRole('textbox', { name: 'Handle' }), profile.handle)
  await user.type(screen.getByRole('textbox', { name: 'Display name' }), profile.displayName)
  await user.click(screen.getByRole('button', { name: 'Create profile' }))
  await user.type(await screen.findByRole('textbox', { name: 'Bio' }), bio)
  expect(screen.queryByText('Loading photo picker…')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save crop' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Continue' }))

  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenNthCalledWith(3, profileUrl, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ bio }),
  })
})

test('uploads a selected crop only when continuing and can retry a failed save', async () => {
  vi.stubEnv('VITE_AVATAR_UPLOADS_ENABLED', 'true')
  const fetchMock = mockRequests(
    Response.json({ profile: null }),
    Response.json({ profile }, { status: 201 }),
    Response.json({ error: 'Could not save your photo.' }, { status: 500 }),
    Response.json({ profile: { ...profile, pfpUrl: `${apiOrigin}/avatars/${profile.id}.png` } }),
  )
  const { user } = renderOnboarding()

  await user.type(await screen.findByRole('textbox', { name: 'Handle' }), profile.handle)
  await user.type(screen.getByRole('textbox', { name: 'Display name' }), profile.displayName)
  await user.click(screen.getByRole('button', { name: 'Create profile' }))
  await user.click(await screen.findByRole('button', { name: 'Save crop' }))
  expect(fetchMock).toHaveBeenCalledTimes(2)

  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your photo.')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenNthCalledWith(4, `${apiOrigin}/me/avatar`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'image/png' },
    body: expect.any(Blob),
  })
})
