import { useAppChrome } from '@/context/useAppChrome';
import styles from './Saved.module.css';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUpDown, MessageCircleHeart } from 'lucide-react';
import saveIcon from '../../assets/saved-icon-2.png';
import pfpPlaceholder from '@/assets/profile-picture-icon.png';
import { useMe } from '@/hooks/useMe';
import { useGetLiked } from './hooks/useGetLiked';
import PostCondensed from '@/features/post/PostCondensed';
import PostViewer from '@/features/post/PostViewer';
import { Spinner } from '@/components/ui/spinner';

export default function Saved() {
    const { key: locationKey } = useLocation();
    const [selectedPost, setSelectedPost] = useState<{ id: string; locationKey: string } | null>(null);
    const selectedPostId = selectedPost?.locationKey === locationKey ? selectedPost.id : null;
    if (selectedPost && selectedPost.locationKey !== locationKey) setSelectedPost(null);
    const listHeading = useRef<HTMLHeadingElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listScrollTop = useRef(0);

    const { setHeader, resetHeader } = useAppChrome();
    
    // Reset the header to its default state when the component unmounts
    // Separated from the other effect to prevent unnecessary re-renders of the header when the profile data changes.
    useEffect(() => {
        return resetHeader;
    }, [resetHeader]);
    
    useEffect(() => {
        setHeader({
            visible: true,
            title: 'saved',
            image: saveIcon,
            pfp: false,
            right: [
                {
                    id: 'edit-profile',
                    label: 'Edit Profile',
                    icon: <ArrowUpDown />,
                    onClick: () => {}
                }
            ],
        });
    }, [setHeader]);
    
    const { data: meData } = useMe();

    const {
        data: likedData,
        isPending: likedIsPending,
        isError: likedIsError,
        fetchNextPage,
        hasNextPage,
        isFetching: isFetchingLiked,
        isFetchingNextPage,
        isFetchNextPageError,
    } = useGetLiked();

    const loadMoreRef = useRef<HTMLDivElement | null>(null);

    const likedPosts = likedData?.pages.flatMap(page => page.likedPosts) ?? [];
    const lastPageIndex = (likedData?.pages.length ?? 0) - 1;
    const loadMore = useCallback(() => {
        if (!isFetchingLiked) void fetchNextPage({ cancelRefetch: false });
    }, [fetchNextPage, isFetchingLiked]);

    useEffect(() => {
        const loadMoreElement = loadMoreRef.current;

        if (!loadMoreElement || selectedPostId || !hasNextPage || isFetchingLiked || isFetchNextPageError) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) loadMore();
            },
            {
                root: null,
                rootMargin: '200px 0px',
                threshold: 0,
            }
        );

        observer.observe(loadMoreElement);

        return () => {
            observer.disconnect();
        };
    }, [loadMore, hasNextPage, isFetchingLiked, isFetchNextPageError, selectedPostId]);

    const LOAD_TRIGGER_INDEX = 7;

    function openPost(postId: string) {
        listScrollTop.current = listRef.current?.scrollTop ?? 0;
        setSelectedPost({ id: postId, locationKey });
    }

    const closePost = useCallback(() => setSelectedPost(null), []);
    const returnFocus = useCallback(() => {
        if (!listRef.current) return null;
        listRef.current.scrollTop = listScrollTop.current;
        return document.getElementById(`open-post-${selectedPostId}`) ?? listHeading.current;
    }, [selectedPostId]);

    return (
        <div className={styles.savedPage} ref={listRef} inert={!!selectedPostId} aria-hidden={!!selectedPostId || undefined}>
            <div 
                className={styles.savedHeader}
                style={
                    {
                        '--profile-bg-image': `url(${meData?.profile?.pfpUrl})`,
                    } as React.CSSProperties
                }
            >
                <div className={styles.profileHeaderBg} />
                <div className={styles.profileHeaderTopMask} />
                <div className={styles.pfpArea}>
                    <img src={meData?.profile?.pfpUrl || pfpPlaceholder} alt="Profile picture" />
                </div>
                <div className={styles.savedHeaderTitle}>
                    <h1 ref={listHeading} tabIndex={-1}>{meData?.profile?.displayName}'s saved posts</h1>
                    <span>posts you have liked will appear here</span>
                </div>
            </div>
            <div className={styles.savedPostsArea}>
                {likedIsPending ? (
                    <div className={styles.placeholder}><Spinner /></div>
                ) : null}
                {likedIsError && !likedData ? (
                    <div className={styles.placeholder}>Something went wrong.</div>
                ) : null}
                {likedPosts.length > 0 ? (
                    likedData?.pages.map((page, pageIndex) => {
                        const triggerIndex = Math.min(LOAD_TRIGGER_INDEX, page.likedPosts.length - 1);
                        const shouldUseLoadTrigger = hasNextPage && pageIndex === lastPageIndex;

                        return page.likedPosts.map((post, postIndex) => (
                            <Fragment key={post.id}>
                                {shouldUseLoadTrigger && postIndex === triggerIndex ? (
                                    <div ref={loadMoreRef} className={styles.loadMoreSentinel} />
                                ) : null}

                                <div
                                    className="condensedPostWrapper"
                                    style={{ '--delay': `${Math.min(postIndex, 6) * 150}ms` } as React.CSSProperties}
                                >
                                    <PostCondensed {...post} onOpen={() => openPost(post.id)} />
                                </div>
                            </Fragment>
                        ));
                    })
                ) : null}

                {!likedIsPending && !likedIsError && likedPosts.length === 0 ? (
                    <div className={styles.placeholder}>
                        <MessageCircleHeart size={25} />
                        <span>hmm, nothing saved yet...</span>
                    </div>
                ) : null}
            </div>
            {!selectedPostId && hasNextPage ? (
                <div className={styles.loadMoreTrigger}>
                    {isFetchingNextPage ? <Spinner /> : null}
                    {isFetchNextPageError && <button type="button" onClick={loadMore}>Retry loading more</button>}
                </div>
            ) : null}
            <div className={styles.savedPageBottom}>
                {!likedIsPending && !likedIsError && !hasNextPage && likedPosts.length > 0 && (
                    <span>end of saved posts.</span>
                )}
            </div>
            {selectedPostId && (
                <PostViewer
                    posts={likedPosts}
                    initialPostId={selectedPostId}
                    animateEntrance
                    onClose={closePost}
                    returnFocus={returnFocus}
                    pagination={{
                        hasNextPage: !!hasNextPage,
                        isFetching: isFetchingNextPage,
                        hasError: isFetchNextPageError,
                        loadMore,
                    }}
                />
            )}
        </div>
    );
}
