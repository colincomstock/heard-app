import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostViewerData, ProfileFull } from '@heard/types';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AppChromeProvider } from '@/context/AppChromeProvider';
import { AuthContext } from '@/context/AuthContext';
import headerStyles from '@/features/navigation/AppHeader.module.css';
import postStyles from '@/features/post/Post.module.css';
import glassStyles from '@/features/post/PostGlass.module.css';
import viewerStyles from '@/features/post/PostViewer.module.css';
import { router as appRouter } from './router';

vi.mock('@/lib/supabaseClient', () => ({ supabase: {}, createPasswordRecoveryClient: vi.fn() }));
const audio = vi.hoisted(() => ({ isMuted: false, play: vi.fn(async () => undefined), pause: vi.fn(), setMuted: vi.fn() }));
vi.mock('@/context/useAudioPlayer', () => ({ useAudioPlayer: () => audio }));

const createdAt = '2026-10-20T10:00:00Z';
const profile: ProfileFull = {
    id: 'user-id', displayName: 'Listener', handle: 'listener', pfpUrl: 'https://images.example.invalid/listener.png',
    bio: null, isPrivate: false, postCount: 3, followerCount: 0, followingCount: 0,
    createdAt, updatedAt: createdAt, topGenres: [],
};
const posts: PostViewerData[] = ['One', 'Two', 'Three'].map((title, index) => ({
    id: `00000000-0000-0000-0000-00000000000${index + 1}`, trackId: title, caption: null,
    visibility: 'public', likedByMe: true, likeCount: 1, commentCount: 0, createdAt, updatedAt: createdAt, profile,
    track: {
        id: title, title, artistName: 'Artist', artistNames: ['Artist'],
        coverUrl: `https://images.example.invalid/${title}.jpg`, album: null,
        appleBgColor: index === 2 ? '#f9b9cf' : '#27272a', appleTextColor1: '#ffffff', appleTextColor2: '#ffffff',
        appleTextColor3: '#ffffff', appleTextColor4: '#ffffff', appleMusicUrl: null, spotifyUrl: null,
        songPreviewUrl: `https://audio.example.invalid/${title}`, releaseDate: null,
        genres: [{ id: 'rock', name: 'Rock', slug: 'rock', badgeColor: '#4273aa' }],
    },
}));
const ok = async () => ({ success: true } as const);
let observers: IntersectionObserverCallback[];
const observeTarget = vi.fn<(target: Element) => void>();

beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    vi.stubEnv('VITE_API_URL', 'https://heard-api.example.invalid');
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { observers.push(callback); }
        observe = observeTarget;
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
                recoverSession: vi.fn(),
                signUpNewUser: ok, signInUser: ok, signInWithProvider: ok, signOutUser: ok,
            }}>
                <AppChromeProvider><RouterProvider router={router} /></AppChromeProvider>
            </AuthContext.Provider>
        </QueryClientProvider>,
    );
    return { router, user, client };
}

