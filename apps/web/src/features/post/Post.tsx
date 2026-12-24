import styles from './Post.module.css'
import glassStyles from './PostGlass.module.css'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import timeAgo from '../../lib/utils'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '../../components/ui/drawer'
import type { PostViewerData } from '@heard/types'
import derivePostColors from '@/lib/colors'
import { 
    Heart, 
    MessageCircleMore, 
    Play, 
    Pause, 
    Share,
} from 'lucide-react'
import { useAudioPlayer } from '@/context/useAudioPlayer'
import appleMusicLockup from '../../assets/apple-music-lockup-white.svg'
import spotifyFullLogo from '../../assets/spotify-full-logo-white.png'
import { useLikePost } from './hooks/useLikePost'
import { useUnlikePost } from './hooks/useUnlikePost'
import pfpPlaceholder from '@/assets/profile-picture-icon.png'
import CommentDrawer from '../comments/CommentDrawer'
import { usePostGlassBackdrop } from './hooks/usePostGlassBackdrop'

function updateGenreOverflow(scroller: HTMLDivElement) {
    const maxScrollLeft = scroller.scrollWidth - scroller.clientWidth;
    // The widths are integers, but scrollLeft can be fractional at either edge.
    scroller.toggleAttribute('data-fade-left', maxScrollLeft > 0 && scroller.scrollLeft > 0.5);
    scroller.toggleAttribute('data-fade-right', maxScrollLeft > 0 && Math.ceil(scroller.scrollLeft) < maxScrollLeft);
    scroller.tabIndex = maxScrollLeft > 0 ? 0 : -1;
}

