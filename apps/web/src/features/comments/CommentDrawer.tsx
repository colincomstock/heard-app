import { useEffect, useRef, useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { PencilLine } from 'lucide-react';
import styles from "./CommentDrawer.module.css";
import pfpPlaceholder from "../../assets/profile-picture-icon.png";
import { useAddPostComment } from "./hooks/useAddPostComment";
import CommentItem from "./CommentItem";
import { useMe } from "@/hooks/useMe";
import { usePostComments } from "./hooks/usePostComments";
import { Spinner } from "@/components/ui/spinner";

type CommentDrawerProps = {
    postId: string;
    commentsOpen: boolean;
    setCommentsOpen: (open: boolean) => void;
};


export default function CommentDrawer({ postId, commentsOpen, setCommentsOpen }: CommentDrawerProps) {
    
    // State for the comment input
    const [comment, setComment] = useState('');

    function handleCommentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
        const textarea = e.currentTarget;

        textarea.style.height = 'auto';
        textarea.style.height = `${textarea.scrollHeight}px`;

        setComment(e.target.value.replace(/[\r\n]+/g, " "));
    };
    
    const addCommentMutation = useAddPostComment(postId);

    function handleCommentSubmit() {
        const body = comment.trim();

        if (body.length === 0 || addCommentMutation.isPending) {
            return;
        }

        addCommentMutation.mutate(body, {
            onSuccess: () => {
                setComment('');
            },
        });
    };

    const {
        data,
        isLoading,
        isError,
        hasNextPage,
        fetchNextPage,
        isFetching,
        isFetchingNextPage,
        isFetchNextPageError,
        refetch,
    } = usePostComments(postId, commentsOpen);

    const comments = [...new Map(data?.pages.flatMap(page => page.comments.map(item => [item.id, item] as const))).values()];

    const commentsListRef = useRef<HTMLDivElement>(null);
    const loadMoreRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const root = commentsListRef.current;
        const target = loadMoreRef.current;

        if (
            !commentsOpen ||
            !root ||
            !target ||
            !hasNextPage ||
            isFetching ||
            isFetchNextPageError
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    void fetchNextPage({ cancelRefetch: false });
                }
            },
            {
                root,
                rootMargin: '0px 0px 160px 0px',
                threshold: 0,
            }
        );

        observer.observe(target);

        return () => observer.disconnect();
    }, [commentsOpen, fetchNextPage, hasNextPage, isFetching, isFetchNextPageError]);

    const { data: meData } = useMe();

    return(
        <Drawer open={commentsOpen} onOpenChange={setCommentsOpen}>
            <DrawerContent>
                <DrawerHeader>
                    <DrawerTitle style={{padding: "1rem 1rem 0.5rem 1rem"}}>Comments</DrawerTitle>
                </DrawerHeader>
                <div className={styles.commentArea}>
                    <div 
                        ref={commentsListRef}
                        className={`${styles.userComments} hide-scrollbar`}
                    >
                        {isLoading ? (
                            <div className={styles.noCommentsYet}>
                                <Spinner />
                            </div>
                        ) : comments.length === 0 && isError ? (
                            <div className={styles.noCommentsYet}>
                                <span>Unable to load comments.</span>
                                <button 
                                    type="button"
                                    className={styles.commentRetryButton}
                                    onClick={() => void refetch()}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : comments.length === 0 ? (
                            <div className={styles.noCommentsYet}>
                                <PencilLine size={20} color={'#ffffffa9'} />
                                <span>be the first to share your thoughts.</span>
                            </div>
                        ) : (
                            <>
                                {comments.map((comment) => (
                                    <CommentItem 
                                        postId={postId}
                                        comment={comment}
                                        key={comment.id} 
                                    />
                                ))}
                                {hasNextPage ? (
                                    <div 
                                        ref={loadMoreRef}
                                        className={styles.commentLoadMoreSentinel}
                                    />
                                ) : null}
                                {isFetchingNextPage ? (
                                    <div className={styles.commentPaginationStatus}>
                                        <Spinner />
                                    </div>
                                ) : null}
                                {isFetchNextPageError ? (
                                    <button 
                                        type="button"
                                        className={styles.commentRetryButton}
                                        onClick={() => void fetchNextPage({ cancelRefetch: false })}
                                    >
                                        Retry loading more
                                    </button>
                                ) : null}
                            </>
                        )}
                    </div>
                    <div className={styles.commentInputContainer}>
                        {addCommentMutation.isError && <p role="alert">Could not post your comment. Try again.</p>}
                        <div className={styles.commentDivider}></div>
                        <div className={styles.commentInputArea}>
                            <img src={meData?.profile?.pfpUrl || pfpPlaceholder} alt="User profile picture" className={styles.commentInputPfp} />
                            <textarea
                                id="post-comment"
                                name="comment"
                                value={comment}
                                onChange={(e) => {
                                    handleCommentChange(e);
                                }}
                                disabled={addCommentMutation.isPending}
                                placeholder="add a comment..."
                                maxLength={140}
                                rows={1}
                                style={comment.length > 0 ? { background: 'transparent' } : {} }
                            />
                            <button 
                                className={`${comment.trim().length > 0 ? styles.activeBtn : styles.inactiveBtn} ${styles.commentPostBtn} glass-area`} 
                                disabled={comment.trim().length === 0 || addCommentMutation.isPending}
                                onClick={handleCommentSubmit}>
                                post
                            </button>
                        </div>
                        {
                            comment.length > 0 && <span className={styles.commentCharacterCount}>{comment.length}/140</span>
                        }
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    )
};
