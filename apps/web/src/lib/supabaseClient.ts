import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        // Password recovery uses a separate client instead of replacing the main session.
        detectSessionInUrl: (_url, params) => params.type !== 'recovery' && Boolean(
            params.access_token || params.error || params.error_description || params.error_code,
        ),
    },
});

export function createPasswordRecoveryClient() {
    return createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
            storageKey: 'heard-password-recovery',
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
        },
    });
}
