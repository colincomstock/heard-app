import type { PostViewerData } from '@heard/types';
import type { QueryData, SupabaseClient } from '@supabase/supabase-js';
import { firstOrNull } from '../lib/relations';
import type { Database } from '../types/database.types';

export const viewerPostVisibility = 'public';

const postColumns = 'id, track_id, caption, like_count, comment_count, visibility, created_at, updated_at';
const authorColumns = 'id, handle, display_name, pfp_url';
export const viewerPostSelect = `${postColumns},
    profile:profile!post_user_id_fkey(${authorColumns}),
    track (
        id, title, album, artist_name, artist_names, cover_url,
        cover_color_vibrant, cover_color_dark_vibrant, cover_color_dark_contrast,
        apple_bg_color, apple_text_color_1, apple_text_color_2,
        apple_text_color_3, apple_text_color_4, apple_music_url, spotify_url,
        song_preview_url, release_date, track_genre(genre(id, name, slug, badge_color))
    )` as const;

type Client = SupabaseClient<Database>;

export function selectViewerPosts(supabase: Client) {
    return supabase.from('post').select(viewerPostSelect).eq('visibility', viewerPostVisibility);
}

type ViewerPostRow = QueryData<ReturnType<typeof selectViewerPosts>>[number];

export function formatViewerPost(row: ViewerPostRow, likedByMe: boolean) {
    const track = firstOrNull(row.track);
    const profile = firstOrNull(row.profile);
    if (!track || !profile || row.visibility !== viewerPostVisibility) return null;

    return {
        id: row.id,
        trackId: row.track_id,
        caption: row.caption,
        likeCount: row.like_count,
        commentCount: row.comment_count,
        visibility: row.visibility,
        likedByMe,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        profile: {
            id: profile.id,
            handle: profile.handle,
            displayName: profile.display_name,
            pfpUrl: profile.pfp_url ?? '',
        },
        track: {
            id: track.id,
            title: track.title,
            album: track.album,
            artistName: track.artist_name,
            artistNames: track.artist_names ?? track.artist_name.split(',').map(name => name.trim()),
            coverUrl: track.cover_url,
            appleBgColor: track.apple_bg_color ?? '#27272a',
            appleTextColor1: track.apple_text_color_1 ?? '#ffffff',
            appleTextColor2: track.apple_text_color_2 ?? '#ffffff',
            appleTextColor3: track.apple_text_color_3 ?? '#ffffff',
            appleTextColor4: track.apple_text_color_4 ?? '#ffffff',
            appleMusicUrl: track.apple_music_url,
            spotifyUrl: track.spotify_url,
            songPreviewUrl: track.song_preview_url,
            releaseDate: track.release_date,
            coverColorVibrant: track.cover_color_vibrant,
            coverColorDarkVibrant: track.cover_color_dark_vibrant,
            coverColorDarkContrast: track.cover_color_dark_contrast,
            genres: track.track_genre.map(relation => firstOrNull(relation.genre)).filter(genre => genre !== null)
                .map(genre => ({ id: genre.id, name: genre.name, slug: genre.slug, badgeColor: genre.badge_color ?? '#a1a1aa' })),
        },
    } satisfies Omit<PostViewerData, 'track'> & {
        track: PostViewerData['track'] & {
            coverColorVibrant: string | null;
            coverColorDarkVibrant: string | null;
            coverColorDarkContrast: string | null;
        };
    };
}

export async function getLikedPostIds(supabase: Client, userId: string, postIds: string[]) {
    if (postIds.length === 0) return new Set<string>();

    const { data, error } = await supabase.from('post_like').select('post_id')
        .eq('user_id', userId).in('post_id', postIds);
    if (error) throw error;
    return new Set(data.map(like => like.post_id));
}
