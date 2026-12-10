import { useMutation, useQueryClient } from '@tanstack/react-query';
import { likePostComment } from "../../../lib/api/comment";
import { useAuth } from '@/context/useAuth';

import { postCommentsQueryKey } from './usePostComments';

export function useLikePostComment(postId: string, commentId: string) {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => {
            if (!accessToken) {
                throw new Error("Cannot like comment without access token");
            }

            return likePostComment(accessToken, commentId);
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: postCommentsQueryKey(postId, userId) }),
        onError: (error) => {
            console.error("Error liking comment:", error);
        }
    });
};