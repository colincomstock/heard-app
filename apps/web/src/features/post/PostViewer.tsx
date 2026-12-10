import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Link2, Volume2, VolumeX } from 'lucide-react';
import type { PostViewerData } from '@heard/types';
import { Spinner } from '@/components/ui/spinner';
import { useAudioPlayer } from '@/context/useAudioPlayer';
import { useAppChrome } from '@/context/useAppChrome';
import Post from './Post';
import styles from './PostViewer.module.css';

type PostViewerProps = {
    posts: PostViewerData[];
    initialPostId: string;
    onClose: () => void;
    returnFocus?: () => HTMLElement | null;
    pagination?: {
        hasNextPage: boolean;
        isFetching: boolean;
        hasError: boolean;
        loadMore: () => void;
    };
};

export default function PostViewer({ posts, initialPostId, onClose, returnFocus, pagination }: PostViewerProps) {
    const [position, setPosition] = useState(() => ({
        id: initialPostId,
        index: Math.max(0, posts.findIndex(post => post.id === initialPostId)),
    }));
    const [share, setShare] = useState<{ id: string; copied: boolean }>();
    const feedRef = useRef<HTMLDivElement>(null);
    const lastSlideRef = useRef<HTMLDivElement>(null);
    const aligned = useRef(false);
    const { isMuted, setMuted, play, pause } = useAudioPlayer();
    const { setHeaderOverride } = useAppChrome();
    const matchingIndex = posts.findIndex(post => post.id === position.id);
    const activeIndex = matchingIndex === -1 ? Math.min(position.index, posts.length - 1) : matchingIndex;
    const activePost = posts[activeIndex];
    const activeId = activePost?.id;
    const previewUrl = activePost?.track.songPreviewUrl;
    const { hasNextPage, isFetching, hasError, loadMore } = pagination ?? {};
    const postUrl = activeId && new URL(`/post/${encodeURIComponent(activeId)}`, window.location.origin).href;

    const copyLink = useCallback(async () => {
        if (!activeId || !postUrl) return;
        try {
            await navigator.clipboard.writeText(postUrl);
            setShare({ id: activeId, copied: true });
        } catch {
            setShare({ id: activeId, copied: false });
        }
    }, [activeId, postUrl]);

    useLayoutEffect(() => {
        setHeaderOverride({
            visible: true,
            title: 'posts',
            left: {
                id: 'back-to-posts',
                label: 'Close post viewer',
                icon: <ArrowLeft />,
                onClick: onClose,
            },
            right: [
                {
                    id: 'mute-toggle',
                    label: isMuted ? 'Unmute' : 'Mute',
                    icon: isMuted ? <VolumeX /> : <Volume2 />,
                    onClick: () => setMuted(!isMuted),
                },
                {
                    id: 'copy-post-link',
                    label: 'Copy post link',
                    icon: <Link2 />,
                    onClick: () => void copyLink(),
                    disabled: !activeId,
                },
            ],
        });
    }, [activeId, copyLink, isMuted, onClose, setHeaderOverride, setMuted]);

    useLayoutEffect(() => {
        return () => setHeaderOverride(null);
    }, [setHeaderOverride]);

    useEffect(() => {
        const feed = feedRef.current;
        feed?.focus({ preventScroll: true });
        return () => {
            // Wait for the source list to be interactive again after the viewer unmounts.
            queueMicrotask(() => {
                if (!feed?.isConnected) returnFocus?.()?.focus({ preventScroll: true });
            });
        };
    }, [returnFocus]);

    useLayoutEffect(() => {
        const feed = feedRef.current;
        if (!feed || !activeId) return;

        if (!aligned.current || position.id !== activeId || position.index !== activeIndex) {
            feed.scrollTop = activeIndex * feed.clientHeight;
            aligned.current = true;
        }
        if (typeof ResizeObserver === 'undefined') return;
        let height = feed.clientHeight;
        const observer = new ResizeObserver(() => {
            if (height !== feed.clientHeight) {
                height = feed.clientHeight;
                feed.scrollTop = activeIndex * height;
            }
        });
        observer.observe(feed);
        return () => observer.disconnect();
    }, [activeId, activeIndex, position.id, position.index]);

    useEffect(() => {
        if (!activeId) onClose();
    }, [activeId, onClose]);

    useEffect(() => {
        if (!activeId || !previewUrl) return;
        void play(previewUrl, activeId).catch(console.error);
        return () => pause(activeId);
    }, [activeId, previewUrl, play, pause]);

    useEffect(() => {
        const feed = feedRef.current;
        const lastSlide = lastSlideRef.current;
        if (!feed || !lastSlide || !hasNextPage || isFetching || hasError || !loadMore) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) loadMore();
        }, { root: feed, rootMargin: '120px 0px' });
        observer.observe(lastSlide);
        return () => observer.disconnect();
    }, [hasNextPage, isFetching, hasError, loadMore, posts.length]);

    function updateVisiblePost(feed: HTMLDivElement) {
        if (!feed.clientHeight) return;
        const index = Math.min(posts.length - 1, Math.max(0, Math.round(feed.scrollTop / feed.clientHeight)));
        const post = posts[index];
        if (post) setPosition(current => current.id === post.id && current.index === index ? current : { id: post.id, index });
    }

    return createPortal(
        <section
            className={styles.viewer}
            aria-label="Post viewer"
        >
            {share && share.id === activeId && (
                <div className={styles.shareStatus} role="status">
                    {share.copied ? 'Link copied' : (
                        <input aria-label="Post link" readOnly value={postUrl || ''} onFocus={event => event.currentTarget.select()} />
                    )}
                </div>
            )}
            <div className={styles.feed} ref={feedRef} tabIndex={0} role="region" aria-label="Post feed"
                onScroll={event => updateVisiblePost(event.currentTarget)}
                onKeyDown={event => {
                    if (event.key === 'Escape' && event.target === event.currentTarget) onClose();
                }}
            >
                {posts.map((post, index) => (
                    <div key={post.id} className={styles.slide} inert={index !== activeIndex}
                        aria-hidden={index !== activeIndex || undefined}
                    >
                        <Post {...post} inViewer />
                        {index === posts.length - 1 && <div ref={lastSlideRef} className={styles.loadMore} />}
                    </div>
                ))}
            </div>
            {isFetching && hasNextPage && <div className={styles.pagination}><Spinner aria-label="Loading more posts" /></div>}
            {hasError && <div className={styles.pagination}><button type="button" onClick={loadMore}>Retry loading more</button></div>}
        </section>,
        document.body,
    );
}
