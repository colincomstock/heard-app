import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addPostComment } from "../../../lib/api/post";
import { useAuth } from '@/context/useAuth';
import { refreshPostQueries } from '@/features/post/hooks/refreshPostQueries';
import { postCommentsQueryKey } from './usePostComments';

export function useAddPostComment(postId: string) {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();
    
    return useMutation({
        mutationFn: (body: string) => {
            if (!accessToken) {
                throw new Error("Cannot add comment without access token");
            }

            return addPostComment(accessToken, postId, body);
        },
        onSuccess: () => Promise.all([
            refreshPostQueries(queryClient, postId, userId),
            queryClient.invalidateQueries({ queryKey: postCommentsQueryKey(postId, userId) }),
        ]),
        onError: (error) => {
            console.error("Error adding comment:", error);
        }
    });
};
