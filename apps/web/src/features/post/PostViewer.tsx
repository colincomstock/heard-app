import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import type { PostViewerData } from '@heard/types';
import { Spinner } from '@/components/ui/spinner';
import { useAudioPlayer } from '@/context/useAudioPlayer';
import { useAppChrome } from '@/context/useAppChrome';
import Post from './Post';
import styles from './PostViewer.module.css';

type PostViewerProps = {
    posts: PostViewerData[];
    initialPostId: string;
    animateEntrance?: boolean;
    standaloneTitle?: string;
    onClose: () => void;
    returnFocus?: () => HTMLElement | null;
    pagination?: {
        hasNextPage: boolean;
        isFetching: boolean;
        hasError: boolean;
        loadMore: () => void;
    };
};

export default function PostViewer({ posts, initialPostId, animateEntrance = false, standaloneTitle, onClose, returnFocus, pagination }: PostViewerProps) {
    const [position, setPosition] = useState(() => ({
        id: initialPostId,
        index: Math.max(0, posts.findIndex(post => post.id === initialPostId)),
    }));
    const feedRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<HTMLElement>(null);
    const isClosing = useRef(false);
    const loadMoreRef = useRef<HTMLDivElement>(null);
    const aligned = useRef(false);
    const { isMuted, setMuted, play, pause } = useAudioPlayer();
    const { setHeaderOverride } = useAppChrome();
    const matchingIndex = posts.findIndex(post => post.id === position.id);
    const activeIndex = matchingIndex === -1 ? Math.min(position.index, posts.length - 1) : matchingIndex;
    const activePost = posts[activeIndex];
    const activeId = activePost?.id;
    const previewUrl = activePost?.track.songPreviewUrl;
    const { hasNextPage, isFetching, hasError, loadMore } = pagination ?? {};

    const closeViewer = useCallback(() => {
        if (isClosing.current) return;
        isClosing.current = true;

        const viewer = viewerRef.current;
        const [entrance] = viewer?.getAnimations?.() ?? [];
        if (!viewer || !entrance) {
            onClose();
            return;
        }

        entrance.reverse();
        const finishClose = () => {
            if (viewer.isConnected) onClose();
        };
        // The animation can be canceled if the device switches to reduced motion.
        void entrance.finished.then(finishClose, finishClose);
    }, [onClose]);

    useLayoutEffect(() => {
        setHeaderOverride({
            visible: true,
            ...(standaloneTitle === undefined ? {} : { title: standaloneTitle, image: null }),
            left: {
                id: 'back-to-posts',
                label: 'Close post viewer',
                icon: <ArrowLeft />,
                onClick: closeViewer,
            },
            right: [
                {
                    id: 'mute-toggle',
                    label: isMuted ? 'Unmute' : 'Mute',
                    icon: isMuted ? <VolumeX /> : <Volume2 />,
                    onClick: () => setMuted(!isMuted),
                },
            ],
        });
    }, [closeViewer, isMuted, setHeaderOverride, setMuted, standaloneTitle]);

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
        const target = loadMoreRef.current;
        if (!feed || !target || !hasNextPage || isFetching || hasError || !loadMore) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) loadMore();
        }, { root: feed, rootMargin: '120px 0px' });
        observer.observe(target);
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
            ref={viewerRef}
            className={animateEntrance ? `${styles.viewer} ${styles.slideIn}` : styles.viewer}
            aria-label="Post viewer"
        >
            <div className={styles.feed} ref={feedRef} tabIndex={0} role="region" aria-label="Post feed"
                onScroll={event => updateVisiblePost(event.currentTarget)}
                onKeyDown={event => {
                    if (event.key === 'Escape' && event.target === event.currentTarget) closeViewer();
                }}
            >
                {posts.map((post, index) => {
                    const isNearby = Math.abs(index - activeIndex) <= 1;
                    return (
                        <div key={post.id} className={styles.slide} inert={index !== activeIndex}
                            aria-hidden={index !== activeIndex || undefined}
                        >
                            <Post {...post} inViewer artworkPriority={isNearby ? 'high' : 'low'} />
                            {hasNextPage && index === Math.max(0, posts.length - 2) && (
                                <div ref={loadMoreRef} className={styles.loadMore} aria-hidden="true" />
                            )}
                        </div>
                    );
                })}
            </div>
            {isFetching && hasNextPage && <div className={styles.pagination}><Spinner aria-label="Loading more posts" /></div>}
            {hasError && <div className={styles.pagination}><button type="button" onClick={loadMore}>Retry loading more</button></div>}
        </section>,
        document.body,
    );
}
