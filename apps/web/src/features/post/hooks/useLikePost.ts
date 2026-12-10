import { useMutation, useQueryClient } from '@tanstack/react-query';
import { likePost } from "../../../lib/api/post";
import { useAuth } from '@/context/useAuth';

import { refreshPostQueries } from './refreshPostQueries';

export function useLikePost(postId: string) {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => {
            if (!accessToken) {
                throw new Error("Cannot like post without access token");
            }

            return likePost(accessToken, postId);
        },
        onSuccess: () => refreshPostQueries(queryClient, postId, userId),
        onError: (error) => {
            console.error("Error liking post:", error);
        }
    });
}