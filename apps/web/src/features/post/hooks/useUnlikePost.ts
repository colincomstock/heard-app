import { useMutation, useQueryClient } from '@tanstack/react-query';
import { unlikePost } from "../../../lib/api/post";
import { useAuth } from '@/context/useAuth';

import { refreshPostQueries } from './refreshPostQueries';

export function useUnlikePost(postId: string) {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => {
            if (!accessToken) {
                throw new Error("Cannot unlike post without access token");
            }

            return unlikePost(accessToken, postId);
        },
        onSuccess: () => refreshPostQueries(queryClient, postId, userId),
        onError: (error) => {
            console.error("Error unliking post:", error);
        }
    });
}