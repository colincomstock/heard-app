import { Hono } from "hono";
import type { Bindings, AuthVariables } from "../types/bindings";
import getQueue from "../services/getQueue";

export const QueueRoute = new Hono<{ Bindings: Bindings, Variables: AuthVariables }>();

QueueRoute.get("/", async (c) => {
    try {
        const { supabase, userId } = c.var;

        const posts = await getQueue({ supabase, userId });

        return c.json({ posts });
    } catch (error) {
        console.error("Error fetching queue posts:", error);
        return c.json(
            {
                error: error instanceof Error ? error.message : "Failed to fetch queue posts",
            },
            500
        );
    }
});