function mockPostLists(getComments?: (url: URL) => Response, getLiked?: (url: URL) => Response | Promise<Response>) {
    let saved = posts;
    const requestedPaths: string[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async input => {
        const url = new URL(String(input));
        const path = url.pathname;
        requestedPaths.push(path);
        if (path === '/me/profile') return Response.json({ profile });
        if (path === '/me') return Response.json({ profile, posts });
        if (path === '/me/liked') return getLiked?.(url) ?? Response.json({ likedPosts: saved, nextCursor: null });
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

test('Saved retains its header identity in the viewer and restores focus on close', async () => {
    const requestedPaths = mockPostLists();
    const { router, user } = renderApp('/saved');
    const openingCard = await screen.findByRole('button', { name: 'Open post: Two by Artist' });
    expect(openingCard.parentElement?.style.getPropertyValue('--glass-backdrop-image')).toContain('data:image/svg+xml');
    expect(openingCard.parentElement?.querySelector(`.${glassStyles.layeredGlass}`)).toBeInTheDocument();
    const savedList = screen.getByRole('heading', { name: "Listener's saved posts" }).parentElement?.parentElement?.parentElement;
    if (!savedList) throw new Error('Expected the Saved list to be mounted');
    const banner = screen.getByRole('banner');
    const header = within(banner);
    const savedIcon = header.getByRole('img', { name: 'App Logo' }).getAttribute('src');
    expect(banner.querySelector(`.${headerStyles.spacer}`)).toBeInTheDocument();
    savedList.scrollTop = 200;
    await user.click(openingCard);
    const viewer = await screen.findByRole('region', { name: 'Post viewer' });
    expect(viewer).toHaveClass(viewerStyles.slideIn);
    const [firstCover, selectedCover, nextCover] = within(viewer).getAllByAltText('Album cover');
    expect(firstCover).toHaveAttribute('fetchpriority', 'high');
    expect(selectedCover).toHaveAttribute('fetchpriority', 'high');
    expect(selectedCover).toHaveAttribute('decoding', 'async');
    expect(nextCover).toHaveAttribute('fetchpriority', 'high');
    expect(header.getByRole('heading', { name: 'saved' })).toBeInTheDocument();
    expect(header.getByRole('img', { name: 'App Logo' })).toHaveAttribute('src', savedIcon);
    expect(banner.querySelector(`.${headerStyles.spacer}`)).toBeInTheDocument();
    expect(header.queryByRole('button', { name: 'Copy post link' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/saved');
    expect(audio.play).toHaveBeenCalledWith(posts[1].track.songPreviewUrl, posts[1].id);
    expect(requestedPaths.filter(path => path.startsWith('/posts/'))).toEqual([]);

    const feed = within(viewer).getByRole('region', { name: 'Post feed' });
    Object.defineProperty(feed, 'clientHeight', { value: 600 });
    fireEvent.scroll(feed, { target: { scrollTop: 1200 } });
    expect(audio.play).toHaveBeenLastCalledWith(posts[2].track.songPreviewUrl, posts[2].id);
    expect(firstCover).toHaveAttribute('fetchpriority', 'low');
    expect(firstCover).not.toHaveAttribute('loading');
    expect(selectedCover).toHaveAttribute('fetchpriority', 'high');
    expect(nextCover).toHaveAttribute('fetchpriority', 'high');
    await user.click(header.getByRole('button', { name: 'Mute' }));
    expect(audio.setMuted).toHaveBeenCalledWith(true);

    let finishAnimation!: () => void;
    const finished = new Promise<void>(resolve => { finishAnimation = resolve; });
    const reverse = vi.fn();
    Object.defineProperty(viewer, 'getAnimations', { value: () => [{ reverse, finished }] });
    savedList.scrollTop = 216;
    const closeButton = header.getByRole('button', { name: 'Close post viewer' });
    await user.click(closeButton);
    await user.click(closeButton);
    expect(reverse).toHaveBeenCalledTimes(1);
    expect(viewer).toBeInTheDocument();
    expect(openingCard).not.toHaveFocus();

    await act(async () => finishAnimation());
    await waitFor(() => expect(openingCard).toHaveFocus());
    expect(header.getByRole('heading', { name: 'saved' })).toBeInTheDocument();
    expect(header.getByRole('img', { name: 'App Logo' })).toBeInTheDocument();
    expect(banner.querySelector(`.${headerStyles.spacer}`)).toBeInTheDocument();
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

test('a fast jump during the viewer entrance lands on a rendered post', async () => {
    mockPostLists();
    let finishEntrance!: () => void;
    const finished = new Promise<void>(resolve => { finishEntrance = resolve; });
    const animations = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getAnimations');
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
        configurable: true,
        value: () => [{ finished }],
    });
    try {
        const { user } = renderApp('/saved');
        await user.click(await screen.findByRole('button', { name: 'Open post: One by Artist' }));
        const viewer = within(await screen.findByRole('region', { name: 'Post viewer' }));
        const feed = viewer.getByRole('region', { name: 'Post feed' });
        const covers = viewer.getAllByAltText('Album cover');
        expect(covers).toHaveLength(3);
        expect(covers[2]).toHaveAttribute('fetchpriority', 'low');
        expect(covers[2]).not.toHaveAttribute('loading');
        expect(feed.children[0].querySelectorAll(`.${glassStyles.layeredGlass}.glass-area`)).toHaveLength(4);

        Object.defineProperty(feed, 'clientHeight', { value: 600 });
        fireEvent.scroll(feed, { target: { scrollTop: 1200 } });
        expect(viewer.getByRole('img', { name: 'Album cover' })).toBe(covers[2]);
        expect(covers[2]).toHaveAttribute('fetchpriority', 'high');
        const activeSlide = feed.children[2];
        expect(activeSlide.querySelectorAll(`.${glassStyles.layeredGlass}.glass-area-light-bg`)).toHaveLength(4);
        const frame = activeSlide.querySelector<HTMLElement>(`.${postStyles.postFrame}`);
        expect(frame?.style.getPropertyValue('--glass-backdrop-image')).toContain('data:image/svg+xml');
        const glass = activeSlide.querySelector<HTMLElement>(`.${glassStyles.layeredGlass}`);
        expect(glass?.style.getPropertyValue('--glass-backdrop-position')).not.toBe('');

        await act(async () => finishEntrance());
        expect(viewer.getAllByAltText('Album cover')).toHaveLength(3);
    } finally {
        if (animations) Object.defineProperty(HTMLElement.prototype, 'getAnimations', animations);
        else Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
    }
});

test('the viewer aligns a replacement genre pill when the number of genres stays the same', async () => {
    mockPostLists();
    const { user, client } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: Two by Artist' }));
    const viewer = within(await screen.findByRole('region', { name: 'Post viewer' }));
    const slide = within(viewer.getByRole('region', { name: 'Post feed' }).children[1] as HTMLElement);
    const oldPill = slide.getByText('Rock').parentElement;
    const updatedPost = {
        ...posts[1],
        track: { ...posts[1].track, genres: [{ id: 'jazz', name: 'Jazz', slug: 'jazz', badgeColor: '#4273aa' }] },
    };
    act(() => {
        client.setQueryData(['liked', profile.id], {
            pages: [{ likedPosts: [posts[0], updatedPost, posts[2]], nextCursor: null }],
            pageParams: [null],
        });
    });

    const newPill = (await slide.findByText('Jazz')).parentElement;
    expect(oldPill).not.toBeInTheDocument();
    expect(newPill).toHaveClass(glassStyles.layeredGlass);
    expect(newPill).toHaveStyle({ '--glass-backdrop-position': '0px 0px' });
});

test('the viewer begins loading Saved before the last slide and keeps the last loaded post visible', async () => {
    let finishPage!: (response: Response) => void;
    const nextPage = new Promise<Response>(resolve => { finishPage = resolve; });
    mockPostLists(undefined, url => url.searchParams.has('cursor')
        ? nextPage
        : Response.json({ likedPosts: posts, nextCursor: 'next' }));
    const { user } = renderApp('/saved');
    await user.click(await screen.findByRole('button', { name: 'Open post: One by Artist' }));
    const viewer = within(await screen.findByRole('region', { name: 'Post viewer' }));
    const feed = viewer.getByRole('region', { name: 'Post feed' });
    const target = feed.children[1].querySelector(`.${viewerStyles.loadMore}`);
    const observerIndex = observeTarget.mock.calls.findIndex(([element]) => element === target);
    expect(observerIndex).toBeGreaterThanOrEqual(0);

    act(() => observers[observerIndex]([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    await viewer.findByLabelText('Loading more posts');
    Object.defineProperty(feed, 'clientHeight', { value: 600 });
    fireEvent.scroll(feed, { target: { scrollTop: 1200 } });
    expect(feed.children).toHaveLength(3);
    expect(viewer.getByRole('img', { name: 'Album cover' })).toHaveAttribute('src', posts[2].track.coverUrl);

    await act(async () => finishPage(Response.json({ likedPosts: [], nextCursor: null })));
    await waitFor(() => expect(viewer.queryByLabelText('Loading more posts')).not.toBeInTheDocument());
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
    const viewer = await screen.findByRole('region', { name: 'Post viewer' });
    expect(viewer).toHaveClass(viewerStyles.slideIn);
    const feed = within(viewer).getByRole('region', { name: 'Post feed' });
    Object.defineProperty(feed, 'clientHeight', { value: 600 });
    fireEvent.scroll(feed, { target: { scrollTop: 0 } });
    expect(audio.play).toHaveBeenLastCalledWith(posts[0].track.songPreviewUrl, posts[0].id);
    expect(router.state.location.pathname).toBe(entryPath);
    const header = within(screen.getByRole('banner'));
    expect(header.getByRole('heading', { name: '@listener' })).toBeInTheDocument();
    const avatar = header.getByRole('img', { name: 'App Logo' });
    expect(avatar).toHaveAttribute('src', profile.pfpUrl);
    expect(avatar).toHaveClass(headerStyles.pfp);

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
    expect(await screen.findByRole('region', { name: 'Post viewer' })).not.toHaveClass(viewerStyles.slideIn);
    const header = within(screen.getByRole('banner'));
    expect(header.getByRole('heading', { name: 'posts' })).toBeInTheDocument();
    expect(header.queryByRole('img', { name: 'App Logo' })).not.toBeInTheDocument();
    expect(navigation.getByRole('link', { name: 'Saved', current: true })).toBeInTheDocument();

    await user.click(navigation.getByRole('link', { name: 'Discover' }));
    expect(navigation.getByRole('link', { name: 'Discover', current: 'page' })).toBeInTheDocument();
    expect(navigation.queryByRole('link', { name: 'Saved', current: true })).not.toBeInTheDocument();
});
