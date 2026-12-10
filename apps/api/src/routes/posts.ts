import { Hono } from "hono";
import type { Bindings, AuthVariables } from "../types/bindings";
import { createSupabaseClient } from "../lib/supabase";
import { ensureTrackFromAppleMusicId } from "../services/ensureTrackFromAppleMusicId";
import { searchTracksToPost } from "../services/searchTracksToPost";
import { searchAppleMusicTracksByQuery } from "../services/getAppleMusicResource";
import createUserPost from "../services/createUserPost";
import { likePost, unlikePost } from "../services/updatePostLike";
import createPostComment from "../services/createPostComment";
import getPostComments from "../services/getPostComments";
import validatePageSize from "../lib/validatePageSize";
import keysToCamelCase from "../lib/case";
import { parseCommentCursor, serializeCommentCursor } from "../lib/commentCursor";
import { formatViewerPost, getLikedPostIds, selectViewerPosts, viewerPostVisibility } from "../services/viewerPosts";


export const PostsRoute = new Hono<{ 
    Bindings: Bindings, 
    Variables: AuthVariables 
}>();

const postIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Endpoint to create a new post
PostsRoute.post("/", async (c) => {
    try {
        const { caption, appleMusicTrackId } = await c.req.json();
        
        if (!appleMusicTrackId) {
            return c.json({ error: "Missing appleMusicTrackId" }, 400);
        }
        
        const supabase = createSupabaseClient(c.env);
        
        const track = await ensureTrackFromAppleMusicId({
            supabase,
            env: c.env,
            appleMusicTrackId,
        });

        const userPost = await createUserPost({
            supabase,
            userId: c.get("userId"),
            trackId: track.id,
            caption,
        });

        return c.json({
            message: "Post created successfully",
            userPost,
            track,
        });
    } catch (error) {
        console.error("Error creating post:", error);

        return c.json(
            {
                error: error instanceof Error ? error.message : "Create post failed",
            },
            500
        );
    }
});

// Endpoint to search for tracks to post
PostsRoute.get("/search-tracks", async (c) => {
    try {
        const rawTerm = c.req.query("term");
        if (!rawTerm) {
            return c.json({ error: "Missing search term" }, 400);
        }
        const term = rawTerm.replace(/\+/g, " ");
    
        const results = await searchTracksToPost({ env: c.env, query: term });

        return c.json({ tracks: results });

    } catch (error) {
        console.error("Search error:", error);
        
        return c.json(
            { 
                error: "Search failed", detail: error instanceof Error ? error.message : String(error) }, 500);
    }
});

PostsRoute.get("/search-tracks-test", async (c) => {
    try {
        const rawTerm = c.req.query("term");
        if (!rawTerm) {
            return c.json({ error: "Missing search term" }, 400);
        }
        const term = rawTerm.replace(/\+/g, " ");
        const res = await searchAppleMusicTracksByQuery(c.env, term);
        return c.json({ tracks: res });
    } catch (error) {
        console.error("Search error:", error);
        return c.json(
            {
                error: "Search failed", detail: error instanceof Error ? error.message : String(error) }, 500);
    }
});

// Endpoint to like a post
PostsRoute.post("/:postId/like", async (c) => {
    try {
        const postId = c.req.param("postId");
        if (!postId) {
            return c.json({ error: "Missing postId" }, 400);
        }

        const supabase = createSupabaseClient(c.env);
        const userId = c.get("userId");

        const newLike = await likePost({ supabase, userId, postId });

        return c.json({ message: "Post liked successfully", newLike });

    } catch (error) {
        console.error("Error liking post:", error);
        return c.json(
            {
                error: error instanceof Error ? error.message : "Like post failed",
            },
            500
        );
    }
});

// Endpoint to unlike a post
PostsRoute.delete("/:postId/unlike", async (c) => {
    try {
        const postId = c.req.param("postId");
        if (!postId) {
            return c.json({ error: "Missing postId" }, 400);
        }

        const supabase = createSupabaseClient(c.env);
        const userId = c.get("userId");

        const newUnlike = await unlikePost({ supabase, userId, postId });

        return c.json({ message: "Post unliked successfully", newUnlike });

    } catch (error) {
        console.error("Error unliking post:", error);
        return c.json(
            {
                error: error instanceof Error ? error.message : "Unlike post failed",
            },
            500
        );
    }
});

// Endpoint to create a comment on a post
PostsRoute.post("/:postId/add-comment", async (c) => {
    try {
        const postId = c.req.param("postId");
        if (!postId) {
            return c.json({ error: "Missing postId" }, 400);
        }

        const { body } = await c.req.json();

        if (!body) {
            return c.json({ error: "Missing comment body" }, 400);
        }

        if (typeof body !== "string" || body.trim().length === 0) {
            return c.json({ error: "Comment body must be a non-empty string" }, 400);
        }

        const trimmedBody = body.trim();

        if (trimmedBody.length > 140) {
            return c.json({ error: "Comment body must be at most 140 characters" }, 400);
        }

        const supabase = createSupabaseClient(c.env);
        const userId = c.get("userId");

        const newComment = await createPostComment({ 
            supabase,
            userId,
            postId,
            body: trimmedBody
        });

        return c.json({ message: "Comment created successfully", newComment });

    } catch (error) {
        console.error("Error creating comment:", error);
        return c.json(
            {
                error: error instanceof Error ? error.message : "Create comment failed",
            },
            500
        );
    }
});

PostsRoute.get("/:postId", async (c) => {
    c.header('Cache-Control', 'private, no-store');
    const postId = c.req.param('postId');
    if (!postIdPattern.test(postId)) return c.json({ error: 'Post not found' }, 404);

    const { supabase, userId } = c.var;
    try {
        const { data: row, error } = await selectViewerPosts(supabase).eq('id', postId).maybeSingle();
        if (error) throw error;
        if (!row) return c.json({ error: 'Post not found' }, 404);

        const liked = await getLikedPostIds(supabase, userId, [row.id]);
        const post = formatViewerPost(row, liked.has(row.id));
        if (!post) return c.json({ error: 'Post not found' }, 404);
        return c.json({ post });
    } catch (error) {
        console.error('Error fetching post:', error);
        return c.json({ error: 'Could not load this post' }, 500);
    }
});

PostsRoute.get("/:postId/comments", async (c) => {
    c.header('Cache-Control', 'private, no-store');
    try {
        const postId = c.req.param("postId");
        if (!postIdPattern.test(postId)) return c.json({ error: 'Post not found' }, 404);
        const { supabase, userId } = c.var;
        const { data: post, error } = await supabase.from('post').select('id')
            .eq('visibility', viewerPostVisibility).eq('id', postId).maybeSingle();
        if (error) throw error;
        if (!post) return c.json({ error: 'Post not found' }, 404);

        const limit = validatePageSize(c.req.query("limit"), {
            defaultSize: 10,
            maxSize: 20,
        });

        const rawCursor = c.req.query("cursor");
        // Parse the comment cursor object for likeCount, createdAt, and id
        const cursor = rawCursor ? parseCommentCursor(rawCursor) : null;

        if (rawCursor && !cursor) {
            return c.json({ error: "Invalid comment cursor" }, 400);
        }

        const commentsRes = await getPostComments({ supabase, userId, postId, limit, cursor });

        return c.json(
            keysToCamelCase({
                ...commentsRes,
                nextCursor: commentsRes.nextCursor
                    ? serializeCommentCursor(commentsRes.nextCursor)
                    : null,
            })
        );

    } catch (error) {
        console.error("Error fetching comments:", error);
        return c.json(
            {
                error: "Could not load comments",
            },
            500
        );
    }
});
