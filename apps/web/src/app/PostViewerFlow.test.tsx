import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostViewerData, ProfileFull } from '@heard/types';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AppChromeProvider } from '@/context/AppChromeProvider';
import { AuthContext } from '@/context/AuthContext';
import { router as appRouter } from './router';

vi.mock('@/lib/supabaseClient', () => ({ supabase: {}, createPasswordRecoveryClient: vi.fn() }));
const audio = vi.hoisted(() => ({ isMuted: false, play: vi.fn(async () => undefined), pause: vi.fn(), setMuted: vi.fn() }));
vi.mock('@/context/useAudioPlayer', () => ({ useAudioPlayer: () => audio }));

const createdAt = '2026-10-20T10:00:00Z';
const profile: ProfileFull = {
    id: 'user-id', displayName: 'Listener', handle: 'listener', pfpUrl: '',
    bio: null, isPrivate: false, postCount: 3, followerCount: 0, followingCount: 0,
    createdAt, updatedAt: createdAt, topGenres: [],
};
const posts: PostViewerData[] = ['One', 'Two', 'Three'].map((title, index) => ({
    id: `00000000-0000-0000-0000-00000000000${index + 1}`, trackId: title, caption: null,
    visibility: 'public', likedByMe: true, likeCount: 1, commentCount: 0, createdAt, updatedAt: createdAt, profile,
    track: {
        id: title, title, artistName: 'Artist', artistNames: ['Artist'], coverUrl: null, album: null,
        appleBgColor: '#27272a', appleTextColor1: '#ffffff', appleTextColor2: '#ffffff',
        appleTextColor3: '#ffffff', appleTextColor4: '#ffffff', appleMusicUrl: null, spotifyUrl: null,
        songPreviewUrl: `https://audio.example.invalid/${title}`, releaseDate: null, genres: [],
    },
}));
const ok = async () => ({ success: true } as const);
let observers: IntersectionObserverCallback[];

beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    vi.stubEnv('VITE_API_URL', 'https://heard-api.example.invalid');
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { observers.push(callback); }
        observe() {}
        disconnect() {}
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

function renderApp(path: string) {
    const router = createMemoryRouter(appRouter.routes, { initialEntries: [path] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
        <QueryClientProvider client={client}>
            <AuthContext.Provider value={{
                session: null, accessToken: 'test-session', userId: profile.id,
                isAuthLoading: false, isAuthenticated: true,
                signUpNewUser: ok, signInUser: ok, signInWithProvider: ok, signOutUser: ok,
            }}>
                <AppChromeProvider><RouterProvider router={router} /></AppChromeProvider>
            </AuthContext.Provider>
        </QueryClientProvider>,
    );
    return { router, user };
}

function mockPostLists(getComments?: (url: URL) => Response) {
    let saved = posts;
    const requestedPaths: string[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async input => {
        const url = new URL(String(input));
        const path = url.pathname;
        requestedPaths.push(path);
        if (path === '/me/profile') return Response.json({ profile });
        if (path === '/me') return Response.json({ profile, posts });
        if (path === '/me/liked') return Response.json({ likedPosts: saved, nextCursor: null });
        if (path === `/posts/${posts[1].id}`) return Response.json({ post: posts[1] });
        if (path === `/posts/${posts[1].id}/unlike`) {
            saved = saved.filter(post => post.id !== posts[1].id);
            return Response.json({});
        }
        if (path === `/posts/${posts[1].id}/comments`) return getComments?.(url) ?? Response.json({ comments: [], nextCursor: null });
        throw new Error(`Unexpected API request ${path}`);
    }));
    return requestedPaths;
}

