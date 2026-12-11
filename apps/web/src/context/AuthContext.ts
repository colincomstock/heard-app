import { createContext } from "react";
import type { Session, AuthError, AuthResponse } from "@supabase/supabase-js";

export const oauthCallbackPath = '/auth/callback';
export const signupConfirmationPath = '/auth/confirm';
export type SignInProvider = 'google' | 'apple';

export type AuthResult<TData = undefined> = 
    | { success: true; data?: TData }
    | { success: false; error?: AuthError | Error | string };

export interface AuthContextType {
    session: Session | undefined | null;
    accessToken: string | null;
    userId: string | null;
    isAuthLoading: boolean;
    isAuthenticated: boolean;
    recoverSession: (rejectedAccessToken: string) => Promise<Session | null>;
    signUpNewUser: (email: string, password: string) => Promise<AuthResult<AuthResponse["data"]>>;
    signInUser: (email: string, password: string) => Promise<AuthResult<AuthResponse["data"]>>;
    signInWithProvider: (provider: SignInProvider) => Promise<AuthResult>;
    signOutUser: () => Promise<AuthResult>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
