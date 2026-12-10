import { useMutation, useQueryClient } from '@tanstack/react-query';
import { unlikePostComment } from "../../../lib/api/comment";
import { useAuth } from '@/context/useAuth';

import { postCommentsQueryKey } from './usePostComments';

export function useUnlikePostComment(postId: string, commentId: string) {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => {
            if (!accessToken) {
                throw new Error("Cannot unlike comment without access token");
            }

            return unlikePostComment(accessToken, commentId);
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: postCommentsQueryKey(postId, userId) }),
        onError: (error) => {
            console.error("Error unliking comment:", error);
        }
    });
};