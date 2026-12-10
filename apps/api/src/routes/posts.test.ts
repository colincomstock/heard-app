import { afterEach, expect, test, vi } from 'vitest';
import app from '../index';
import type { Bindings } from '../types/bindings';

const userId = 'fb21134a-2e0c-46cf-85b0-c2b332922abd';
const postId = 'eb21134a-2e0c-46cf-85b0-c2b332922abd';
const commentId = 'db21134a-2e0c-46cf-85b0-c2b332922abd';
const timestamp = '2026-11-01T10:00:00.123456+00:00';
const postPath = `/posts/${postId}`;
const headers = { Authorization: 'Bearer test-session' };
const bindings: Bindings = {
    VITE_SUPABASE_URL: 'https://heard-supabase.example.invalid',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    PFPS: { get: async () => null, put: async () => undefined },
    APPLE_MUSIC_TEAM_ID: '',
    APPLE_MUSIC_KEY_ID: '',
    APPLE_MUSIC_PRIVATE_KEY: '',
    SPOTIFY_CLIENT_ID: '',
    SPOTIFY_CLIENT_SECRET: '',
};
const profile = { id: userId, handle: 'listener', display_name: 'Listener', pfp_url: null };
const post = {
    id: postId, track_id: 'track', caption: 'A recommendation', visibility: 'public',
    like_count: 3, comment_count: 1, created_at: timestamp, updated_at: timestamp, profile,
    track: {
        id: 'track', title: 'Song', artist_name: 'An artist', artist_names: null, track_genre: [],
        album: null, release_date: null, song_preview_url: null, cover_url: null,
        spotify_url: null, apple_music_url: null, apple_bg_color: null,
        apple_text_color_1: null, apple_text_color_2: null, apple_text_color_3: null, apple_text_color_4: null,
        cover_color_vibrant: null, cover_color_dark_vibrant: null, cover_color_dark_contrast: null,
    },
};

function mockSupabase(handle: (url: URL) => Response) {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        expect(url.origin).toBe(bindings.VITE_SUPABASE_URL);
        expect(new Headers(init?.headers).get('authorization')).toBe(headers.Authorization);
        if (url.pathname === '/auth/v1/user') return Response.json({ id: userId });
        return handle(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

test.each([postPath, `${postPath}/comments`])('requires sign-in for %s', async path => {
    const fetchMock = mockSupabase(() => { throw new Error('Unexpected request'); });
    const response = await app.request(path, {}, bindings);
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
});

test.each([postPath, `${postPath}/comments`])('returns the same unavailable response from %s', async path => {
    const fetchMock = mockSupabase(url => {
        expect(url.pathname).toBe('/rest/v1/post');
        expect(url.searchParams.get('id')).toBe(`eq.${postId}`);
        expect(url.searchParams.get('visibility')).toBe('eq.public');
        return Response.json([]);
    });
    const response = await app.request(path, { headers }, bindings);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Post not found' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('returns viewer-ready data and the current viewer’s like for a readable post', async () => {
    mockSupabase(url => {
        if (url.pathname === '/rest/v1/post') {
            expect(url.searchParams.get('visibility')).toBe('eq.public');
            return Response.json([post]);
        }
        expect(url.pathname).toBe('/rest/v1/post_like');
        expect(url.searchParams.get('user_id')).toBe(`eq.${userId}`);
        return Response.json([{ post_id: postId }]);
    });
    const response = await app.request(postPath, { headers }, bindings);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toMatchObject({ post: {
        id: postId, trackId: 'track', likedByMe: true, commentCount: 1,
        track: { title: 'Song', songPreviewUrl: null, genres: [] },
    } });
});

test('filters Saved to readable posts in the viewer’s collection before applying pagination', async () => {
    mockSupabase(url => {
        expect(url.pathname).toBe('/rest/v1/post_like');
        expect(url.searchParams.get('select')).toContain('post!inner(');
        expect(url.searchParams.get('post.visibility')).toBe('eq.public');
        expect(url.searchParams.get('user_id')).toBe(`eq.${userId}`);
        expect(url.searchParams.get('limit')).toBe('2');
        return Response.json([{ created_at: timestamp, post }]);
    });
    const response = await app.request('/me/liked?limit=1', { headers }, bindings);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
        likedPosts: [{ id: postId, likedByMe: true, track: { releaseDate: null } }],
        nextCursor: null,
    });
});

test('reads the next page of comments with a visibility filter and the current viewer’s likes', async () => {
    mockSupabase(url => {
        if (url.pathname === '/rest/v1/post') return Response.json([{ id: postId }]);
        if (url.pathname === '/rest/v1/post_comment') {
            expect(url.searchParams.get('post.visibility')).toBe('eq.public');
            expect(url.searchParams.get('post_id')).toBe(`eq.${postId}`);
            expect(url.searchParams.get('or')).toContain(timestamp);
            expect(url.searchParams.get('order')).toBe('like_count.desc,created_at.desc,id.desc');
            return Response.json([{
                id: commentId, body: 'Nice song', profile, user_id: userId, like_count: 0,
                created_at: timestamp, updated_at: timestamp,
            }]);
        }
        expect(url.pathname).toBe('/rest/v1/comment_like');
        expect(url.searchParams.get('user_id')).toBe(`eq.${userId}`);
        return Response.json([{ comment_id: commentId }]);
    });
    const query = new URLSearchParams({ cursor: JSON.stringify({ likeCount: 1, createdAt: timestamp, id: commentId }) });
    const response = await app.request(`${postPath}/comments?${query}`, { headers }, bindings);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ comments: [{ id: commentId, likedByMe: true }], nextCursor: null });
});

test('Queue keeps the post counts without querying comment data', async () => {
    mockSupabase(url => {
        if (url.pathname === '/rest/v1/post') {
            expect(url.searchParams.get('select')).not.toContain('post_comment');
            return Response.json([post]);
        }
        expect(url.pathname).toBe('/rest/v1/post_like');
        return Response.json([]);
    });
    const response = await app.request('/queue', { headers }, bindings);
    expect(response.status).toBe(200);
    const { posts } = await response.json();
    expect(posts[0]).toMatchObject({ id: postId, commentCount: 1 });
    expect(posts[0]).not.toHaveProperty('comments');
});