test('Saved opens at the selected post, copies the visible post and restores focus on close', async () => {
    const requestedPaths = mockPostLists();
    const { router, user } = renderApp('/saved');
    const openingCard = await screen.findByRole('button', { name: 'Open post: Two by Artist' });
    const savedList = screen.getByRole('heading', { name: "Listener's saved posts" }).parentElement?.parentElement?.parentElement;
    if (!savedList) throw new Error('Expected the Saved list to be mounted');
    savedList.scrollTop = 200;
    await user.click(openingCard);
    const viewer = await screen.findByRole('region', { name: 'Post viewer' });
    const header = within(screen.getByRole('banner'));
    expect(router.state.location.pathname).toBe('/saved');
    expect(audio.play).toHaveBeenCalledWith(posts[1].track.songPreviewUrl, posts[1].id);
    expect(requestedPaths.filter(path => path.startsWith('/posts/'))).toEqual([]);

    const feed = within(viewer).getByRole('region', { name: 'Post feed' });
    Object.defineProperty(feed, 'clientHeight', { value: 600 });
    fireEvent.scroll(feed, { target: { scrollTop: 1200 } });
    expect(audio.play).toHaveBeenLastCalledWith(posts[2].track.songPreviewUrl, posts[2].id);
    await user.click(header.getByRole('button', { name: 'Mute' }));
    expect(audio.setMuted).toHaveBeenCalledWith(true);
    await user.click(header.getByRole('button', { name: 'Copy post link' }));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/post/${posts[2].id}`);

    savedList.scrollTop = 216;
    await user.click(header.getByRole('button', { name: 'Close post viewer' }));
    await waitFor(() => expect(openingCard).toHaveFocus());
    expect(header.getByRole('heading', { name: 'saved' })).toBeInTheDocument();
    expect(savedList.scrollTop).toBe(200);
    expect(audio.pause).toHaveBeenLastCalledWith(posts[2].id);
    expect(requestedPaths.filter(path => path.startsWith('/posts/'))).toEqual([]);
});

test('the viewer loads comments only on open even when the post has a count of zero', async () => {
    const paths = mockPostLists();
    const { user } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: Two by Artist' }));
    const viewer = await screen.findByRole('region', { name: 'Post viewer' });
    expect(paths).not.toContain(`/posts/${posts[1].id}/comments`);
    await user.click(within(viewer).getByRole('button', { name: 'Open comments' }));
    expect(await screen.findByText('be the first to share your thoughts.')).toBeInTheDocument();
    expect(paths.filter(path => path.endsWith('/comments'))).toEqual([`/posts/${posts[1].id}/comments`]);
    expect(screen.getByRole('dialog', { name: 'Comments' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
});

test('a failed comment page waits for manual retry while keeping loaded comments', async () => {
    let nextPageAttempts = 0;
    const comment = { id: 'first', body: 'First comment', profile, likeCount: 0, likedByMe: false, createdAt };
    mockPostLists(url => {
        if (!url.searchParams.has('cursor')) return Response.json({ comments: [comment], nextCursor: 'next' });
        nextPageAttempts += 1;
        if (nextPageAttempts === 1) return new Response(null, { status: 500 });
        return Response.json({ comments: [{ ...comment, id: 'second', body: 'Second comment' }], nextCursor: null });
    });
    const { user } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: Two by Artist' }));
    await user.click(await screen.findByRole('button', { name: 'Open comments' }));
    await screen.findByText('First comment');
    await waitFor(() => expect(observers).toHaveLength(1));
    act(() => observers[0]([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));

    const retry = await screen.findByRole('button', { name: 'Retry loading more' });
    expect(screen.getByText('First comment')).toBeInTheDocument();
    expect(observers).toHaveLength(1);
    expect(nextPageAttempts).toBe(1);
    retry.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Second comment')).toBeInTheDocument();
});

test('Saved replaces an unliked card with the next post', async () => {
    mockPostLists();
    const { router, user } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: Two by Artist' }));
    const viewer = await screen.findByRole('region', { name: 'Post viewer' });
    await user.click(within(viewer).getByRole('button', { name: 'Unlike post' }));
    await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith(posts[2].track.songPreviewUrl, posts[2].id));
    expect(router.state.location.pathname).toBe('/saved');
});

test('Profile keeps the entry URL on scroll and restores the mounted list on Back', async () => {
    const paths = mockPostLists();
    const { router, user } = renderApp('/profile');
    const openingCard = await screen.findByRole('button', { name: 'Open post: Two by Artist' });
    await user.click(openingCard);
    const entryPath = `/profile/post/${posts[1].id}`;
    expect(router.state.location.pathname).toBe(entryPath);
    const feed = await screen.findByRole('region', { name: 'Post feed' });
    Object.defineProperty(feed, 'clientHeight', { value: 600 });
    fireEvent.scroll(feed, { target: { scrollTop: 0 } });
    expect(audio.play).toHaveBeenLastCalledWith(posts[0].track.songPreviewUrl, posts[0].id);
    expect(router.state.location.pathname).toBe(entryPath);

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/profile');
    await waitFor(() => expect(openingCard).toHaveFocus());
    expect(screen.queryByRole('region', { name: 'Post viewer' })).not.toBeInTheDocument();
    expect(paths.filter(path => path.startsWith('/posts/'))).toEqual([]);
});

test('the current bottom tab exits its viewer without reopening it on history Back', async () => {
    mockPostLists();
    const { router, user } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: Two by Artist' }));
    expect(await screen.findByRole('region', { name: 'Post viewer' })).toBeInTheDocument();
    const navigation = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    await user.click(navigation.getByRole('link', { name: 'Saved' }));
    expect(screen.queryByRole('region', { name: 'Post viewer' })).not.toBeInTheDocument();

    await act(() => router.navigate(-1));
    expect(screen.queryByRole('region', { name: 'Post viewer' })).not.toBeInTheDocument();
});

test('bottom navigation keeps the last tab selected on standalone posts', async () => {
    mockPostLists();
    const { router, user } = renderApp('/saved');
    const navigation = within(await screen.findByRole('navigation', { name: 'Main navigation' }));
    expect(navigation.getByRole('link', { name: 'Saved', current: 'page' })).toBeInTheDocument();

    await act(() => router.navigate(`/post/${posts[1].id}`));
    await screen.findByRole('region', { name: 'Post viewer' });
    expect(navigation.getByRole('link', { name: 'Saved', current: true })).toBeInTheDocument();

    await user.click(navigation.getByRole('link', { name: 'Discover' }));
    expect(navigation.getByRole('link', { name: 'Discover', current: 'page' })).toBeInTheDocument();
    expect(navigation.queryByRole('link', { name: 'Saved', current: true })).not.toBeInTheDocument();
});