export default function Post({ inViewer = false, artworkPriority, ...post }: PostViewerData & {
    inViewer?: boolean;
    artworkPriority?: 'high' | 'low';
}) {
    
    // Audio player context
    const {
        activeId,
        isPlaying,
        progress,
        toggle,
        play,
        pause,
    } = useAudioPlayer();
    
    // Determines if this post is the active one in the audio player 
    // and calculates the progress and play/pause state accordingly
    const isActive = activeId === post.id;
    const displayProgress = isActive ? progress : 0;
    const showPause = isActive && isPlaying;
    
    // State for managing drawer visibility
    const [commentsOpen, setCommentsOpen] = useState<boolean | null>(null);
    const [listenOpen, setListenOpen] = useState<boolean | null>(null);
    
    const like = useLikePost(post.id);
    const unlike = useUnlikePost(post.id);
    const likedByMe = like.isPending || (!unlike.isPending && post.likedByMe);
    const likeCount = Math.max(0, post.likeCount + Number(likedByMe) - Number(post.likedByMe));
    const previewUrl = post.track.songPreviewUrl;
    const derivedColors = derivePostColors(post.track.appleBgColor, post.track.genres[0]?.badgeColor ?? post.track.appleBgColor);
    const genreKeys = JSON.stringify(post.track.genres.map(genre => genre.name));
    const { cardRef, backdropImage } = usePostGlassBackdrop(derivedColors.bgColor, genreKeys);
    const glassClass = `${glassStyles.layeredGlass} ${derivedColors.isLight ? 'glass-area-light-bg' : 'glass-area'}`;
    const genreScrollerRef = useRef<HTMLDivElement>(null);
    const genreRowRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const scroller = genreScrollerRef.current;
        const row = genreRowRef.current;
        if (!scroller || !row) return;

        updateGenreOverflow(scroller);
        if (typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(() => updateGenreOverflow(scroller));
        observer.observe(scroller);
        observer.observe(row);
        return () => observer.disconnect();
    }, [genreKeys]);

    function handlePlayPauseClick() {
        if (previewUrl) void toggle(previewUrl, post.id).catch(console.error);
    }

    // Refs and IntersectionObserver to handle auto-play/pause when the post is in view
    const inViewRef = useRef(false);
    
    useEffect(() => {
        const card = cardRef.current
        if (inViewer || !card || !previewUrl) return
        
        const observer = new IntersectionObserver(
            ([entry]) => {
                const isInView = entry.intersectionRatio >= 0.5
                const wasInView = inViewRef.current

                if (isInView && !wasInView) {
                    void play(previewUrl, post.id).catch(console.error)
                }

                if (!isInView && wasInView) {
                    pause(post.id)
                }

                inViewRef.current = isInView
            },
            { threshold: [0, 0.5, 1] }
        )

        observer.observe(card)
        return () => observer.disconnect()
    }, [cardRef, inViewer, post.id, previewUrl, play, pause])


    return (
        <>
            <div
                className={styles.postFrame}
                style={
                    { 
                        '--applebgColor': derivedColors.bgColor,
                        '--glass-backdrop-image': backdropImage,
                        '--bgColorBorder': derivedColors.border,
                        '--appleTextColor1': post.track.appleTextColor1,
                        '--appleTextColor2': post.track.appleTextColor2,
                        '--appleTextColor3': post.track.appleTextColor3,
                        '--appleTextColor4': post.track.appleTextColor4,
                        '--coverArt': post.track.coverUrl ? `url(${post.track.coverUrl})` : 'none',
                        '--neutralTextColor': derivedColors.isLight ? '#000000' : '#FFFFFF',
                    } as React.CSSProperties
                }
            >
                <div className={`${styles.postCard} ${derivedColors.isLight ? styles.postCardLight : styles.postCardDark}`} ref={cardRef}>
                    <div className={styles.songArea}>
                        <div className={styles.songCardInner}>
                            <div className={styles.albumCoverContainer} data-glass-layout>
                                {post.track.coverUrl && (
                                    <img
                                        key={post.track.coverUrl}
                                        src={post.track.coverUrl}
                                        alt="Album cover"
                                        fetchPriority={artworkPriority}
                                        decoding={inViewer ? 'async' : undefined}
                                        data-reserve-cover={inViewer ? '' : undefined}
                                        onLoad={inViewer ? event => event.currentTarget.removeAttribute('data-reserve-cover') : undefined}
                                        className={`${styles.albumCover} ${derivedColors.isLight ? '' : styles.albumCoverDark}`}
                                    />
                                )}
                                {previewUrl && <div className={styles.appleMusicAttr}>
                                    <span>Preview provided by Apple Music</span>
                                </div>}
                            </div>
                            <div className={styles.songMetaArea} data-glass-layout>
                                <div className={styles.songMetaListen}>
                                    <div className={styles.songText}>
                                        <span className={`${styles.trackTitle} single-line-clamp`}>{post.track.title}</span>
                                        <span className={`${styles.trackArtist} single-line-clamp`}>{post.track.artistName}</span>
                                    </div>
                                    <button type="button" disabled={!post.track.appleMusicUrl && !post.track.spotifyUrl} onClick={() => setListenOpen(true)}>
                                        <div className={styles.listenButtonIcon}>
                                            <Share size={30} color={post.track.appleTextColor2} />

                                        </div>
                                        <div className={styles.listenButtonText}>
                                            <span>listen</span>
                                        </div>
                                    </button>
                                </div>

                                <div className={`${styles.playerProgressBar} ${glassClass}`}>
                                    <div className={styles.playerProgressFill} style={{ width: `${displayProgress}%` }}></div>
                                </div>
                                <div className={styles.controlsSocialArea}>
                                    <button type="button" className={`${styles.playerControls} ${glassClass}`}
                                        aria-label={previewUrl ? (showPause ? 'Pause preview' : 'Play preview') : 'Preview unavailable'}
                                        onClick={handlePlayPauseClick} disabled={!previewUrl}
                                    >
                                        {showPause ? (
                                            <Pause size={20} color={post.track.appleTextColor1} fill={post.track.appleTextColor1} />
                                        ) : (
                                            <Play size={20} color={post.track.appleTextColor1} fill={post.track.appleTextColor1} />
                                        )}
                                    </button>
                                    <div className={styles.socialControls}>
                                        <div className={styles.socialControlIndv}>
                                            <button type="button" className={styles.iconButton} aria-label="Open comments" onClick={() => setCommentsOpen(true)}>
                                                <MessageCircleMore size={30} color={post.track.appleTextColor2} />
                                            </button>
                                            <span>{post.commentCount}</span>
                                        </div>
                                        <div className={styles.socialControlIndv}>                                        
                                            <button 
                                                type="button" 
                                                aria-label={likedByMe ? 'Unlike post' : 'Like post'} 
                                                className={styles.iconButton}
                                                aria-pressed={likedByMe}
                                                disabled={like.isPending || unlike.isPending}
                                                onClick={() => likedByMe ? unlike.mutate() : like.mutate()}
                                            >
                                                <Heart 
                                                    size={30} 
                                                    color={post.track.appleTextColor2} 
                                                    fill={likedByMe ? post.track.appleTextColor2 : 'none'}
                                                />
                                            </button>
                                            <span>{likeCount}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            {/* Spacer for the space-between justification so that album art snaps to top and player snaps to middle */ }
                            <div className={styles.postSpacer}></div>
                        </div>
                    </div>
                    <div className={styles.userPostArea} data-glass-layout>
                        <div className={styles.userInfoMetadata}>
                            {post.track.genres.length > 0 && (
                                <div
                                    className={`${styles.genreScroller} hide-scrollbar`}
                                    ref={genreScrollerRef}
                                    role="region"
                                    aria-label="Genres"
                                    onScroll={event => updateGenreOverflow(event.currentTarget)}
                                >
                                    <div className={styles.postGenreBadges} ref={genreRowRef}>
                                        {post.track.genres.map((genre) => (
                                            <div
                                                key={genre.name}
                                                className={`${styles.indvBadge} ${glassClass}`}
                                                style={{ '--badgeColor': genre.badgeColor } as React.CSSProperties}
                                            >
                                                <span className={styles.badgeColorDot}>⬤ </span>
                                                <span>{genre.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className={`${styles.userTextPost} ${glassClass}`}>
                            <img
                                src={post.profile.pfpUrl || pfpPlaceholder}
                                alt="User profile picture"
                                fetchPriority={artworkPriority}
                                decoding={inViewer ? 'async' : undefined}
                                className={styles.userTextPostPfp}
                            />
                            <div className={styles.userNameTimeAgo}>
                                <span className={styles.username}>{post.profile.displayName}</span>
                                <span className={styles.postTime}>{timeAgo(post.createdAt)}</span>
                            </div>
                            <span className={styles.caption}>{post.caption}</span>
                        </div>
                    </div>
                </div>
            </div>
            {commentsOpen !== null && <CommentDrawer
                postId={post.id}
                commentsOpen={commentsOpen}
                setCommentsOpen={setCommentsOpen}
            />}
            {listenOpen !== null && <Drawer open={listenOpen} onOpenChange={setListenOpen}>
                <DrawerContent>
                    <DrawerHeader>
                        <DrawerTitle style={{padding: "1rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem"}}>Open in <Share size={16} /></DrawerTitle>
                    </DrawerHeader>
                    <div className={styles.drawerListenButtons}>
                        <div></div>
                        {post.track.appleMusicUrl ? <a href={post.track.appleMusicUrl} target="_blank" rel="noopener noreferrer">
                            <img 
                                src={appleMusicLockup} 
                                alt="Apple Music" 
                                style={{height: '30px' }} 
                            />
                        </a> : null}
                        {post.track.spotifyUrl ? <a href={post.track.spotifyUrl} target="_blank" rel="noopener noreferrer">
                            <img 
                                src={spotifyFullLogo} 
                                alt="Spotify" 
                                style={{ height: '30px' }} 
                            />
                        </a> : null}
                        <div></div>
                    </div>
                </DrawerContent>
            </Drawer>}
        </>
        
    )
}
