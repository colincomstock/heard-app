import { useState, useEffect } from "react";
import { AuthContext, oauthCallbackPath, signupConfirmationPath, type AuthResult, type SignInProvider } from "./AuthContext";
import { supabase } from "../lib/supabaseClient";
import { isAuthSessionMissingError, type Session, type AuthResponse } from "@supabase/supabase-js";
import { clearPostLink } from '@/lib/pendingPostLink';

interface AuthProviderProps {
    children: React.ReactNode;
}

export const AuthContextProvider = ({ children }: AuthProviderProps) => {
    const [session, setSession] = useState<Session | undefined | null>(undefined);

    // Sign Up
    const signUpNewUser = async (email: string, password: string): Promise<AuthResult<AuthResponse["data"]>> => {
        const { data, error } = await supabase.auth.signUp({
            email: email,
            password: password,
            options: { emailRedirectTo: new URL(signupConfirmationPath, window.location.origin).href },
        });

        if (error) {
            console.error('Error signing up:', error);
            return { success: false, error };
        }

        return { success: true, data };
    };

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
        });
        return () => {
            subscription.unsubscribe();
        };
    }, []);

    // Sign In
    const signInUser = async (email: string, password: string): Promise<AuthResult<AuthResponse["data"]>> => {
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: email,
                password: password,
            });
            if (error) {
                console.error('Error signing in:', error);
                return { success: false, error };
            }
            return { success: true, data };
        } catch (error) {
            console.error('Error signing in:', error);
            return { success: false, error: error instanceof Error ? error : new Error("Unknown sign-in error") };
        }
    };

    const signInWithProvider = async (provider: SignInProvider): Promise<AuthResult> => {
        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider,
                options: {
                    redirectTo: new URL(oauthCallbackPath, window.location.origin).href,
                    queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
                },
            });

            return error ? { success: false, error } : { success: true };
        } catch (error) {
            return { success: false, error: error instanceof Error ? error : undefined };
        }
    };

    const recoverSession = async (rejectedAccessToken: string): Promise<Session | null> => {
        const current = await supabase.auth.getSession();
        const result = current.data.session?.access_token === rejectedAccessToken
            ? await supabase.auth.refreshSession()
            : current;

        if (result.error && !isAuthSessionMissingError(result.error)) throw result.error;

        if (!result.data.session) {
            setSession(previous => previous?.access_token === rejectedAccessToken ? null : previous);
        }
        return result.data.session;
    };

    // Sign Out
    const signOutUser = async (): Promise<AuthResult> => {
        const { error } = await supabase.auth.signOut();
        
        if (error) {
            console.error('Error signing out:', error);
            return { success: false, error };
        }
            clearPostLink();
        return { success: true };
    };

    const accessToken = session?.access_token ?? null;
    const userId = session?.user.id ?? null;
    const isAuthLoading = session === undefined;
    const isAuthenticated = !!session;

    return (
        <AuthContext.Provider 
            value={{ 
                session, 
                accessToken, 
                userId, 
                isAuthLoading,
                isAuthenticated,
                recoverSession,
                signUpNewUser, 
                signInUser,
                signInWithProvider,
                signOutUser }}>
            {children}
        </AuthContext.Provider>
    )
};
