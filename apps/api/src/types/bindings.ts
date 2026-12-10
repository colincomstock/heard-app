import type { createSupabaseClientWithAuth } from '../lib/supabase';

export type Bindings = {
    PFPS: {
        get(key: string): Promise<{ body: ReadableStream<Uint8Array> } | null>;
        put(
            key: string,
            value: ArrayBuffer,
            options: { httpMetadata: { contentType: string } },
        ): Promise<unknown>;
    };
    HEARD_LOCAL_DEV?: string;
    CORS_ALLOWED_ORIGINS?: string;
    AVATAR_PUBLIC_BASE_URL?: string;
    AVATAR_UPLOAD_MODE?: 'allowlist' | 'authenticated';
    AVATAR_UPLOAD_USER_IDS?: string;
    AVATAR_UPLOAD_RATE_LIMITER?: {
        limit(input: { key: string }): Promise<{ success: boolean }>;
    };

    VITE_SUPABASE_URL: string;
    VITE_SUPABASE_ANON_KEY: string;

    APPLE_MUSIC_TEAM_ID: string;
    APPLE_MUSIC_KEY_ID: string;
    APPLE_MUSIC_PRIVATE_KEY: string;

    SPOTIFY_CLIENT_ID: string;
    SPOTIFY_CLIENT_SECRET: string;
}; 

export type AuthVariables = {
    userId: string;
    supabase: ReturnType<typeof createSupabaseClientWithAuth>;
};
