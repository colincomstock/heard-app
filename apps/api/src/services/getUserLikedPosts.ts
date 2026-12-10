import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';
import { firstOrNull } from '../lib/relations';
import { formatViewerPost, viewerPostSelect, viewerPostVisibility } from './viewerPosts';

type GetUserLikedPostsArgs = {
    supabase: SupabaseClient<Database>;
    userId: string;
    limit: number;
    cursor?: string | null;
};

export default async function getUserLikedPosts({ supabase, userId, limit, cursor }: GetUserLikedPostsArgs) {
    let query = supabase.from('post_like')
        .select(`created_at, post!inner(${viewerPostSelect})`)
        .eq('user_id', userId)
        .eq('post.visibility', viewerPostVisibility)
        .order('created_at', { ascending: false })
        .limit(limit + 1);

    if (cursor) query = query.lt('created_at', cursor);

    const { data: rows, error } = await query;
    if (error) throw error;

    const pageRows = rows.slice(0, limit);
    const nextCursor = rows.length > limit ? pageRows.at(-1)?.created_at ?? null : null;
    const likedPosts = pageRows.map(row => {
        const post = firstOrNull(row.post);
        return post ? formatViewerPost(post, true) : null;
    }).filter(post => post !== null);

    return { likedPosts, nextCursor };
}
