import styles from './PostCondensed.module.css';
import glassStyles from './PostGlass.module.css';
import { ArrowUpRight } from "lucide-react";
import { Heart } from 'lucide-react';
import { MessageCircleMore } from 'lucide-react';
import timeAgo from "@/lib/utils";
import type { PostViewerData } from '@heard/types';
import derivePostColors from '@/lib/colors';
import pfpPlaceholder from '@/assets/profile-picture-icon.png';
import { usePostGlassBackdrop } from './hooks/usePostGlassBackdrop';

export default function PostCondensed(post: PostViewerData & { onOpen: () => void }) {
    const derivedColors = derivePostColors(post.track.appleBgColor, post.track.genres[0]?.badgeColor ?? post.track.appleBgColor);
    const { cardRef, backdropImage } = usePostGlassBackdrop(derivedColors.bgColor);

    return (
        <div 
            className={styles.profilePostBase}
            ref={cardRef}
            style={
                {
                    '--applebgColor': derivedColors.bgColor,
                    '--glass-backdrop-image': backdropImage,
                    '--bgColorBorder': derivedColors.border,
                    '--appleTextColor1': post.track.appleTextColor1,
                    '--appleTextColor2': post.track.appleTextColor2,
                    '--appleTextColor3': post.track.appleTextColor3,
                    '--appleTextColor4': post.track.appleTextColor4,
                } as React.CSSProperties
            }
        >
            <button
                id={`open-post-${post.id}`}
                className={styles.openPost}
                type="button"
                aria-label={`Open post: ${post.track.title} by ${post.track.artistName}`}
                onClick={post.onOpen}
            />
            <div className={styles.profilePostCard}>
                <img src={post.track.coverUrl ?? undefined} alt={post.track.coverUrl ? 'Album cover' : ''} className={`${styles.albumCoverBase} ${derivedColors.isLight ? '' : styles.albumCoverDark}`} />
                <div className={styles.profilePostBody}>
                    <div className={styles.profilePostInfo}>
                        <div className={styles.profilePostTitleArtist}>
                            <div>
                                <span className={`${styles.profilePostTitle} single-line-clamp`}>{post.track.title}</span>
                                <ArrowUpRight size={20} className={styles.openPostIcon} />
                            </div>
                            <span className={`${styles.profilePostArtist} single-line-clamp`}>{post.track.artistName}</span>
                            <div className={`${styles.postGenreContainer}`}>
                                <span className={styles.postGenre}>
                                    {post.track.genres.map((genre) => genre.name).join(', ')}
                                </span>
                            </div>
                        </div>
                        <div className={styles.profilePostInteractions}>
                            <div>
                                <div>
                                    <MessageCircleMore size={12} />
                                    <span>{post.commentCount}</span>
                                </div>
                                <div>
                                    {post.likedByMe ? <Heart fill={post.track.appleTextColor2} size={12} /> : <Heart size={12} /> }
                                    <span>{post.likeCount}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div className={`${styles.userTextPost} ${glassStyles.layeredGlass} ${derivedColors.isLight ? 'glass-area-light-bg' : 'glass-area'}`}>
                <img src={post.profile.pfpUrl || pfpPlaceholder} alt="User profile picture" className={styles.userTextPostPfp} />
                <div className={styles.userTextPostContent}>
                    <div className={styles.userNameTimeAgo}>
                        <span className={styles.username}>{post.profile.displayName}</span>
                        <span className={styles.postTime}>{timeAgo(post.createdAt)}</span>
                    </div>
                    <span className={`${styles.caption} single-line-clamp`}>{post.caption}</span>
                </div>
            </div>
        </div>
    )
}
