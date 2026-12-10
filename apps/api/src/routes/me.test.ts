import { afterEach, expect, test, vi } from 'vitest'
import app from '../index'
import type { Bindings } from '../types/bindings'

const profilePath = '/me/profile'
const sessionUserId = 'fb21134a-2e0c-46cf-85b0-c2b332922abd'
const accessToken = 'test-access-token'
const profile = { id: sessionUserId, handle: 'music_fan', displayName: 'Music Fan', pfpUrl: null, bio: null }
const bindings: Bindings = {
  VITE_SUPABASE_URL: 'https://heard-supabase.example.invalid',
  VITE_SUPABASE_ANON_KEY: 'test-anon-key',
  PFPS: { get: async () => null, put: async () => undefined },
  APPLE_MUSIC_TEAM_ID: '',
  APPLE_MUSIC_KEY_ID: '',
  APPLE_MUSIC_PRIVATE_KEY: '',
  SPOTIFY_CLIENT_ID: '',
  SPOTIFY_CLIENT_SECRET: '',
}

afterEach(() => vi.unstubAllGlobals())

function mockSupabase(...profileResponses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    expect(url.origin).toBe(bindings.VITE_SUPABASE_URL)
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${accessToken}`)

    if (url.pathname === '/auth/v1/user') return Response.json({ id: sessionUserId })

    expect(url.pathname).toBe('/rest/v1/profile')
    if (init?.method === 'GET') expect(url.searchParams.get('id')).toBe(`eq.${sessionUserId}`)

    const response = profileResponses.shift()
    if (!response) throw new Error('Unexpected request to the profile table')
    return response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function submitProfile(body: unknown) {
  return app.request(profilePath, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, bindings)
}

test.each([
  { origin: 'http://localhost:5173', vars: { HEARD_LOCAL_DEV: 'true' }, allowed: true },
  { origin: 'https://heard.example.invalid', vars: { CORS_ALLOWED_ORIGINS: 'https://heard.example.invalid' }, allowed: true },
  { origin: 'https://other.example.invalid', vars: { CORS_ALLOWED_ORIGINS: 'https://heard.example.invalid' }, allowed: false },
])('handles the profile preflight from $origin', async ({ origin, vars, allowed }) => {
  const response = await app.request(profilePath, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization',
    },
  }, { ...bindings, ...vars })

  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(allowed ? origin : null)
  expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
})

test.each(['GET', 'POST', 'PATCH'])('%s /me/profile requires an authenticated session', async (method) => {
  const fetchMock = mockSupabase()
  const response = await app.request(profilePath, { method }, bindings)

  expect(response.status).toBe(401)
  expect(fetchMock).not.toHaveBeenCalled()
})

test('limits a bio update to the authenticated account and writable field', async () => {
  const fetchMock = mockSupabase(Response.json({ ...profile, bio: 'A bio.' }))
  const response = await app.request(profilePath, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'another-user', bio: ' A bio. ', pfpUrl: 'https://example.invalid/photo.png' }),
  }, bindings)

  expect(response.status).toBe(200)
  const [url, update] = fetchMock.mock.calls[1]
  expect(new URL(url instanceof Request ? url.url : url).searchParams.get('id')).toBe(`eq.${sessionUserId}`)
  expect(update?.method).toBe('PATCH')
  expect(JSON.parse(String(update?.body))).toEqual({ bio: 'A bio.' })
})

test('returns a null profile for an authenticated user who still needs setup', async () => {
  const fetchMock = mockSupabase(Response.json([]))
  const response = await app.request(profilePath, { headers: { Authorization: `Bearer ${accessToken}` } }, bindings)

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ profile: null })
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test.each([
  { handle: 'has spaces', displayName: 'Music Fan' },
  { handle: 'music_fan', displayName: '   ' },
])('rejects invalid profile input before attempting an insert', async (input) => {
  const fetchMock = mockSupabase()
  const response = await submitProfile(input)

  expect(response.status).toBe(400)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('creates the profile for the verified user and returns it on an identical retry', async () => {
  const fetchMock = mockSupabase(
    Response.json(profile, { status: 201 }),
    Response.json({ code: '23505' }, { status: 409 }),
    Response.json([profile]),
  )
  const input = { id: 'untrusted-id', handle: '  Music_Fan ', displayName: ' Music Fan ' }

  const created = await submitProfile(input)
  expect(created.status).toBe(201)
  expect(await created.json()).toEqual({ profile })
  const insert = fetchMock.mock.calls[1][1]
  expect(insert?.method).toBe('POST')
  expect(JSON.parse(String(insert?.body))).toEqual({ id: sessionUserId, handle: profile.handle, display_name: profile.displayName })

  const retried = await submitProfile(input)
  expect(retried.status).toBe(200)
  expect(await retried.json()).toEqual({ profile })
})

test.each([
  { existingProfiles: [], code: 'HANDLE_TAKEN' },
  { existingProfiles: [{ ...profile, handle: 'already_created' }], code: 'PROFILE_EXISTS' },
])('returns $code when profile creation hits a uniqueness conflict', async ({ existingProfiles, code }) => {
  mockSupabase(Response.json({ code: '23505' }, { status: 409 }), Response.json(existingProfiles))

  const response = await submitProfile({ handle: profile.handle, displayName: profile.displayName })

  expect(response.status).toBe(409)
  expect(await response.json()).toMatchObject({ code })
})
