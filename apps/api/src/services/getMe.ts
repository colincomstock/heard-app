import { formatViewerPost, getLikedPostIds, selectViewerPosts } from './viewerPosts';
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.types";

type GetMeArgs = {
    supabase: SupabaseClient<Database>;
    userId: string;
};

export default async function getMe({ supabase, userId }: GetMeArgs) {
    const { data: profile, error: profileError } = await supabase
        .from('profile')
            .select(`
                id,
                handle,
                display_name,
                pfp_url,
                bio,
                is_private,
                post_count,
                following_count,
                follower_count,
                created_at,
                updated_at
            `)
            .eq('id', userId)
            .single();
        if (profileError) {
            throw new Error(`Failed to fetch profile: ${profileError?.message}`);
        }

    const [postsResult, topGenresResult] = await Promise.all([
        selectViewerPosts(supabase)
            .eq('user_id', profile.id)
            .order('created_at', { ascending: false })
            .limit(30),

        supabase.rpc('get_user_top_genres', {
            target_user_id: userId,
            result_limit: 3,
        }),
    ]);

    const { data: posts, error: postsError } = postsResult;

    const { data: topGenres, error: topGenresError } = topGenresResult;

    if (postsError) {
        throw new Error(`Failed to fetch posts: ${postsError?.message || 'Posts not found'}`);
    }
    
    if (topGenresError) {
        throw new Error(`Failed to fetch top genres: ${topGenresError?.message || 'Failed to fetch top genres'}`);
    }

    const rows = posts ?? [];
    const likedPostIds = await getLikedPostIds(supabase, userId, rows.map(post => post.id));
    const formattedPosts = rows.map(post => formatViewerPost(post, likedPostIds.has(post.id)))
        .filter(post => post !== null);

    return {
        profile: {
            ...profile,
            top_genres: topGenres ?? [],
        },
        posts: formattedPosts,
    };
};