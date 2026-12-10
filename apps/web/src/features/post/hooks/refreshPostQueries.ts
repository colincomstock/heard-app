import type { QueryClient } from '@tanstack/react-query';
import { postDetailQueryKey } from '@/lib/api/post';

export function refreshPostQueries(queryClient: QueryClient, postId: string, userId: string | null) {
    return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['queue', userId] }),
        queryClient.invalidateQueries({ queryKey: ['me', userId] }),
        queryClient.invalidateQueries({ queryKey: ['liked', userId] }),
        queryClient.invalidateQueries({ queryKey: postDetailQueryKey(postId, userId) }),
    ]);
}
