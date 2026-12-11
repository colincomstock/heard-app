import styles from './Profile.module.css';
import PostCondensed from '../../features/post/PostCondensed';
import PostViewer from '@/features/post/PostViewer';
import ProfileHeader from '../../features/profile/ProfileHeader';
import { useAuth } from '@/context/useAuth';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppChrome } from '@/context/useAppChrome';
import { Ellipsis } from 'lucide-react';
import { useMe } from '@/hooks/useMe';
import { Spinner } from '@/components/ui/spinner';
import type { ProfileFull } from '@heard/types';

const emptyProfile: ProfileFull = {
    id: '',
    handle: '',
    displayName: '',
    pfpUrl: '',
    bio: null,
    isPrivate: false,
    postCount: 0,
    followingCount: 0,
    followerCount: 0,
    createdAt: '',
    updatedAt: '',
    topGenres: [],
};

export default function Profile() {
    
    const { session, signOutUser } = useAuth();
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [hasSignOutError, setHasSignOutError] = useState(false);
    const navigate = useNavigate();
    const { state } = useLocation();
    const fromProfileList = state?.fromProfileList === true;
    const postId = useMatch('/profile/post/:postId')?.params.postId;
    const listRef = useRef<HTMLDivElement>(null);
    const listScrollTop = useRef(0);

    const { data, isPending, isError, refetch } = useMe();

    const { setHeader, resetHeader } = useAppChrome();

    // Reset the header to its default state when the component unmounts
    // Separated from the other effect to prevent unnecessary re-renders of the header when the profile data changes.
    useEffect(() => {
        return resetHeader;
    }, [resetHeader]);

    useEffect(() => {
        setHeader({
            visible: true,
            title: data?.profile?.handle ? `@${data.profile.handle}` : 'loading...',
            image: data?.profile?.pfpUrl || null,
            pfp: !!data?.profile?.pfpUrl,
            right: [
                {
                    id: 'edit-profile',
                    label: 'Edit Profile',
                    icon: <Ellipsis />,
                    onClick: () => {}
                }
            ],
        });
    }, [setHeader, data?.profile?.handle, data?.profile?.pfpUrl]);
    
    

    async function handleSignOut() {
        if (isSigningOut) return;
        setHasSignOutError(false);
        setIsSigningOut(true);
        try {
            const result = await signOutUser();
            if (result.success) {
                navigate('/signin', { replace: true });
            } else {
                setHasSignOutError(true);
            }
        } catch (error) {
            console.error('Error signing out:', error);
            setHasSignOutError(true);
        } finally {
            setIsSigningOut(false);
        }
    }

    const posts = data?.posts ?? [];
    const profile = data?.profile ?? emptyProfile;
    const selectedPost = posts.find(post => post.id === postId);

    function openPost(id: string) {
        listScrollTop.current = listRef.current?.scrollTop ?? 0;
        navigate(`/profile/post/${id}`, { state: { fromProfileList: true } });
    }

    const closePost = useCallback(() => {
        if (fromProfileList) navigate(-1);
        else navigate('/profile', { replace: true });
    }, [fromProfileList, navigate]);

    const returnFocus = useCallback(() => {
        if (!listRef.current) return null;
        listRef.current.scrollTop = listScrollTop.current;
        return document.getElementById(`open-post-${postId}`) ?? listRef.current;
    }, [postId]);

    return (
        <div className={styles.profilePage} ref={listRef} tabIndex={-1}
            inert={!!selectedPost} aria-hidden={!!selectedPost || undefined}
        >
            <ProfileHeader {...profile} />
            <div className={styles.profilePostsArea}>
                {postId && !isPending && !selectedPost && (
                    <div className={styles.placeholder}>
                        <p>{isError ? 'Could not load this post.' : 'This post is unavailable on your profile.'}</p>
                        {isError && <button type="button" onClick={() => void refetch()}>Try again</button>}
                        <Link to="/profile" replace>Return to Profile</Link>
                    </div>
                )}
                {isPending ? (
                    <div className={styles.placeholder}><Spinner /></div>
                ) : null}
                {isError ? (
                    <div className={styles.placeholder}>Something went wrong.</div>
                ) : null}
                {!isPending && !isError && posts.length > 0 ? posts.map((post, index) => (
                    <div
                        key={post.id}
                        className="condensedPostWrapper"
                        style={{ '--delay': `${Math.min(index, 6) * 150}ms` } as React.CSSProperties}
                    >
                        <PostCondensed
                            {...post}
                            onOpen={() => openPost(post.id)}
                        />
                    </div>
                )) : null}
                {!isPending && !isError && posts.length === 0 ? (
                    <div className={styles.placeholder}>No posts available.</div>
                ) : null}
            </div>
            <div className={styles.profilePageBottom}>
                {!isPending && !isError && posts.length > 0 && (
                    <span>end of posts.</span>
                )}
            </div>
            <div className={styles.signOut}>
                <button type="button" disabled={isSigningOut} onClick={handleSignOut}>
                    {isSigningOut ? 'Signing out…' : `Sign out${session?.user.email ? ` ${session.user.email}` : ''}`}
                </button>
                {hasSignOutError && <p role="alert">Couldn’t sign you out. Please try again.</p>}
            </div>
            {selectedPost && (
                <PostViewer
                    key={selectedPost.id}
                    posts={posts}
                    initialPostId={selectedPost.id}
                    animateEntrance={fromProfileList}
                    onClose={closePost}
                    returnFocus={returnFocus}
                />
            )}
        </div>
    );
}
