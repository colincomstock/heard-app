import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';
import { formatViewerPost, getLikedPostIds, selectViewerPosts } from './viewerPosts';

export default async function getQueue({ supabase, userId }: {
    supabase: SupabaseClient<Database>;
    userId: string;
}) {
    const { data: posts, error } = await selectViewerPosts(supabase)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(30);
    if (error) throw error;

    const likedPostIds = await getLikedPostIds(supabase, userId, posts.map(post => post.id));
    return posts.map(post => formatViewerPost(post, likedPostIds.has(post.id))).filter(post => post !== null);
}
