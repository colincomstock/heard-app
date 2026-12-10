import type { PostViewerData } from '@heard/types';

type PostRequest = {
    caption: string;
    appleMusicTrackId: string;
};

export async function createPost(token: string, { caption, appleMusicTrackId }: PostRequest): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/posts`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ appleMusicTrackId, caption })
    });
    if (!response.ok) {
        throw new Error('Failed to create post');
    }
};

export async function likePost(token: string, postId: string): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/posts/${postId}/like`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });
    if (!response.ok) {
        throw new Error('Failed to like post');
    }
};

export async function unlikePost(token: string, postId: string): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/posts/${postId}/unlike`, {
        method: "DELETE",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });
    if (!response.ok) {
        throw new Error('Failed to unlike post');
    }
};

export async function addPostComment(token: string, postId: string, body: string): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/posts/${postId}/add-comment`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ body })
    });
    if (!response.ok) {
        throw new Error('Failed to add comment');
    }
};

export function postDetailQueryKey(postId: string, userId: string | null) {
    return ['post', postId, userId] as const;
}

export async function getPost(token: string, postId: string, signal?: AbortSignal): Promise<PostViewerData | null> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/posts/${encodeURIComponent(postId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Could not load this post');

    const { post }: { post: PostViewerData } = await response.json();
    return post;
}
