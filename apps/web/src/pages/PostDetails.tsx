import { useCallback, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/context/useAuth';
import PostViewer from '@/features/post/PostViewer';
import { getPost, postDetailQueryKey } from '@/lib/api/post';
import { clearPostLink, isCanonicalPostPath } from '@/lib/pendingPostLink';

export default function PostDetails() {
    const { postId = '' } = useParams();
    const { accessToken, userId } = useAuth();
    const navigate = useNavigate();
    const closePost = useCallback(() => navigate('/', { replace: true }), [navigate]);
    const validPostId = isCanonicalPostPath(`/post/${postId}`);
    const postQuery = useQuery({
        queryKey: postDetailQueryKey(postId, userId),
        enabled: validPostId && !!accessToken && !!userId,
        queryFn: ({ signal }) => {
            if (!accessToken) throw new Error('Sign in to view this post');
            return getPost(accessToken, postId, signal);
        },
    });

    useEffect(clearPostLink, [postId]);

    if (validPostId && postQuery.isPending) {
        return <main className="grid h-dvh place-items-center"><Spinner aria-label="Loading post" /></main>;
    }

    if (postQuery.data) {
        return <PostViewer key={postId} posts={[postQuery.data]} initialPostId={postQuery.data.id}
            standaloneTitle="posts" onClose={closePost} />;
    }

    return (
        <main className="grid h-dvh place-content-center gap-4 px-6 text-center">
            <h1>{postQuery.isError ? 'Could not load this post.' : 'This post is unavailable.'}</h1>
            {postQuery.isError && <button type="button" onClick={() => void postQuery.refetch()}>Try again</button>}
            <Link to="/" replace>Return to Queue</Link>
        </main>
    );
}
