import type { Comment } from "@heard/types";
import pfpPlaceholder from '@/assets/profile-picture-icon.png';
import styles from './CommentItem.module.css';
import { Heart } from "lucide-react";
import timeAgo from '../../lib/utils';
import { useLikePostComment } from "./hooks/useLikePostComment";
import { useUnlikePostComment } from "./hooks/useUnlikePostComment";

export default function CommentItem({ postId, comment }: { postId: string; comment: Comment }) {
    const like = useLikePostComment(postId, comment.id);
    const unlike = useUnlikePostComment(postId, comment.id);
    const likedByMe = like.isPending || (!unlike.isPending && comment.likedByMe);
    const likeCount = Math.max(0, comment.likeCount + Number(likedByMe) - Number(comment.likedByMe));
    const displayName = comment.profile?.displayName ?? 'Unknown user';

    return(
        <div className={styles.indivComment}>
            <img src={comment.profile?.pfpUrl || pfpPlaceholder} alt="" className={styles.commentPfp} />
            <div className={styles.commentContent}>
                <div className={styles.commentHeader}>
                    <div className={styles.commentDisplayName}>{displayName}</div>
                    <div className={styles.commentMeta}>{timeAgo(comment.createdAt)}</div>
                </div>
                <div className={styles.bodyActions}>
                    <div className={styles.commentBody}>{comment.body}</div>
                    <div>
                        <button
                            type="button"
                            aria-label={likedByMe ? "Unlike comment" : "Like comment"}
                            aria-pressed={likedByMe}
                            disabled={like.isPending || unlike.isPending}
                            onClick={() => likedByMe ? unlike.mutate() : like.mutate()}
                            style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                            }}
                        >
                            <Heart 
                                size={20}
                                color='white'
                                fill={likedByMe ? 'white' : 'none'} 
                            />
                        </button>
                    </div>
                </div>
                <div className={styles.commentMeta}>{likeCount} {likeCount === 1 ? 'like' : 'likes'}</div>
            </div>
        </div>
    )

}