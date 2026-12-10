import { afterEach, expect, test, vi } from 'vitest'
import app from '../index'
import type { Bindings } from '../types/bindings'

const path = '/me/avatar'
const tester = 'fb21134a-2e0c-46cf-85b0-c2b332922abd'
const otherUser = '39cc57a5-32a3-4dbf-833f-8a021d734b84'
const origin = 'http://localhost:5173'
const avatarBase = 'https://heard-api.example.invalid'
const avatarPath = `/avatars/${tester}.png`
const avatarUrl = avatarBase + avatarPath
const png = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX6cAAAAASUVORK5CYII='),
  (value) => value.charCodeAt(0),
)

function setup() {
  const objects = new Map<string, ArrayBuffer>()
  const profile: { id: string, handle: string, displayName: string, pfpUrl: string | null, bio: null } = {
    id: tester, handle: 'tester', displayName: 'Tester', pfpUrl: null, bio: null,
  }
  const get = vi.fn(async (key: string) => {
    const object = objects.get(key)
    return object ? { body: new Blob([object]).stream() } : null
  })
  const put = vi.fn(async (key: string, image: ArrayBuffer) => { objects.set(key, image) })
  const limit = vi.fn<NonNullable<Bindings['AVATAR_UPLOAD_RATE_LIMITER']>['limit']>().mockResolvedValue({ success: true })
  const env: Bindings = {
    PFPS: { get, put },
    AVATAR_UPLOAD_MODE: 'allowlist',
    AVATAR_UPLOAD_USER_IDS: tester,
    AVATAR_UPLOAD_RATE_LIMITER: { limit },
    AVATAR_PUBLIC_BASE_URL: avatarBase,
    CORS_ALLOWED_ORIGINS: origin,
    VITE_SUPABASE_URL: 'https://supabase.example.invalid',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    APPLE_MUSIC_TEAM_ID: '',
    APPLE_MUSIC_KEY_ID: '',
    APPLE_MUSIC_PRIVATE_KEY: '',
    SPOTIFY_CLIENT_ID: '',
    SPOTIFY_CLIENT_SECRET: '',
  }
  const save = vi.fn((url: string) => {
    expect(objects.has(`avatars/${tester}.png`)).toBe(true)
    profile.pfpUrl = url
    return Response.json(profile)
  })
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const auth = new Headers(init?.headers).get('authorization')
    if (url.pathname === '/auth/v1/user') {
      return Response.json({ id: auth === 'Bearer other-token' ? otherUser : tester })
    }
    expect(auth).toMatch(/^Bearer tester-/)
    expect(url.pathname).toBe('/rest/v1/profile')
    expect(url.searchParams.get('id')).toBe(`eq.${tester}`)
    if (init?.method !== 'PATCH') return Response.json([profile])
    const update = JSON.parse(String(init.body))
    expect(update).toEqual({ pfp_url: avatarUrl })
    return save(update.pfp_url)
  }))
  return { env, get, put, limit, objects, profile, save }
}

afterEach(() => vi.unstubAllGlobals())

const upload = (env: Bindings, image = png) => app.request(path, {
  method: 'PUT',
  headers: { Authorization: 'Bearer tester-token', 'Content-Type': 'image/png' },
  body: image.slice().buffer,
}, env)

test('requires sign-in and denies uploads outside the hosted allowlist', async () => {
  const { env, put, limit } = setup()
  expect((await app.request(path, { method: 'PUT' }, env)).status).toBe(401)
  expect((await upload({ ...env, AVATAR_UPLOAD_USER_IDS: otherUser })).status).toBe(403)
  expect((await upload({ ...env, AVATAR_UPLOAD_MODE: undefined })).status).toBe(404)
  expect(put).not.toHaveBeenCalled()
  expect(limit).not.toHaveBeenCalled()
})

test('rate-limits uploads and refuses to save a URL without a configured HTTPS origin', async () => {
  const { env, limit, put, save } = setup()
  limit.mockResolvedValueOnce({ success: false })
  const response = await upload(env)
  expect(response.status).toBe(429)
  expect(response.headers.get('Retry-After')).toBe('60')
  expect(limit).toHaveBeenCalledWith({ key: `upload:${tester}` })
  expect((await upload({ ...env, AVATAR_PUBLIC_BASE_URL: 'http://localhost:8787' })).status).toBe(503)
  expect(put).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
})

test('writes to R2 before setting the profile URL, and serves the photo after a fresh sign-in', async () => {
  const { env, objects, save } = setup()
  const uploaded = await upload(env)
  expect(uploaded.status).toBe(200)
  expect(await uploaded.json()).toMatchObject({ profile: { id: tester, pfpUrl: avatarUrl } })
  expect(save).toHaveBeenCalledExactlyOnceWith(avatarUrl)

  const reloaded = await app.request('/me/profile', { headers: { Authorization: 'Bearer tester-new-session' } }, env)
  expect(await reloaded.json()).toMatchObject({ profile: { pfpUrl: avatarUrl } })
  const preview = await app.request(avatarPath, undefined, env)
  expect(preview.status).toBe(200)
  expect(preview.headers.get('Content-Type')).toBe('image/png')
  expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png)

  const replacement = await upload(env)
  expect(replacement.status).toBe(200)
  expect(objects.size).toBe(1)
  expect(save).toHaveBeenCalledTimes(1)
})

test('preserves the previous reference when R2 cannot store the photo', async () => {
  const { env, put, profile, save } = setup()
  profile.pfpUrl = 'https://example.invalid/old.png'
  put.mockRejectedValueOnce(new Error('R2 unavailable'))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    expect((await upload(env)).status).toBe(500)
    expect(save).not.toHaveBeenCalled()
    expect(profile.pfpUrl).toBe('https://example.invalid/old.png')
  } finally {
    log.mockRestore()
  }
})

test('rejects an oversized PNG canvas before writing it', async () => {
  const { env, put } = setup()
  const large = png.slice()
  const header = new DataView(large.buffer)
  header.setUint32(16, 1024)
  header.setUint32(20, 1024)
  expect((await upload(env, large)).status).toBe(422)
  expect(put).not.toHaveBeenCalled()
})

test('only sends hosted CORS headers for configured origins', async () => {
  const { env } = setup()
  for (const requestOrigin of [origin, 'https://unlisted.example']) {
    const response = await app.request(path, { method: 'OPTIONS', headers: { Origin: requestOrigin } }, env)
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(requestOrigin === origin ? origin : null)
  }
})
